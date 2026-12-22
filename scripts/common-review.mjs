import { spawn, spawnSync } from 'node:child_process'
import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { access, copyFile, mkdir, readFile, readdir, open, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { createServer } from 'node:net'
import { networkInterfaces } from 'node:os'
import { basename, delimiter, join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs, parseEnv } from 'node:util'
import { verifyV22Ownership } from '../tests/fixtures/v22-environment.mjs'
import { reviewAccess } from './home-review-access.mjs'
import { operationalLog, reviewLifecycle } from './review/operational-log.mjs'
import { observeProxy } from './review/http-evidence.mjs'
import { isPrivateManagementPath, selectManagementPort, managementRead } from './review/management.mjs'

const frontend = fileURLToPath(new URL('../', import.meta.url))
const backend = resolve(frontend, '../overload-server')
const privateState = join(frontend, '.local-backups/common-review')
const output = join(frontend, 'logs/common-review')
const operations = join(output, 'observability')
const lockPath = join(privateState, 'launcher.lock')
const activePath = join(privateState, 'active.private.json')
const developerBaselineDate = '2026-12-07'
const localhost = '127.0.0.1'
const windows = process.platform === 'win32'
const accountEntry = '/scripts/review/account-entry.tsx'
const exerciseDemoKeyFile = join(backend, '.env.exercise-demo.local')
const reviewDate = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
const scopes = ['none', 'all', 'routines', 'assessment', 'cardio', 'timing', 'timing-feedback', 'classification', 'classification-complete', 'taxonomy', 'achievement', 'recent-performance', 'closed-records', 'activity-statistics', 'overview', 'equipment-memos', 'rest-alerts']
const validId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/

async function readOptional(path) {
  try { return await readFile(path, 'utf8') } catch (error) {
    if (error.code !== 'ENOENT') throw error
    return null
  }
}

async function writeState(path, value) {
  const temporary = path + '.' + randomUUID()
  await writeFile(temporary, value, { flag: 'wx', mode: 0o600 })
  await rename(temporary, path)
}

async function retainReviewAssets(from, to) {
  const names = await readdir(from).catch(error => {
    if (error.code !== 'ENOENT') throw error
    return []
  })
  for (const name of names) {
    if (!/^[a-zA-Z0-9_.-]+\.(js|css|woff2?|svg|png|mp4|webp)$/.test(name)) continue
    await copyFile(join(from, name), join(to, name), constants.COPYFILE_EXCL).catch(error => {
      if (error.code !== 'EEXIST') throw error
    })
  }
}

async function readExerciseDemo() {
  const input = await readOptional(exerciseDemoKeyFile)
  let key
  try {
    key = input === null ? undefined : parseEnv(input).OVERLOAD_EXERCISE_DEMO_RAPIDAPI_KEY
  } catch {
    throw new Error('Invalid dotenv format in the Backend exercise demo key file.')
  }
  if (!key || !/^[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error('Set OVERLOAD_EXERCISE_DEMO_RAPIDAPI_KEY in the Backend .env.exercise-demo.local file.')
  }
  return { rapidApiKey: key }
}

async function readLiveEmail() {
  const input = await readOptional(join(backend, '.env'))
  let key
  try { key = input === null ? undefined : parseEnv(input).OVERLOAD_RESEND_API_KEY }
  catch { throw new Error('Invalid dotenv format in the Backend local configuration.') }
  if (!key || !/^re_[A-Za-z0-9_-]+$/.test(key)) {
    throw new Error('Set the previously approved local OVERLOAD_RESEND_API_KEY in overload-server/.env.')
  }
  return { apiKey: key }
}

async function preflight(port, lanIp) {
  if (Number(process.versions.node.split('.')[0]) < 24) throw new Error('Node.js 24 or newer is required.')
  const overrides = Object.keys(process.env).filter(key =>
    /^(SPRING_|OTP_|RESEND_|GOOGLE_|AUTH_|OVERLOAD_|ROUTINE_SHARE_|VITE_|JAVA_TOOL_OPTIONS$|_JAVA_OPTIONS$|JDK_JAVA_OPTIONS$)/i.test(key))
  if (overrides.length) throw new Error('Use a clean review shell. Unset: ' + overrides.sort().join(', '))
  if (!process.env.JAVA_HOME) throw new Error('Set JAVA_HOME to an installed JDK 25.')
  const java = resolve(process.env.JAVA_HOME, 'bin', windows ? 'java.exe' : 'java')
  const version = spawnSync(java, ['-version'], { encoding: 'utf8', windowsHide: true })
  if (version.status !== 0 || !/version "25(?:[.+"-])/.test(version.stderr)) throw new Error('JAVA_HOME must point to JDK 25.')
  await access(resolve(process.env.JAVA_HOME, 'bin', windows ? 'javac.exe' : 'javac'))
  await access(join(backend, windows ? 'gradlew.bat' : 'gradlew')).catch(() => {
    throw new Error('Place overload-server beside overload-pwa.')
  })
  const lan = lanIp && Object.values(networkInterfaces()).flat().find(
    entry => entry.family === 'IPv4' && !entry.internal && entry.address === lanIp)
  if (lanIp && (!lan || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(lanIp))) {
    throw new Error('--lan must be this PC’s private Wi-Fi IPv4 address.')
  }
  const portProbe = createServer()
  portProbe.listen({ host: lan ? '0.0.0.0' : localhost, port, exclusive: true })
  await once(portProbe, 'listening').catch(error => {
    if (error.code === 'EADDRINUSE') throw new Error(`Frontend port ${port} is in use. Choose another --port.`)
    throw error
  })
  await new Promise((done, reject) => portProbe.close(error => error ? reject(error) : done()))
  const { localReviewDocker, openReviewDatabase } = await import(new URL('../overload-server/scripts/common-review-db.mjs', new URL('../', import.meta.url)))
  return { java, lan, docker: localReviewDocker(), openReviewDatabase }
}

function gradleClasspath() {
  const tasks = ['--no-daemon', '--offline', '--console=plain', '-q', '-I', 'scripts/home-review.gradle', 'homeReviewClasspath']
  const child = windows
    ? spawn('cmd.exe', ['/d', '/c', 'gradlew.bat', ...tasks], { cwd: backend, stdio: 'inherit', windowsHide: true })
    : spawn('sh', ['gradlew', ...tasks], { cwd: backend, stdio: 'inherit' })
  return once(child, 'close').then(([code]) => {
    if (code !== 0) throw new Error('Gradle could not build the review test classpath.')
    return readFile(join(backend, 'build/home-review/classpath.txt'), 'utf8')
  })
}

async function backendIdentity(classpath) {
  const hash = createHash('sha256')
  for (const path of classpath.trim().split(delimiter)) {
    const normalized = resolve(path)
    if (!normalized.startsWith(join(backend, 'build') + (windows ? '\\' : '/'))) {
      hash.update(basename(path) + '\n')
      continue
    }
    for (const file of (await readdir(normalized, { recursive: true, withFileTypes: true }).catch(error => {
      if (error.code === 'ENOENT') return []
      throw error
    })).filter(file => file.isFile()).sort((a, b) => join(a.parentPath, a.name).localeCompare(join(b.parentPath, b.name)))) {
      hash.update(join(file.parentPath, file.name).slice(normalized.length) + '\n')
      hash.update(await readFile(join(file.parentPath, file.name)))
    }
  }
  const version = (await readFile(join(backend, 'build/home-review/version.txt'), 'utf8')).trim()
  if (!/^[A-Za-z0-9.-]{1,40}$/.test(version)) throw new Error('Invalid Backend build version')
  return { version, id: hash.digest('hex') }
}

async function prepareJvmEvidence() {
  const directory = join(privateState, 'jvm-errors')
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const files = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !/^hs_err_[a-f0-9-]{36}_\d+\.log$/.test(entry.name)) continue
    const path = join(directory, entry.name)
    const metadata = await stat(path)
    files.push({ path, time: metadata.mtimeMs, size: metadata.size })
  }
  files.sort((a, b) => a.time - b.time)
  let remaining = files.reduce((total, file) => total + file.size, 0)
  for (const file of files) {
    if (file.time < Date.now() - 30 * 86_400_000 || remaining > 64 * 1024 * 1024) {
      await unlink(file.path)
      remaining -= file.size
    }
  }
  return directory
}

async function startBackend(java, config, directory, classpath, lifecycle) {
  const arg = value => '"' + value.replaceAll('\\', '\\\\').replaceAll('"', '\\"') + '"'
  const argsFile = join(privateState, 'backend-' + config.backendInstanceId + '.args')
  const crashDir = await prepareJvmEvidence()
  await writeFile(argsFile, [arg('-XX:ErrorFile=' + join(crashDir, 'hs_err_' + config.backendInstanceId + '_%p.log')),
    '-XX:-HeapDumpOnOutOfMemoryError', '-cp', arg(classpath.trim()), 'com.overload.testfixture.CommonReviewEnvironment', arg(directory)].join('\n'),
  { flag: 'wx', mode: 0o600 })
  const trust = windows && config.liveEmail ? ['-Djavax.net.ssl.trustStore=NONE', '-Djavax.net.ssl.trustStoreType=Windows-ROOT'] : []
  const child = spawn(java, [...trust, '@' + argsFile], { cwd: backend, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true })
  const evidence = { role: 'backend', backendInstanceId: config.backendInstanceId, pid: child.pid,
    parentPid: process.pid, buildId: config.backendBuildId, releaseId: config.releaseId }
  let stopRequested = false
  lifecycle.write('process.child_started', { ...evidence, outcome: 'STARTED' })
  const closed = once(child, 'close').then(async ([code, signal]) => {
    lifecycle.write('process.child_exited', { ...evidence, exitCode: code ?? undefined, signal: signal ?? undefined,
      outcome: stopRequested && code === 0 ? 'NORMAL' : stopRequested ? 'INTERRUPTED' : 'UNEXPECTED' },
    stopRequested && code === 0 ? 'INFO' : 'WARN')
    await unlink(argsFile).catch(() => {})
    await lifecycle.flush()
    return { code, signal }
  }, error => {
    lifecycle.write('process.child_start_failed', { ...evidence, outcome: 'FAILED', errorCode: error.code === 'ENOENT' ? 'JAVA_MISSING' : 'SPAWN' }, 'ERROR')
    void unlink(argsFile).catch(() => {})
    return { code: null, signal: null }
  })
  const lines = createInterface({ input: child.stdout })
  const stderr = createInterface({ input: child.stderr })
  const diagnostics = operationalLog(join(operations, 'backend-process'), { component: 'backend-process',
    category: 'infrastructure', instanceId: config.backendInstanceId, buildVersion: config.backendBuildVersion,
    buildId: config.backendBuildId, releaseId: config.releaseId }, { days: 7, bytes: 5 * 1024 * 1024 })
  function preserve(line, stream) {
    if (!line.trim()) return
    const type = /\b(?:OutOfMemoryError|UnsupportedClassVersionError|NoClassDefFoundError|BindException|FlywayException|PSQLException)\b/.exec(line)?.[0]
    let structured
    try { structured = JSON.parse(line) } catch { /* Raw JVM output is classified without copying its contents. */ }
    const exceptionType = type ?? (typeof structured?.exceptionType === 'string' && /^[\w.$]{1,100}$/.test(structured.exceptionType)
      ? structured.exceptionType : undefined)
    if (line.startsWith('\tat ') || line.startsWith('\t...')) return
    diagnostics.write(type === 'OutOfMemoryError' ? 'process.jvm.out_of_memory' : /fatal error has been detected/i.test(line)
      ? 'process.jvm.fatal' : 'process.output.observed',
    { stream, exceptionType, requestId: validId.test(structured?.requestId ?? '') ? structured.requestId : undefined,
      outcome: 'OBSERVED' }, stream === 'stderr' ? 'WARN' : 'INFO')
  }
  stderr.on('line', line => preserve(line, 'stderr'))
  const ready = new Promise((resolveReady, reject) => {
    lines.on('line', line => {
      const prefix = 'COMMON_REVIEW_READY '
      if (line.startsWith(prefix)) {
        try { resolveReady(JSON.parse(line.slice(prefix.length))) } catch (error) { reject(error) }
      } else preserve(line, 'stdout')
    })
    closed.then(({ code }) => reject(new Error('Review Backend exited before readiness (code ' + code + ').')), reject)
  })
  child.stdin.on('error', () => {}) // The exit/readiness path above reports failed starts.
  child.stdin.write(JSON.stringify(config) + '\n')
  return { child, closed, ready, diagnostics, requestStop: () => { stopRequested = true; child.stdin.end() } }
}

async function waitFor(result, milliseconds, message) {
  const timer = new AbortController()
  try {
    return await Promise.race([result, delay(milliseconds, null, { signal: timer.signal }).then(() => { throw new Error(message) })])
  } finally {
    timer.abort()
  }
}

function print(state) {
  console.log('PC      ' + state.origins[0])
  if (state.origins.length > 2) console.log('iPhone  ' + state.origins[2])
  console.log('검토 계정으로 로그인')
  console.log('Flyway  V' + state.schema + ' / sample date ' + state.date)
}

async function manage(action, replace = false) {
  const data = await readOptional(activePath)
  if (!data) {
    if (await readOptional(lockPath)) throw new Error('Review launcher is starting or stopping. Check its terminal.')
    console.log('Common review is stopped.')
    return
  }
  const state = JSON.parse(data)
  if (!Number.isInteger(state.port) || state.port < 1024 || state.port > 65535 || !/^[a-f0-9]{64}$/.test(state.key)) {
    throw new Error('Invalid local launcher state.')
  }
  const response = await fetch(`http://${localhost}:${state.port}/__review/launcher/${action}`, {
    method: 'POST', headers: { 'X-Review-Key': state.key, ...(replace && { 'X-Overload-Stop-Reason': 'release' }) },
    signal: AbortSignal.timeout(5_000),
  }).catch(() => { throw new Error('The recorded review gateway is unreachable. Check the launcher terminal.') })
  if (response.status !== 204) throw new Error('Review gateway identity did not match.')
  if (action === 'status') return print(state)
  for (let i = 0; i < 90; i++) {
    if (!await readOptional(lockPath)) { console.log('Common review stopped. The database volume is retained.'); return }
    await delay(500)
  }
  throw new Error('Review shutdown is still pending. Check the launcher terminal.')
}

async function smoke(args) {
  const { values: { lan } } = parseArgs({ args, options: { lan: { type: 'string' } } })
  const active = await readOptional(activePath)
  if (!active) throw new Error('Start the common review before running smoke.')
  const { port } = JSON.parse(active)
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid local launcher port.')
  if (lan && (!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(lan)
    || !Object.values(networkInterfaces()).flat().some(entry => entry.family === 'IPv4' && !entry.internal && entry.address === lan))) {
    throw new Error('--lan must be this PC’s private Wi-Fi IPv4 address.')
  }
  const origins = [`http://${localhost}:${port}`, ...(lan ? [`https://${lan}:4176`] : [])]
  for (const origin of origins) {
    const read = async path => {
      const response = await fetch(origin + path, { redirect: 'error', signal: AbortSignal.timeout(5_000) })
      if (response.status !== 200 || response.headers.has('set-cookie')) throw new Error('Public smoke failed for ' + path)
      return response
    }
    const [health, policy, release, html, worker] = await Promise.all([
      read('/api/v1/health').then(response => response.json()),
      read('/api/v1/app-version').then(response => response.json()),
      read('/release.json').then(response => response.json()),
      read('/').then(response => response.text()),
      read('/sw.js').then(response => response.text()),
    ])
    if (health.status !== 'UP' || policy.latestVersion !== release.version || typeof policy.minimumSupportedVersion !== 'string'
      || !/^[a-f0-9]{24}$/.test(release.id) || !worker.includes(release.id)
      || !Array.isArray(release.appFiles) || !release.appFiles.some(path => typeof path === 'string' && path.endsWith('.js'))
      || !release.appFiles.every(path => typeof path === 'string' && /^\/assets\/[a-zA-Z0-9_.-]+\.(js|css)$/.test(path) && html.includes('"' + path + '"'))) {
      throw new Error('Common review smoke found inconsistent app, worker or server versions.')
    }
    await Promise.all(release.appFiles.map(path => read(path).then(response => response.arrayBuffer())))
    console.log(`${origin} · Spring UP · app ${release.version} · minimum ${policy.minimumSupportedVersion}`)
  }
}

async function serve(action, options) {
  const { port, date: requestedDate, lan: lanIp } = options
  const developerBaseline = options['developer-baseline'] === true
  const currentPath = join(privateState, developerBaseline ? 'developer-baseline' : 'current')
  const exerciseDemo = options['exercise-demo'] ? await readExerciseDemo() : undefined
  const liveEmail = options['live-email'] ? await readLiveEmail() : undefined
  const instanceId = randomUUID()
  const attempt = operationalLog(join(operations, 'preflight'), { component: 'launcher', category: 'lifecycle', instanceId },
    { days: 30, bytes: 1024 * 1024, partBytes: 128 * 1024 })
  if (action !== 'check') {
    attempt.write('process.start_requested', { pid: process.pid, parentPid: process.ppid, port, source: action.toUpperCase(), outcome: 'REQUESTED' })
    attempt.write('process.preflight_started', { outcome: 'STARTED' })
    await attempt.flush()
  }
  const { java, lan, docker, openReviewDatabase } = await preflight(port, lanIp).catch(async error => {
    if (action !== 'check') {
      attempt.write('process.preflight_failed', { port, outcome: 'FAILED',
        errorCode: error.message.includes('is in use') ? 'PORT_IN_USE' : 'PREREQUISITE' }, 'ERROR')
      await attempt.flush()
    }
    throw error
  })
  const [vite, { default: react }, { buildReviewHtml, reviewFixtureEntry }, { appShell }, { isAppVersion, readVersionPolicy }] = await Promise.all([
    import('vite'), import('@vitejs/plugin-react'), import('../tests/fixtures/review-server.mjs'), import('./pwa-build.ts'), import('../src/pwa/version-policy.ts'),
  ]).catch(error => {
    if (error.code === 'ERR_MODULE_NOT_FOUND') throw new Error('Frontend dependencies are missing. Run npm ci.')
    throw error
  })
  if (action === 'check') { console.log('Review prerequisites ready: Node.js, npm dependencies, JDK 25, sibling Backend, local Docker, frontend port.'); return }
  const { version } = JSON.parse(await readFile(join(frontend, 'package.json'), 'utf8'))
  const { minimumSupportedVersion } = readVersionPolicy({
    latestVersion: version, minimumSupportedVersion: options['minimum-supported-version'] ?? '0.1.0',
  })
  await mkdir(privateState, { recursive: true, mode: 0o700 })
  await mkdir(output, { recursive: true })
  const lock = await open(lockPath, 'wx', 0o600).catch(error => {
    if (error.code === 'EEXIST') throw new Error('A review launcher already holds the lock. Run status or stop.')
    throw error
  })
  const lifecycle = await reviewLifecycle(join(operations, 'lifecycle-launcher'), join(privateState, 'ops-launcher.json'),
    { component: 'launcher', instanceId, buildVersion: version })
  let database, processState, gateway, requestLog, registered = false
  let source = 'STARTUP_FAILURE'
  let outcome = 'FAILED'
  let phase = 'DATASET'
  let resolveStop
  const stop = new Promise(done => { resolveStop = done })
  function requestStop(reason, signal) {
    if (source !== 'STARTUP_FAILURE' && source !== 'UNEXPECTED') return
    source = reason
    lifecycle.write('process.stop_requested', { source: reason, signal, outcome: 'REQUESTED' })
    void lifecycle.mark('STOP_REQUESTED')
    resolveStop()
  }
  const onInterrupt = () => requestStop('SIGNAL', 'SIGINT')
  const onTerminate = () => requestStop('SIGNAL', 'SIGTERM')
  process.on('SIGINT', onInterrupt)
  process.on('SIGTERM', onTerminate)
  try {
    await lock.writeFile(String(process.pid))
    const current = await readOptional(currentPath)
    if (current && !validId.test(current)) throw new Error('Invalid local review dataset pointer.')
    if (exerciseDemo && (!current || !await readOptional(join(privateState, current, 'initialized')))) {
      throw new Error('Exercise demo requires the existing initialized common review dataset.')
    }
    const fresh = !current || action === 'reset'
    const dataset = fresh ? randomUUID() : current
    const directory = join(privateState, dataset)
    await mkdir(directory, { mode: 0o700, recursive: true })
    const datePath = join(directory, 'date')
    const savedDate = await readOptional(datePath)
    const date = developerBaseline ? developerBaselineDate : requestedDate ?? savedDate ?? reviewDate()
    if (savedDate && savedDate !== date) throw new Error('Use reset to change the sample date. The existing review DB is retained.')
    if (!savedDate) await writeState(datePath, date)
    const initializedPath = join(directory, 'initialized')
    const initialScopePath = join(directory, 'initial-scenarios')
    const initialScope = await readOptional(initialScopePath)
    const selectedScope = developerBaseline ? 'none' : options.scenarios
    if (!initialScope) await writeState(initialScopePath, selectedScope ?? 'all')
    const initialized = await readOptional(initializedPath)
    if (liveEmail && !initialized) throw new Error('Live email requires the existing initialized developer review dataset.')
    if (!current) await writeState(currentPath, dataset)
    const routineKeyPath = join(directory, 'routine-share-hmac.private')
    const storedRoutineKey = await readOptional(routineKeyPath)
    const routineShareHmacKey = storedRoutineKey ?? randomBytes(32).toString('base64')
    if (!/^[A-Za-z0-9+/]{43}=$/.test(routineShareHmacKey)) throw new Error('Invalid local routine-file signing key.')
    if (!storedRoutineKey) await writeState(routineKeyPath, routineShareHmacKey)
    phase = 'BACKEND_BUILD'
    const classpath = await gradleClasspath()
    const build = await backendIdentity(classpath)
    phase = 'DATABASE'
    database = await openReviewDatabase(docker, directory)
    lifecycle.write('process.database_ready', { outcome: 'READY', port: database.port,
      containerId: database.containerId, reused: !database.startedHere })
    let developerOtp
    if (developerBaseline) {
      const otpPath = join(directory, 'developer-otp.private')
      developerOtp = await readOptional(otpPath)
      if (developerOtp === null) {
        developerOtp = String(randomInt(1_000_000)).padStart(6, '0')
        await writeState(otpPath, developerOtp)
      }
      if (!/^\d{6}$/.test(developerOtp)) throw new Error('Invalid developer review OTP configuration.')
    }
    const origins = [`http://${localhost}:${port}`, `http://localhost:${port}`]
    if (lan) origins.push(`http://${lan.address}:${port}`)
    const outDir = join(output, 'frontend-' + version)
    phase = 'PWA_BUILD'
    let release
    if (options['reuse-frontend']) {
      release = JSON.parse(await readFile(join(outDir, 'release.json'), 'utf8'))
      const worker = await readFile(join(outDir, 'sw.js'), 'utf8')
      const html = await readFile(join(outDir, 'index.html'), 'utf8')
      if (release.version !== version || !/^[a-f0-9]{24}$/.test(release.id) || !worker.includes(release.id)
          || !html.includes(`content="v${version}"`)) throw new Error('Existing review bundle identity did not match.')
      // The preview has its own fixtures and entry point. Refresh it even when
      // the previously verified application release is reused.
      await buildReviewHtml(outDir, ['common-ui-preview.html'])
    } else {
      const staged = outDir + '-' + randomUUID()
      try {
        await vite.build({
          configFile: false, mode: 'ui-review', envDir: false, logLevel: 'warn',
          define: { 'import.meta.env.VITE_HTTP_WORKOUT_REVIEW_ORIGIN': JSON.stringify(origins[2] ?? ''),
            ...(developerBaseline && { __OVERLOAD_REVIEW_RECOVERY_OWNER__: JSON.stringify('3c395d21-a451-47af-88fe-6951aaa4c5d7') }) },
          build: { outDir: staged, emptyOutDir: true },
          plugins: [react(), appShell(version, true, '/common-ui-preview.html'), reviewFixtureEntry(accountEntry)],
        })
        await buildReviewHtml(staged, ['common-ui-preview.html'])
        release = JSON.parse(await readFile(join(staged, 'release.json'), 'utf8'))
        if (release.version !== version) throw new Error('Review bundle version does not match package.json')
        const existing = await readOptional(join(outDir, 'release.json'))
        if (existing !== null) {
          if (existing !== JSON.stringify(release)
            || await readFile(join(outDir, 'sw.js'), 'utf8') !== await readFile(join(staged, 'sw.js'), 'utf8')) {
            throw new Error('The review release already exists with different app files. Increase the version before publishing.')
          }
          await retainReviewAssets(join(staged, 'review-assets'), join(outDir, 'review-assets'))
          await writeState(join(outDir, 'common-ui-preview.html'), await readFile(join(staged, 'common-ui-preview.html'), 'utf8'))
        } else {
          for (const name of await readdir(output)) {
            if (name === 'frontend' || name.startsWith('frontend-') && isAppVersion(name.slice('frontend-'.length))) {
              await retainReviewAssets(join(output, name, 'assets'), join(staged, 'assets'))
            }
          }
          await rename(staged, outDir)
        }
      } finally {
        await rm(staged, { recursive: true, force: true })
      }
    }
    const key = randomBytes(32).toString('hex')
    const runId = randomUUID()
    const backendInstanceId = randomUUID()
    const observabilityProxyKey = randomBytes(32).toString('hex')
    const managementKey = randomBytes(32).toString('hex')
    const managementPort = await selectManagementPort()
    const managementOrigin = 'http://' + localhost + ':' + managementPort
    phase = 'SPRING'
    processState = await startBackend(java, {
      runId, date, scenarios: selectedScope ?? (initialized ? 'none' : initialScope ?? 'all'), databasePort: database.port,
      password: database.password, cluster: database.cluster, key, routineShareHmacKey, exerciseDemo, liveEmail,
      emailAesKey: database.emailAesKey, emailSearchKey: database.emailSearchKey,
      developerOtp, initialized: Boolean(initialized), appLatestVersion: version, appMinimumSupportedVersion: minimumSupportedVersion,
      backendInstanceId, backendBuildVersion: build.version, backendBuildId: build.id, releaseId: release.id,
      operationsDirectory: join(operations, 'backend'), observabilityProxyKey, managementKey, managementPort,
      diagnosticsEnabled: true, diagnosticsOrigins: origins.join(','),
    }, directory, classpath, lifecycle)
    const evidence = await waitFor(Promise.race([
      processState.ready,
      stop.then(() => { throw new Error('Review startup stopped.') }),
    ]), 180_000, 'Review Backend did not become ready.')
    if (evidence.runId !== runId || evidence.backendPid !== processState.child.pid || evidence.instanceId !== backendInstanceId) throw new Error('Review Backend identity mismatch.')
    if (evidence.managementOrigin !== managementOrigin) throw new Error('Review management listener identity mismatch.')
    await verifyV22Ownership(evidence)
    const management = { managementOrigin, managementKey }
    for (let attempt = 0; ; attempt++) {
      const readiness = await managementRead(management, 'health/readiness')
      if (readiness.status === 200 && readiness.body.status === 'UP') break
      if (attempt >= 10 || readiness.status !== 503) throw new Error('Private review readiness failed.')
      await waitFor(Promise.race([delay(500), stop.then(() => { throw new Error('Review startup stopped.') })]),
        5000, 'Private review readiness timed out.')
    }
    lifecycle.write('process.backend_ready', { backendInstanceId, buildId: build.id, releaseId: release.id,
      pid: evidence.backendPid, listener: evidence.backendOrigin, control: evidence.browserControlOrigin, outcome: 'READY' })
    evidence.reviewControlKey = key
    evidence.observabilityProxyKey = observabilityProxyKey
    const accessReview = reviewAccess(evidence, origins, lan, developerBaseline ? undefined : database.prepareOtpRequest, developerOtp, !!liveEmail)
    requestLog = operationalLog(join(operations, 'gateway'), { component: 'gateway', category: 'access',
      instanceId, buildVersion: version, releaseId: release.id }, { days: 7, bytes: 23 * 1024 * 1024 })
    phase = 'GATEWAY'
    gateway = await vite.preview({
      configFile: false, mode: 'ui-review', envDir: false, logLevel: 'warn', build: { outDir },
      preview: { host: lan ? '0.0.0.0' : localhost, port, strictPort: true, proxy: {}, cors: false },
      plugins: [{
        name: 'overload-common-review',
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.url === '/__review/launcher/stop' || req.url === '/__review/launcher/status') {
              const remote = req.socket.remoteAddress?.replace(/^::ffff:/, '')
              if (remote !== localhost || req.headers.host !== `${localhost}:${port}` || req.headers.origin ||
                  req.method !== 'POST' || req.headers['x-review-key'] !== key) { res.writeHead(403).end(); return }
              if (req.url.endsWith('/stop')) res.once('finish', () =>
                requestStop(req.headers['x-overload-stop-reason'] === 'release' ? 'RELEASE' : 'OPERATOR'))
              res.writeHead(204, { 'Cache-Control': 'no-store' }).end()
              return
            }
            const trace = observeProxy(requestLog, req, res)
            if (isPrivateManagementPath(req.url)) {
              res.writeHead(404, { 'Cache-Control': 'no-store' }).end()
              return
            }
            void accessReview(req, res, () => {
              const url = new URL(req.url, origins[0])
              if (['/', '/index.html', '/app-recovery.html', '/sw.js', '/release.json'].includes(url.pathname) || url.searchParams.has('overload-release')) {
                res.setHeader('Cache-Control', 'no-store')
                delete req.headers['if-none-match']
                delete req.headers['if-modified-since']
              }
              if (url.pathname === '/') req.url = '/index.html' + url.search
              next()
            }, trace).catch(error => {
              if (res.destroyed || req.aborted) return
              trace.fail(error, 'GATEWAY')
              if (!res.headersSent && !res.destroyed) res.writeHead(502).end('Review Backend unavailable')
            })
          })
        },
      }],
    })
    const state = { port, key, origins, schema: evidence.schema, date, instanceId, backendInstanceId,
      backendOrigin: evidence.backendOrigin, managementOrigin, managementKey, releaseId: release.id,
      backendBuildVersion: build.version, backendBuildId: build.id }
    const health = await fetch(origins[0] + '/api/v1/health', { signal: AbortSignal.timeout(5_000) })
    if (!health.ok || (await health.json()).status !== 'UP') throw new Error('Integrated review health failed.')
    const versionResponse = await fetch(origins[0] + '/api/v1/app-version', { signal: AbortSignal.timeout(5_000) })
    const published = versionResponse.ok ? await versionResponse.json() : null
    if (published?.latestVersion !== version || published.minimumSupportedVersion !== minimumSupportedVersion) {
      throw new Error('Review backend and bundle versions do not match.')
    }
    if (!initialized) await writeState(initializedPath, 'ready')
    if (action === 'reset') await writeState(currentPath, dataset)
    await writeState(activePath, JSON.stringify(state))
    registered = true
    lifecycle.write('process.ready', { listener: origins[0], port, releaseId: release.id, buildId: build.id, outcome: 'READY' })
    await lifecycle.mark('READY')
    await lifecycle.flush()
    print(state)
    if (action === 'reset' && current) console.log('Prior review volume retained and stopped.')
    phase = 'RUNNING'
    await Promise.race([stop, processState.closed.then(({ code }) => {
      throw new Error('Review Backend exited (code ' + code + ').')
    })])
    outcome = 'NORMAL'
  } catch (error) {
    if (phase === 'RUNNING') source = 'UNEXPECTED'
    lifecycle.write(phase === 'RUNNING' ? 'process.unexpected_exit' : 'process.start_failed',
      { stage: phase, outcome: 'FAILED' }, 'ERROR')
    throw error
  } finally {
    process.off('SIGINT', onInterrupt)
    process.off('SIGTERM', onTerminate)
    try {
      if (gateway) await gateway.close()
      if (processState) {
        processState.requestStop()
        await waitFor(processState.closed, 20_000, 'Review Backend shutdown timed out.').catch(async error => {
          outcome = 'FAILED'
          lifecycle.write('process.stop_timeout', { role: 'backend', pid: processState.child.pid, outcome: 'FAILED' }, 'ERROR')
          lifecycle.write('process.force_stop_requested', { role: 'backend', pid: processState.child.pid, source: 'DEADLINE', outcome: 'REQUESTED' }, 'WARN')
          processState.child.kill()
          await waitFor(processState.closed, 5000, 'Review Backend forced shutdown could not be confirmed.')
          throw error
        })
      }
    } catch (error) {
      outcome = 'FAILED'
      throw error
    } finally {
      try {
        if (database?.startedHere && source !== 'RELEASE') {
          database.stop()
          lifecycle.write('process.database_stopped', { containerId: database.containerId, outcome: 'STOPPED' })
        } else if (database) lifecycle.write('process.database_retained', { containerId: database.containerId, outcome: 'RUNNING' })
      } catch (error) {
        outcome = 'FAILED'
        lifecycle.write('process.database_stop_failed', { outcome: 'UNKNOWN' }, 'WARN')
        throw error
      } finally {
        try {
          if (registered) await rm(activePath, { force: true })
          await lock.close()
          await rm(lockPath)
        } catch (error) {
          outcome = 'FAILED'
          throw error
        } finally {
          lifecycle.write('process.exited', { pid: process.pid, exitCode: outcome === 'NORMAL' ? 0 : 1,
            outcome, source }, outcome === 'NORMAL' ? 'INFO' : 'ERROR')
          await lifecycle.mark('EXITED')
          await Promise.all([lifecycle.flush(), requestLog?.flush(), processState?.diagnostics.flush()])
        }
      }
    }
  }
}

async function main() {
  const [action, ...args] = process.argv.slice(2)
  if (!['check', 'start', 'reset', 'status', 'stop', 'smoke', 'ops'].includes(action)) {
    throw new Error('Usage: npm run review:common -- <check|start|reset|status|stop|smoke|ops> [--port 4173] [--lan PRIVATE_IP] [--scenarios all] [--date YYYY-MM-DD] [--exercise-demo|--developer-baseline]')
  }
  if (action === 'smoke') return smoke(args)
  if (action === 'ops') {
    const { values } = parseArgs({ args, options: { meter: { type: 'string' } } })
    const state = JSON.parse(await readOptional(activePath) ?? '{}')
    const endpoints = values.meter ? ['metrics/' + values.meter] : ['health/liveness', 'health/readiness', 'metrics']
    for (const endpoint of endpoints) {
      console.log(JSON.stringify(await managementRead(state, endpoint)))
    }
    return
  }
  if (action === 'status' || action === 'stop') {
    const replace = action === 'stop' && args.length === 1 && args[0] === '--replace-release'
    if (args.length && !replace) throw new Error('Only stop accepts --replace-release.')
    return manage(action, replace)
  }
  const { values } = parseArgs({ args, options: {
    port: { type: 'string', default: '4173' }, lan: { type: 'string' },
    scenarios: { type: 'string' }, date: { type: 'string' }, 'exercise-demo': { type: 'boolean' },
    'developer-baseline': { type: 'boolean' }, 'minimum-supported-version': { type: 'string' },
    'reuse-frontend': { type: 'boolean' }, 'live-email': { type: 'boolean' },
  } })
  if (values['reuse-frontend'] && action !== 'start') throw new Error('Use --reuse-frontend only on start.')
  if (values['minimum-supported-version'] !== undefined && action !== 'start') throw new Error('Use --minimum-supported-version only on start.')
  const port = Number(values.port)
  if (!/^\d+$/.test(values.port) || !Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Use a port from 1024 to 65535.')
  if (values['live-email'] && (action !== 'start' || port !== 4175 || !values['developer-baseline'])) {
    throw new Error('Use --live-email on start --port 4175 --developer-baseline.')
  }
  // This opt-in is for a confirmed non-billable allowance in the existing review subscription.
  if (values['exercise-demo'] && (action !== 'start' || port !== 4175)) {
    throw new Error('Use --exercise-demo on start --port 4175.')
  }
  if (values['exercise-demo'] && values.scenarios !== undefined && values.scenarios !== 'none') {
    throw new Error('Exercise demo review uses the existing dataset without applying scenarios.')
  }
  if (values['developer-baseline'] && (action !== 'start' || values['exercise-demo'] || values.date || values.scenarios)) {
    throw new Error('Use --developer-baseline on start without --exercise-demo, --date or --scenarios.')
  }
  if (values.date && (!/^\d{4}-\d{2}-\d{2}$/.test(values.date) || !Number.isFinite(Date.parse(values.date)) ||
      new Date(values.date).toISOString().slice(0, 10) !== values.date)) throw new Error('Use a valid date in YYYY-MM-DD format.')
  if (values.date && values.date > reviewDate()) throw new Error('The review date cannot be in the future (Asia/Seoul).')
  if (values.scenarios !== undefined) {
    const selected = values.scenarios.split(',')
    if (new Set(selected).size !== selected.length || selected.some(name => !scopes.includes(name)) ||
        selected.length > 1 && selected.some(name => name === 'all' || name === 'none')) {
      throw new Error('Use all, none, or a comma-separated list of ' + scopes.slice(2).join(',') + '.')
    }
  }
  process.chdir(frontend)
  await serve(action, { ...values, port })
}

main().catch(error => { console.error(error.message); process.exitCode = 1 })
