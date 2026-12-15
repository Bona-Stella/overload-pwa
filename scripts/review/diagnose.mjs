import { readdir, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { parseArgs } from 'node:util'
import { validId } from './operational-log.mjs'

const { values } = parseArgs({ options: {
  id: { type: 'string' }, limit: { type: 'string', default: '40' }, 'since-hours': { type: 'string', default: '24' },
  root: { type: 'string' },
} })
const hours = Number(values['since-hours']), limit = Number(values.limit)
if (!Number.isInteger(hours) || hours < 1 || hours > 720 || !Number.isInteger(limit) || limit < 1 || limit > 500 ||
    values.id !== undefined && !validId(values.id)) throw new Error('Use --since-hours 1–720, --limit 1–500 and an optional UUID --id.')

const root = values.root ? resolve(values.root) : fileURLToPath(new URL('../../logs/common-review/observability/', import.meta.url))
const cutoff = Date.now() - hours * 3_600_000
const directories = ['preflight', 'lifecycle-launcher', 'lifecycle-tls', 'gateway', 'tls', 'backend', 'backend-process']
const ids = ['requestId', 'proxyRequestId', 'upstreamProxyRequestId', 'clientRequestId', 'clientProxyRequestId', 'diagnosticId',
  'instanceId', 'backendInstanceId', 'previousInstanceId', 'jobRunId']
const allowed = new Set(['schemaVersion', 'timestamp', 'level', 'service', 'component', 'category', 'event', 'buildId', 'buildVersion',
  'releaseId', 'clientBuildVersion', 'clientReleaseId', 'clientOccurredAt', 'status', 'clientStatus', 'providerStatus', 'stage', 'method',
  'route', 'durationMs', 'outcome', 'errorCode', 'exceptionType', 'causeTypes', 'causeCategory',
  'sqlState', 'writeResult', 'pid', 'parentPid', 'exitCode', 'signal', 'source', 'count', 'rollback',
  'consecutiveFailures', 'lastSuccess', 'previousPid', 'previousStage', ...ids])
const related = new Set(values.id ? [values.id] : [])
const rows = []
for (const directory of directories) {
  const path = join(root, directory)
  const names = await readdir(path).catch(error => {
    if (error.code === 'ENOENT') return []
    throw error
  })
  for (const name of names) {
    if (!/^(?:events\.\d{4}-\d{2}-\d{2}\.\d{5}|backend(?:\.\d{4}-\d{2}-\d{2}\.\d+)?)\.jsonl(?:\.gz)?$/.test(name)) continue
    const bytes = await readFile(join(path, name)).catch(error => {
      if (error.code === 'ENOENT') return null // It can rotate during inspection.
      throw error
    })
    if (!bytes) continue
    let source
    try {
      source = (name.endsWith('.gz') ? gunzipSync(bytes, { maxOutputLength: 8 * 1024 * 1024 }) : bytes).toString('utf8')
    } catch {
      console.error('Skipped unreadable log archive ' + directory + '/' + name)
      continue
    }
    for (const line of source.split('\n')) {
      try {
        const row = JSON.parse(line)
        if (row.schemaVersion === 1 && Date.parse(row.timestamp) >= cutoff) rows.push(row)
      } catch { /* Includes the final line if the writer is still appending. */ }
    }
  }
}
if (values.id) {
  // Request IDs can be connected across both proxies and a submitted browser event.
  const links = ids.filter(id => !id.toLowerCase().includes('instance'))
  for (let pass = 0; pass < 5; pass++) {
    for (const row of rows) if (links.some(id => related.has(row[id]))) {
      for (const id of links) if (validId(row[id])) related.add(row[id])
    }
  }
}
const chosen = rows.filter(row => !values.id || ids.some(id => related.has(row[id])))
  .sort((a, b) => a.timestamp.localeCompare(b.timestamp)).slice(-limit)
for (const row of chosen) console.log(JSON.stringify(Object.fromEntries(Object.entries(row).filter(([key]) => allowed.has(key)))))
