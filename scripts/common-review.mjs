import { spawn, spawnSync } from 'node:child_process'
import { randomBytes, randomInt, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { access, copyFile, mkdir, readFile, readdir, open, rename, rm, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { createServer } from 'node:net'
import { networkInterfaces } from 'node:os'
import { join, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs, parseEnv } from 'node:util'
import { verifyV22Ownership } from '../tests/fixtures/v22-environment.mjs'
import { reviewAccess } from './home-review-access.mjs'
import { reviewTrace } from './catalog-review-trace.ts'

const frontend = fileURLToPath(new URL('../', import.meta.url))
const backend = resolve(frontend, '../overload-server')
const privateState = join(frontend, '.local-backups/common-review')
const output = join(frontend, 'logs/common-review')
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
  const tasks = ['--no-daemon', '--console=plain', '-q', '-I', 'scripts/home-review.gradle', 'homeReviewClasspath']
  const child = windows
    ? spawn('cmd.exe', ['/d', '/c', 'gradlew.bat', ...tasks], { cwd: backend, stdio: 'inherit', windowsHide: true })
    : spawn('sh', ['gradlew', ...tasks], { cwd: backend, stdio: 'inherit' })
  return once(child, 'close').then(([code]) => {
    if (code !== 0) throw new Error('Gradle could not build the review test classpath.')
    return readFile(join(backend, 'build/home-review/classpath.txt'), 'utf8')
  })
}

async function startBackend(java, config, directory, classpath) {
  const arg = value => '"' + value.replaceAll('\\', '\\\\').replaceAll('"', '\\"') + '"'
  const argsFile = join(output, 'backend.args')
  await writeFile(argsFile, ['-cp', arg(classpath.trim()), 'com.overload.testfixture.CommonReviewEnvironment', arg(directory)].join('\n'))
  const child = spawn(java, ['@' + argsFile], { cwd: backend, stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true })
  const closed = once(child, 'close').then(([code]) => code)
  const lines = createInterface({ input: child.stdout })
  const ready = new Promise((resolveReady, reject) => {
    lines.on('line', line => {
      const prefix = 'COMMON_REVIEW_READY '
      if (line.startsWith(prefix)) {
        try { resolveReady(JSON.parse(line.slice(prefix.length))) } catch (error) { reject(error) }
      } else if (line.trim()) {
        console.log(line)
      }
    })
    closed.then(code => reject(new Error('Review Backend exited before readiness (code ' + code + ').')), reject)
  })
  child.stdin.on('error', () => {}) // The exit/readiness path above reports failed starts.
  child.stdin.write(JSON.stringify(config) + '\n')
  return { child, closed, ready }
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
  console.log('Account ' + state.email + ' (검토 계정으로 로그인)')
  console.log('Flyway  V' + state.schema + ' / sample date ' + state.date)
}

async function manage(action) {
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
    method: 'POST', headers: { 'X-Review-Key': state.key }, signal: AbortSignal.timeout(5_000),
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
  const { java, lan, docker, openReviewDatabase } = await preflight(port, lanIp)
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
  let database, processState, gateway, registered = false
  let resolveStop
  const stop = new Promise(done => { resolveStop = done })
  const onSignal = () => resolveStop()
  process.on('SIGINT', onSignal)
  process.on('SIGTERM', onSignal)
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
    if (!current) await writeState(currentPath, dataset)
    const routineKeyPath = join(directory, 'routine-share-hmac.private')
    const storedRoutineKey = await readOptional(routineKeyPath)
    const routineShareHmacKey = storedRoutineKey ?? randomBytes(32).toString('base64')
    if (!/^[A-Za-z0-9+/]{43}=$/.test(routineShareHmacKey)) throw new Error('Invalid local routine-file signing key.')
    if (!storedRoutineKey) await writeState(routineKeyPath, routineShareHmacKey)
    const classpath = await gradleClasspath()
    database = await openReviewDatabase(docker, directory)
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
    const staged = outDir + '-' + randomUUID()
    try {
      await vite.build({
        configFile: false, mode: 'ui-review', envDir: false, logLevel: 'warn',
        define: { 'import.meta.env.VITE_HTTP_WORKOUT_REVIEW_ORIGIN': JSON.stringify(origins[2] ?? ''),
          __OVERLOAD_DELOAD_MOTION_REVIEW__: developerBaseline,
          ...(developerBaseline && { __OVERLOAD_REVIEW_RECOVERY_OWNER__: JSON.stringify('3c395d21-a451-47af-88fe-6951aaa4c5d7') }) },
        build: {
          outDir: staged, emptyOutDir: true,
          rolldownOptions: { output: { postBanner: async chunk => {
            if (chunk.name !== 'DeloadMotionLayout') return ''
            const notices = await Promise.all(['motion', 'framer-motion'].map(name =>
              readFile(join(frontend, 'node_modules', name, 'LICENSE.md'), 'utf8')))
            return '/*! @license Motion and Framer Motion\n' + notices.join('\n') + '\n*/'
          } } },
        },
        plugins: [react(), appShell(version), reviewFixtureEntry(accountEntry)],
      })
      await buildReviewHtml(staged, ['common-ui-preview.html'])
      const release = JSON.parse(await readFile(join(staged, 'release.json'), 'utf8'))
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
    const key = randomBytes(32).toString('hex')
    const runId = randomUUID()
    processState = await startBackend(java, {
      runId, date, scenarios: selectedScope ?? (initialized ? 'none' : initialScope ?? 'all'), databasePort: database.port,
      password: database.password, cluster: database.cluster, key, routineShareHmacKey, exerciseDemo,
      emailAesKey: database.emailAesKey, emailSearchKey: database.emailSearchKey,
      developerOtp, initialized: Boolean(initialized), appLatestVersion: version, appMinimumSupportedVersion: minimumSupportedVersion,
    }, directory, classpath)
    const evidence = await waitFor(Promise.race([
      processState.ready,
      stop.then(() => { throw new Error('Review startup stopped.') }),
    ]), 180_000, 'Review Backend did not become ready.')
    if (evidence.runId !== runId || evidence.backendPid !== processState.child.pid) throw new Error('Review Backend identity mismatch.')
    await verifyV22Ownership(evidence)
    evidence.reviewControlKey = key
    const accessReview = reviewAccess(evidence, origins, lan, developerBaseline ? undefined : database.prepareOtpRequest, developerOtp)
    const trace = reviewTrace(join(output, 'gateway.jsonl'), 'common-review')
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
              if (req.url.endsWith('/stop')) res.once('finish', resolveStop)
              res.writeHead(204, { 'Cache-Control': 'no-store' }).end()
              return
            }
            trace.observe(req, res, true)
            void accessReview(req, res, () => {
              const url = new URL(req.url, origins[0])
              if (['/', '/index.html', '/sw.js', '/release.json'].includes(url.pathname) || url.searchParams.has('overload-release')) {
                res.setHeader('Cache-Control', 'no-store')
                delete req.headers['if-none-match']
                delete req.headers['if-modified-since']
              }
              if (url.pathname === '/') req.url = '/index.html' + url.search
              next()
            }).catch(() => {
              if (!res.headersSent && !res.destroyed) res.writeHead(502).end('Review Backend unavailable')
            })
          })
        },
      }],
    })
    const state = { port, key, origins, email: evidence.reviewEmail, schema: evidence.schema, date }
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
    print(state)
    if (action === 'reset' && current) console.log('Prior review volume retained and stopped.')
    await Promise.race([stop, processState.closed.then(code => { throw new Error('Review Backend exited (code ' + code + ').') })])
  } finally {
    process.off('SIGINT', onSignal)
    process.off('SIGTERM', onSignal)
    try {
      if (gateway) await gateway.close()
      if (processState) {
        processState.child.stdin.end()
        await waitFor(processState.closed, 20_000, 'Review Backend shutdown timed out.').catch(async error => {
          processState.child.kill()
          await processState.closed
          throw error
        })
      }
    } finally {
      try { database?.stop() } finally {
        if (registered) await rm(activePath, { force: true })
        await lock.close()
        await rm(lockPath)
      }
    }
  }
}

async function main() {
  const [action, ...args] = process.argv.slice(2)
  if (!['check', 'start', 'reset', 'status', 'stop', 'smoke'].includes(action)) {
    throw new Error('Usage: npm run review:common -- <check|start|reset|status|stop|smoke> [--port 4173] [--lan PRIVATE_IP] [--scenarios all] [--date YYYY-MM-DD] [--exercise-demo|--developer-baseline]')
  }
  if (action === 'smoke') return smoke(args)
  if (action === 'status' || action === 'stop') {
    if (args.length) throw new Error('status and stop take no options.')
    return manage(action)
  }
  const { values } = parseArgs({ args, options: {
    port: { type: 'string', default: '4173' }, lan: { type: 'string' },
    scenarios: { type: 'string' }, date: { type: 'string' }, 'exercise-demo': { type: 'boolean' },
    'developer-baseline': { type: 'boolean' }, 'minimum-supported-version': { type: 'string' },
  } })
  if (values['minimum-supported-version'] !== undefined && action !== 'start') throw new Error('Use --minimum-supported-version only on start.')
  const port = Number(values.port)
  if (!/^\d+$/.test(values.port) || !Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Use a port from 1024 to 65535.')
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
