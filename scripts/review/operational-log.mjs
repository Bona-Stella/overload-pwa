import { randomUUID } from 'node:crypto'
import { appendFile, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'

const compress = promisify(gzip)
const day = 86_400_000
const filePattern = /^events\.(\d{4}-\d{2}-\d{2})\.(\d{5})\.jsonl(?:\.gz)?$/
const maxQueue = 512

export function operationalLog(directory, identity, { days, bytes, partBytes = 2 * 1024 * 1024, now = Date.now }) {
  let queue = [], draining, segment, ready = false, dropped = 0
  let verified = 0
  const { component, category, instanceId, buildVersion, releaseId, buildId } = identity

  async function prune(current) {
    const names = (await readdir(directory)).filter(name => filePattern.test(name)).sort()
    let size = 0
    const files = []
    for (const name of names) {
      const path = join(directory, name)
      const length = (await stat(path)).size
      const expired = Date.parse(name.match(filePattern)[1] + 'T00:00:00Z') + days * day < now()
      if (expired && name !== current) await unlink(path)
      else { files.push({ name, path, length }); size += length }
    }
    for (const file of files) {
      if (size <= bytes) break
      if (file.name === current) continue
      await unlink(file.path)
      size -= file.length
    }
  }

  async function rotate(date, length) {
    const names = (await readdir(directory)).filter(name => filePattern.test(name)).sort()
    let index = 0
    for (const name of names) {
      const [, savedDate, number] = name.match(filePattern)
      if (savedDate === date) index = Math.max(index, Number(number) + 1)
    }
    const pattern = `events.${date}.${String(index).padStart(5, '0')}.jsonl`
    const path = join(directory, pattern)
    await writeFile(path, '', { flag: 'wx', mode: 0o600 })
    const prior = segment
    segment = { date, name: pattern, path, size: 0 }
    if (prior?.size && prior.size <= partBytes + length) {
      const packed = await compress(await readFile(prior.path))
      await writeFile(prior.path + '.gz', packed, { flag: 'wx', mode: 0o600 })
      await unlink(prior.path)
    }
    await prune(segment.name)
    verified = now()
  }

  async function output(row) {
    if (!ready) { await mkdir(directory, { recursive: true, mode: 0o700 }); ready = true }
    const line = JSON.stringify(row) + '\n'
    const length = Buffer.byteLength(line)
    if (length > 4096) { dropped++; return }
    const date = row.timestamp.slice(0, 10)
    if (!segment || segment.date !== date || segment.size + length > partBytes) await rotate(date, length)
    await appendFile(segment.path, line)
    segment.size += length
    if (now() - verified >= 60_000) { await prune(segment.name); verified = now() }
  }

  function event(name, fields, level) {
    return {
      schemaVersion: 1, timestamp: new Date(now()).toISOString(), level, service: 'overload-review', component,
      environment: 'review', category, event: name, instanceId, buildVersion, releaseId, buildId, ...fields,
    }
  }

  async function pump() {
    while (queue.length) {
      const row = queue[0]
      try {
        if (dropped) {
          const count = dropped
          dropped = 0
          try { await output(event('log.write.dropped', { count }, 'WARN')) }
          catch (error) { dropped += count; throw error }
        }
        await output(row)
      } catch {
        dropped++
      }
      queue.shift()
    }
  }

  function write(name, fields = {}, level = 'INFO') {
    if (queue.length >= maxQueue) { dropped++; return }
    queue.push(event(name, fields, level))
    startDrain()
  }

  function startDrain() {
    draining ??= pump().finally(() => {
      draining = undefined
      if (queue.length) startDrain()
    })
  }

  return {
    write, pendingDrops: () => dropped,
    async flush() { while (draining) await draining },
  }
}

export async function reviewLifecycle(directory, stateFile, identity, options = {}) {
  const instanceId = identity.instanceId ?? randomUUID()
  const log = operationalLog(directory, { ...identity, category: 'lifecycle', instanceId }, {
    days: 30, bytes: 9 * 1024 * 1024, partBytes: 512 * 1024, ...options,
  })
  const began = new Date().toISOString()
  let markerWrite = Promise.resolve()
  let previous
  try { previous = JSON.parse(await readFile(stateFile, 'utf8')) } catch { /* First run or unreadable marker. */ }
  if (previous?.outcome !== 'EXITED' && validId(previous?.instanceId)) {
    log.write('process.previous_exit_unknown', { previousInstanceId: previous.instanceId,
      previousPid: Number.isSafeInteger(previous.pid) ? previous.pid : undefined,
      previousStage: ['STARTED', 'READY', 'STOP_REQUESTED'].includes(previous.stage) ? previous.stage : 'UNKNOWN',
      outcome: 'UNKNOWN' }, 'WARN')
  }
  function mark(stage, outcome = stage) {
    markerWrite = markerWrite.then(async () => {
      const temp = stateFile + '.' + instanceId + '.tmp'
      try {
        await writeFile(temp, JSON.stringify({ instanceId, pid: process.pid, startedAt: began, stage, outcome }), { mode: 0o600 })
        await rename(temp, stateFile)
      } catch { log.write('process.marker_failed', { outcome: 'UNKNOWN' }, 'WARN') }
    })
    return markerWrite
  }
  log.write('process.started', { pid: process.pid, parentPid: process.ppid, outcome: 'STARTED' })
  await mark('STARTED')
  await log.flush()
  return { ...log, instanceId, mark }
}

export const validId = value => typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value)
