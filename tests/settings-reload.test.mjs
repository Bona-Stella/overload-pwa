import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { build, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { appShell } from '../scripts/pwa-build.ts'
import { overloadViteConfig } from '../vite.config.ts'
import { chromeExecutable, devtoolsPort, headless } from './fixtures/chrome-executable.mjs'
import { bootstrap, deloadSession, DEVICE, OTHER, routine, scope, session, SESSION_EXERCISE, start } from './fixtures/workout-online-data.mjs'
import { analysisFixture, datesFrom, eligibilityFixture, periodFixture, previewFixture } from './fixtures/deload-ui-data.mjs'
import { checkCompletedEligibility } from './fixtures/review/check-completed-eligibility.mjs'
import { checkManufacturerSettings, manufacturerFixture } from './fixtures/review/check-manufacturer-settings.mjs'
import { emptyOverviewGroups } from './fixtures/review/overview-groups.ts'
import { addCardio, applyLocalChange, completeSet, completeWarmup, createLocalWorkout, editDraft, reviewCardio, startExercise, timerAction } from '../src/features/workout-local/model.ts'
import { confirmedWorkoutForUpdate, localWorkout } from '../src/features/workout-local/validation.ts'
import { acceptFinish, intendFinish, sealFinish, sealSnapshot } from '../src/features/workout-local/sync-state.ts'
import { localKey } from '../src/features/workout-local/types.ts'
import { supportAddressLink, supportRecipient } from '../src/features/support/support-email.ts'
import { releaseHistory } from '../src/pwa/release-notes.ts'
import { appRecoveryPath } from '../src/pwa/version-policy.ts'

const marker = 'overload:settings-reload'
const settingsTab = 'nav button[data-tab="settings"]'
const splash = '#startup-splash'
const overlay = '#settings-reload'
const idb = 'overload.workout.v1'
const key = [scope.userId, scope.dataGeneration]
const api = '/api/v1/'
const sessionPath = api + 'auth/session'
const devicesPath = api + 'auth/devices'
const routinesPath = api + 'routines'
const memoPath = api + 'exercise-combination-memos/' + bootstrap.exercises[0].id
const warning = '진행 중인 운동이나 저장 상태를 확인한 뒤 앱을 새로고침해 주세요.'
const reloadButton = `[...document.querySelectorAll('button')].find(b => b.textContent.startsWith('앱 새로고침'))`
const supportFixtureAddress = 'work12-fixture+support@overload.test'
const longSupportAddress = 'work12-fixture+' + 'longaddress'.repeat(4) + '@extended-overload-test-domain.overload.test'
function updateArchive(owner = scope) {
  const workout = createLocalWorkout(session(owner), { ...bootstrap.settings, ...owner })
  const endedAt = Date.parse(workout.startedAt) + 60_000
  intendFinish(workout, endedAt)
  sealFinish(workout)
  const time = workout.finish.endedAt
  acceptFinish(workout, { ...owner, sessionId: workout.sessionId, writerEpoch: workout.writerEpoch,
    acceptedLocalRevision: workout.localRevision, status: 'FINISHED', version: '1', currentVersion: '1',
    endedAt: time, closedAt: time, snapshotSavedAt: time, lastWorkoutSyncedAt: time, duplicate: false, deletedAt: null,
    completionAssessment: { schemaVersion: 2, ruleVersion: 'task009-completion-v2', sessionVersion: '1',
      assessedAt: time, overallWeightPlanComplete: false, exercises: [], pendingApprovals: [] },
    achievement: null, approvalResults: [] })
  assert.ok(localWorkout(workout))
  return workout
}
const stateExpression = `(() => {
  const visible = selector => document.querySelector(selector)?.checkVisibility() ?? false
  const icon = document.querySelector('${overlay} svg')
  const rect = icon?.getBoundingClientRect()
  return { startup: visible('${splash}'), reload: visible('${overlay}'), locked: document.getElementById('root')?.inert,
    contentHidden: document.getElementById('root') && getComputedStyle(document.getElementById('root')).visibility === 'hidden',
    ready: document.getElementById('root')?.childElementCount > 0, tab: document.querySelector('nav [aria-current=page]')?.dataset.tab,
    icon: rect?.width > 0 ? { width: Number(icon.getAttribute('width')), x: rect.x + rect.width / 2, y: rect.y + rect.height / 2,
      animation: getComputedStyle(icon).animationName, duration: getComputedStyle(icon).animationDuration,
      background: getComputedStyle(icon.parentElement).backgroundColor, color: getComputedStyle(icon).color,
      path: icon.querySelector('path').getAttribute('d') } : null,
    navigation: performance.getEntriesByType('navigation')[0]?.type, origin: performance.timeOrigin }
})()`

const releases = new Map()
let releaseRoot

async function fixtureRelease(key, config = {}) {
  if (!releases.has(key)) releases.set(key, (async () => {
    const root = await (releaseRoot ??= mkdtemp(join(tmpdir(), 'settings-releases-')))
    const outDir = join(root, key)
    const start = performance.now()
    await build({ ...config, logLevel: 'error', build: { outDir } })
    if (process.env.OVERLOAD_TEST_PROFILE === '1') console.info('WORK07_BUILD', key, Math.round(performance.now() - start))
    return outDir
  })())
  return releases.get(key)
}

after(async () => {
  if (releaseRoot) await rm(await releaseRoot, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
})

test('A-06 settings reload on the production shell in isolated Chromium', { timeout: 100_000 }, t => runSettingsBrowser(t))
test('PWA app update switches a verified worker once and preserves mandatory blocking during failures', { timeout: 115_000 }, t => runSettingsBrowser(t, 'auto-retry'))
test('WORK 15 mandatory update retains a current sealed workout in IndexedDB', { timeout: 115_000 }, t => runSettingsBrowser(t, 'app-update-workout'))
test('WORK 15 mandatory update rechecks a fixed FINISH without another user action', { timeout: 115_000 }, t => runSettingsBrowser(t, 'app-update-finish'))
test('WORK 15 mandatory update confirms an existing START without submitting it again', { timeout: 115_000 }, t => runSettingsBrowser(t, 'app-update-start'))
test('WORK 15 mandatory update coordinates two idle windows from one application click', { timeout: 115_000 }, t => runSettingsBrowser(t, 'app-update-idle-windows'))
test('WORK C-R1 partial multi-window update reports counts only in developer logs', { timeout: 115_000 }, t => runSettingsBrowser(t, 'app-update-partial-windows'))
test('a second workout window explains its read-only state and regains editing after the owner closes', { timeout: 90_000 }, t => runSettingsBrowser(t, 'editor-window-recovery'))
test('a number picker closes without a change after another device takes the workout', { timeout: 90_000 }, t => runSettingsBrowser(t, 'editor-lost'))
test('an open number picker leaves with a workout that moved to another device', { timeout: 90_000 }, t => runSettingsBrowser(t, 'editor-lost-read'))
test('a running workout opens Settings and returns to the same place', { timeout: 90_000 }, t => runSettingsBrowser(t, 'workout-settings'))
test('WORK 15 mandatory update asks once before discarding an unrecoverable local workout', { timeout: 115_000 }, t => runSettingsBrowser(t, 'app-update-discard'))
test('WORK 11 collects a startup DTO failure and uncaught browser errors without credentials or source text',
  { timeout: 90_000 }, t => runSettingsBrowser(t, 'diagnostics'))
test('PWA keeps an optional release waiting for unproved work and applies it when pressed', { timeout: 90_000 }, t => runSettingsBrowser(t, 'app-update-optional'))
test('PWA waits for the activation marker before committing an update', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-activation-order'))
test('PWA retries a transient policy read while applying an update', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-retry-policy'))
test('PWA keeps a failed update in its window until it is pressed again', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-resume-policy'))
test('PWA detects a release in an already open foreground app and retries a failed worker download', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-retry-asset'))
test('PWA switches once when controllerchange arrives without the cooperative commit message', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-lost-commit'))
test('PWA defers an optional update until the protected START request is resolved', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-protected'))
test('PWA keeps an open guide, updates after it closes and survives a missing guide file', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-guide'))
test('PWA recovers from the normal URL when the cached old document was removed', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-missing-document'))
test('PWA recovers from the normal URL when the old entry script is unavailable', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-missing-entry'))
test('PWA completes a claim of its existing controller even if the commit message is lost', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-claim-lost-commit'))
test('PWA waits for deployment metadata to agree and then offers the release', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-release-skew'))
test('PWA stays usable across repeated releases and downloads only the changed files', { timeout: 115_000 },
  t => runSettingsBrowser(t, 'auto-repeated-releases'))
test('PWA asks a silent window once for each press and updates after it closes', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-silent-window'))
test('A same-origin Common UI Preview does not block the common review app update', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-preview-window'))
test('PWA reveals recoverable startup errors without clearing the workout generation fence', { timeout: 90_000 }, t => runSettingsBrowser(t, 'startup-generation'))
test('Phase B keeps auth startup and the settings version row stable across temporary failures', { timeout: 90_000 }, t => runSettingsBrowser(t, 'startup-version'))
test('the terms and privacy pages open directly whatever the login check answers', { timeout: 60_000 }, t => runSettingsBrowser(t, 'startup-legal'))
test('the first start fetches a dropped app file again and otherwise explains what failed', { timeout: 60_000 }, t => runSettingsBrowser(t, 'startup-asset'))
test('PWA continues on a server restored to an older backup after the device records are discarded', { timeout: 90_000 }, t => runSettingsBrowser(t, 'restored-server'))
test('PWA recovery entry loads the new shell and safely replaces the old controller in the same profile', { timeout: 90_000 }, t => runSettingsBrowser(t, 'app-update-recovery'))
test('PWA hands a protected workout over after its other window closes', { timeout: 100_000 }, t => runSettingsBrowser(t, 'app-update-resume'))
test('PWA hands off an active deload directly from the existing app tab', { timeout: 115_000 }, t => runSettingsBrowser(t, 'app-update-active-deload'))
test('PWA offers an optional release once and applies it only when pressed', { timeout: 100_000 },
  t => runSettingsBrowser(t, 'auto-optional'))
test('PWA opens a postponed release at the next full start', { timeout: 90_000 },
  t => runSettingsBrowser(t, 'auto-relaunch'))
test('PWA applies a required release without a press', { timeout: 100_000 }, t => runSettingsBrowser(t, 'auto-required'))
for (const mode of ['auto-active', 'auto-deload-active']) {
  test('PWA ' + mode + ' does not offer a release during a workout', { timeout: 100_000 }, t => runSettingsBrowser(t, mode))
}
test('F-74 routine file settings preserve preview navigation and original import requests', { timeout: 60_000 }, t => runSettingsBrowser(t, 'routine-files'))
test('F-75 deletion settings share a layout and keep independent export and confirmation flows', { timeout: 60_000 }, t => runSettingsBrowser(t, 'data-removal'))
test('F-76 modal opening frames preserve ready content, scroll and focus', { timeout: 60_000 }, t => runSettingsBrowser(t, 'modal-frames'))
test('Deload detail restores history and renders the server decisions at desktop and mobile widths', { timeout: 100_000 }, t => runSettingsBrowser(t, 'deload-detail'))
test('Public DEMO runs a trial workout in the open page, shows its sample read-only and ends with its login',
  { timeout: 90_000 }, t => runSettingsBrowser(t, 'demo-trial'))
test('Authenticated home resolves an unset analysis time zone once and keeps server settings on reentry',
  { timeout: 100_000 }, t => runSettingsBrowser(t, 'analysis-time-zone'))
test('WORK 09 production shell saves its scoped deload settings and returns to Settings', { timeout: 90_000 }, t => runSettingsBrowser(t, 'deload-policy'))
test('Deload preview confirms routine reorder and starts workout and rest plans in Chromium', { timeout: 100_000 }, t => runSettingsBrowser(t, 'deload-preview'))
for (const theme of ['normal', 'deload']) {
  test('Manufacturer settings preserve the ' + theme + ' routine draft and dropdown', { timeout: 90_000 },
    t => runSettingsBrowser(t, 'manufacturers-' + theme))
}
test('WORK 12 settings support preserves its origin and opens help and release documents', { timeout: 90_000 }, t => runSettingsBrowser(t, 'support'))
test('WORK 12 configured support links and address copy use only the supplied recipient', { timeout: 90_000 }, t => runSettingsBrowser(t, 'support-email'))
test('WORK 12 support address validates and encodes independently of the clipboard', () => {
  for (const address of [undefined, '', '  ', 'mailto:receiver@overload.test', 'r@overload.test?bcc=other', 'r@overload.test\r\nCc: other']) {
    assert.equal(supportRecipient(address), undefined)
  }
  assert.equal(supportAddressLink(supportRecipient(' ' + supportFixtureAddress + ' ')), 'mailto:work12-fixture%2Bsupport@overload.test')
})

async function runSettingsBrowser(t, mode = 'reload') {
  const temp = await mkdtemp(join(tmpdir(), 'a06-'))
  const makerReview = mode.startsWith('manufacturers-') ? manufacturerFixture() : undefined
  const makerDeload = mode === 'manufacturers-deload'
  const evidence = mode === 'reload' ? process.env.OVERLOAD_SETTINGS_RELOAD_EVIDENCE
    : mode === 'deload-detail' ? process.env.OVERLOAD_DELOAD_DETAIL_EVIDENCE
      : mode === 'deload-preview' ? process.env.OVERLOAD_DELOAD_PREVIEW_EVIDENCE
        : mode === 'analysis-time-zone' ? process.env.OVERLOAD_TIME_ZONE_EVIDENCE
          : mode === 'demo-trial' ? process.env.OVERLOAD_DEMO_EVIDENCE
          : mode.startsWith('editor-lost') || mode === 'support' ? process.env.OVERLOAD_SCREEN_EVIDENCE
            : makerReview ? process.env.OVERLOAD_MANUFACTURER_EVIDENCE : undefined
  const recoveryUpdate = mode === 'app-update-recovery'
  const resumeUpdate = mode === 'app-update-resume'
  const finishUpdate = mode === 'app-update-finish'
  const startUpdate = mode === 'app-update-start'
  const activeDeloadUpdate = mode === 'app-update-active-deload'
  const workoutUpdate = mode === 'app-update-workout' || finishUpdate || startUpdate || activeDeloadUpdate
  const discardUpdate = mode === 'app-update-discard'
  const partialWindowsUpdate = mode === 'app-update-partial-windows'
  const idleWindowsUpdate = mode === 'app-update-idle-windows' || partialWindowsUpdate
  const automaticUpdate = mode.startsWith('auto-')
  const activationOrder = mode === 'auto-activation-order'
  const failedAssetUpdate = mode === 'auto-retry-asset'
  const lostCommit = mode === 'auto-lost-commit'
  const lostClaimCommit = mode === 'auto-claim-lost-commit'
  const releaseSkew = mode === 'auto-release-skew'
  const missingShell = mode === 'auto-missing-document' || mode === 'auto-missing-entry'
  const reviewPreviewWindow = mode === 'auto-preview-window'
  const silentWindow = mode === 'auto-silent-window'
  const restoredServer = mode === 'restored-server'
  const optionalUpdate = mode === 'app-update-optional' || recoveryUpdate
  const editorWindowRecovery = mode === 'editor-window-recovery'
  const workoutSettings = mode === 'workout-settings'
  const editorLost = mode.startsWith('editor-lost')
  // What the server answers once another device has taken the workout: nothing, an unreadable workout or its new state.
  let takenBy = null
  const workoutSaves = []
  const updateMode = optionalUpdate || workoutUpdate || discardUpdate || idleWindowsUpdate || resumeUpdate || automaticUpdate || editorWindowRecovery || workoutSettings
  let nextDirectory
  const { version: currentVersion } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  let latestVersion = currentVersion, minimumSupportedVersion = currentVersion, policyFailed = false
  let policyReadsBeforeFailure = 0, remainingPolicyFailures = 0, failedPolicyReads = 0
  let served, documents = 0, sessionStatus = 200, active = null, workerRevision = 0
  let serverGeneration = mode === 'startup-generation' || restoredServer ? '0' : undefined
  let generationFailure = false
  let releaseUnavailable = false
  const guideStates = { home: 'COMPLETED', routine: 'UNSEEN', workout: 'COMPLETED', records: 'UNSEEN' }, guideEnds = []
  let guideFileMissing = false, missingGuideReads = 0
  let startupSessionFailures = 0
  let releaseReads = 0
  let assetFailure
  let recoveryReads = 0
  let activationStarted = false
  let assetUnavailable = failedAssetUpdate
  let failedAssetReads = 0
  const shellReads = []
  let finishActivation
  const gates = new Map()
  const requests = []
  const diagnostics = []
  const inquiries = [], inquiryReplies = []
  const workoutUpdateRequests = []
  const diagnosticTest = mode === 'diagnostics'
  const supportMode = mode === 'support' || mode === 'support-email'
  const supportConfigured = mode === 'support-email'
  const environments = []
  const localSupport = supportConfigured && process.env.OVERLOAD_TEST_LOCAL_SUPPORT_EMAIL === '1'
  const expectedSupportAddress = localSupport
    ? supportRecipient(loadEnv('ui-review', process.cwd(), 'VITE_SUPPORT_EMAIL').VITE_SUPPORT_EMAIL)
    : longSupportAddress
  const diagnosticRequestId = '3d813849-7f79-4216-af3c-fffce1000201'
  let routineFiles
  const deloadToday = '2026-12-09'
  const previewToday = deloadToday
  const deloadDates = datesFrom(deloadToday)
  const previewMode = mode === 'deload-preview'
  const timeZoneReview = mode === 'analysis-time-zone'
  const demoTrial = mode === 'demo-trial'
  const demoSession = userId => ({ userId, tier: 'TEST', publicDemo: true, deviceId: DEVICE, checkedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 7200000).toISOString() })
  let timeZoneReviewSession = demoTrial ? demoSession(scope.userId) : { userId: scope.userId, tier: 'FREE' }
  const previews = [], deloadStarts = []
  let rejectNextDeloadStart = false
  let loseDeloadStart = false
  const originalDays = [1, 3, 5, 6]
  const planningPreset = '81000000-1111-4222-8333-000000000040'
  const extraRoutine = { ...bootstrap.routines[0], id: '81000000-1111-4222-8333-000000000041', name: '미배정 루틴' }
  const importSources = [{ ...bootstrap.routines[0], tag: 'PUSH' }, { ...extraRoutine, tag: 'PULL' },
    ...Array.from({ length: 8 }, (_, index) => ({ ...extraRoutine, id: crypto.randomUUID(), name: `하체 루틴 ${index + 1}`, tag: 'LEGS' }))]
  const importWrites = []
  let lastImport
  const unsetEligibility = eligibilityFixture(null, { eligible: false, timeZone: null, recentActual: false,
    afterPreviousCompletion: false, todayClear: false, activeSessionClear: false, reasons: ['AWAITING_TIME_ZONE'], revision: 'UNAVAILABLE' })
  const noRecentEligibility = eligibilityFixture(deloadToday, { eligible: false, recentActual: false,
    reasons: ['RECENT_GENERAL_ACTIVITY_REQUIRED'] })
  let scheduleZone = timeZoneReview ? null : 'Asia/Seoul'
  let deloadAnalysis = analysisFixture(timeZoneReview ? { timeZone: null, calculationStatus: 'AWAITING_TIME_ZONE' } : undefined)
  let deloadEligibility = { ...scope, activePeriod: false, eligibility: eligibilityFixture(deloadToday) }
  if (timeZoneReview) deloadEligibility.eligibility = unsetEligibility
  let timeZoneFault
  let deloadPeriod = makerDeload ? periodFixture(deloadToday) : null
  let periodSessions = []
  const scheduleWrites = []
  let methodPreview
  const deloadSettings = []
  const deloadPolicies = []
  const deloadPath = api + 'deload-periods'
  const analysisPath = api + 'deload-analysis'
  const frames = []
  const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
    '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' }
  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1')
    const path = url.pathname
    if (path.startsWith(api)) {
      requests.push({ path, method: req.method, document: documents })
      await gates.get(req.method + ' ' + path)?.promise
      await gates.get(path)?.promise
      if (req.aborted) return
      if (makerReview && path === api + 'workout-settings/manufacturers' && req.method === 'PUT') {
        const body = JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString('utf8'))
        return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(makerReview.save(body)))
      }
      if ((makerReview || demoTrial) && path === api + 'workout-sessions/recent-performance/lookup' && req.method === 'POST') {
        const { items } = JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString('utf8'))
        return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
          ...scope, items: items.map(({ key }) => ({ key, latestWeight: null, previousRepetitions: null })),
        }))
      }
      if (path === api + 'support/inquiries' && req.method === 'POST') {
        assert.equal(req.headers['x-csrf-token'], 'isolated-a06')
        const inquiry = JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString('utf8'))
        inquiries.push(inquiry)
        const reply = inquiryReplies.shift()
        if (reply === 'lost') return res.writeHead(201, { 'content-type': 'application/json' }).end('{')
        return res.writeHead(reply?.status ?? 201, { 'content-type': 'application/json', ...reply?.headers })
          .end(JSON.stringify(reply?.data ?? { id: inquiry.requestId, createdAt: new Date().toISOString() }))
      }
      if (diagnosticTest && path === sessionPath) {
        return res.writeHead(200, { 'content-type': 'application/json', 'x-request-id': diagnosticRequestId })
          .end('{"internal":"synthetic-response-marker"}')
      }
      if ((diagnosticTest || mode === 'startup-asset') && path === api + 'diagnostics/client') {
        diagnostics.push({ cookie: req.headers.cookie, origin: req.headers.origin,
          body: JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString('utf8')) })
        return res.writeHead(204).end()
      }
      if (mode === 'startup-version' && path === sessionPath) {
        await delay(400)
        if (startupSessionFailures > 0) {
          startupSessionFailures--
          return res.writeHead(503, { 'content-type': 'application/json' }).end('{"code":"TEMPORARILY_UNAVAILABLE"}')
        }
      }
      if (supportMode && req.method === 'PATCH' && path === devicesPath + '/current') {
        environments.push(JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString('utf8')).executionEnvironment)
        return res.writeHead(204).end()
      }
      if (mode === 'auto-guide' && path === api + 'guide-states') {
        const end = req.method === 'PATCH' ? JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString('utf8')) : null
        if (end) {
          guideEnds.push(end.guide + ' ' + end.state)
          guideStates[end.guide] = end.state
        }
        return res.writeHead(200, { 'content-type': 'application/json' })
          .end(JSON.stringify({ userId: scope.userId, states: guideStates, ...(end && { showReplayHint: false }) }))
      }
      if (path === api + 'app-version') {
        if (mode === 'startup-version') await delay(400)
        let transientFailure = false
        if (policyReadsBeforeFailure > 0) policyReadsBeforeFailure--
        else if (remainingPolicyFailures > 0) {
          remainingPolicyFailures--
          failedPolicyReads++
          transientFailure = true
        }
        const updateRequired = req.headers['x-app-version'] === currentVersion && minimumSupportedVersion !== currentVersion
        return res.writeHead(policyFailed || transientFailure ? 503 : 200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
          .end(JSON.stringify({ latestVersion, minimumSupportedVersion, updateRequired }))
      }
      if (generationFailure && path === routinesPath) return res.writeHead(503, { 'content-type': 'application/json' }).end('{}')
      const methodPath = deloadPeriod && deloadPath + '/' + deloadPeriod.id + '/method'
      if (deloadPeriod?.status === 'ACTIVE') {
        const periodPath = deloadPath + '/' + deloadPeriod.id
        const reply = changes => {
          deloadPeriod = { ...deloadPeriod, version: String(Number(deloadPeriod.version) + 1), ...changes }
          return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ...scope, period: deloadPeriod }))
        }
        const readWrite = async () => {
          const body = JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString('utf8'))
          assert.equal(body.expectedVersion, deloadPeriod.version)
          return body
        }
        if (req.method === 'POST' && path === periodPath + '/routines') {
          const body = JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString('utf8'))
          importWrites.push(body)
          if (lastImport?.requestId === body.requestId) {
            assert.deepEqual(body, lastImport)
            return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ...scope, period: deloadPeriod }))
          }
          if (body.expectedVersion !== deloadPeriod.version) return res.writeHead(409, { 'content-type': 'application/json' })
            .end(JSON.stringify({ code: 'DELOAD_PERIOD_VERSION_CONFLICT' }))
          const imported = body.sourceRoutineIds.map(id => {
            const source = importSources.find(row => row.id === id)
            assert.ok(source)
            const sample = periodFixture(previewToday).routines[0]
            return { ...sample, id: crypto.randomUUID(), retained: false, content: { ...sample.content, label: source.name, tag: source.tag } }
          })
          if (previewMode && !lastImport) {
            lastImport = body
            deloadPeriod = { ...deloadPeriod, version: String(Number(deloadPeriod.version) + 1), routines: [...deloadPeriod.routines, ...imported] }
            return res.writeHead(503, { 'content-type': 'application/json' }).end('{}')
          }
          lastImport = body
          return reply({ routines: [...deloadPeriod.routines, ...imported] })
        }
        if (req.method === 'PUT' && path.startsWith(periodPath + '/routines/') && path.endsWith('/retention')) {
          const body = await readWrite()
          const id = path.split('/').at(-2)
          return reply({ routines: deloadPeriod.routines.map(row => row.id === id ? { ...row, retained: body.retained } : row) })
        }
        if (req.method === 'PUT' && path === periodPath + '/schedule') {
          const body = await readWrite()
          scheduleWrites.push(body.assignments)
          const affected = new Set(body.assignments.map(row => row.date))
          const plans = deloadPeriod.plans.filter(row => !affected.has(row.plannedDate))
          for (const { date, routineId } of body.assignments) {
            if (routineId === null) continue
            const selected = deloadPeriod.routines.find(row => row.id === routineId)
            assert.ok(selected)
            plans.push({ id: crypto.randomUUID(), version: '0', position: 0, routineId, plannedDate: date,
              current: selected.content, deletedAt: null })
          }
          return reply({ plans })
        }
      }
      if (mode === 'deload-detail' && deloadPeriod && [methodPath, methodPath + '/options', methodPath + '/preview',
        deloadPath + '/' + deloadPeriod.id + '/complete', deloadPath + '/' + deloadPeriod.id + '/return-to-general'].includes(path)) {
        const reply = value => res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ...scope, ...value }))
        const { id, version, source } = deloadPeriod
        if (path.endsWith('/options')) return reply({ periodId: id, periodVersion: version, today: deloadPeriod.startDate,
          availableDates: datesFrom(deloadPeriod.startDate).filter(date => !deloadPeriod.performedDates.includes(date)), sourcePresetId: source.presetId, sourcePresetVersion: source.presetVersion,
          options: [{ method: 'REST', split: 'REST', available: true, suggestedDates: [], issues: [] },
            { method: 'FREE', split: 'FREE', available: true, suggestedDates: [], issues: [] },
            { method: 'TWO', split: 'FRONT_BACK', available: true, suggestedDates: datesFrom(deloadPeriod.startDate).slice(0, 2), issues: [] }] })
        const body = JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString('utf8'))
        if (path.endsWith('/preview')) {
          methodPreview = { ...previewFixture(deloadPeriod.startDate, { method: body.method, split: body.split, dates: body.dates }), source,
            periodId: id, periodVersion: version }
          return reply(methodPreview)
        }
        if (path === methodPath) {
          assert.equal(body.previewToken, methodPreview.previewToken)
          assert.equal(body.expectedVersion, version)
          deloadPeriod = { ...deloadPeriod, version: '1', currentMethod: body.method, currentSplit: body.split, plans: [] }
        } else if (path.endsWith('/complete')) {
          deloadPeriod = { ...deloadPeriod, version: '2', status: 'COMPLETED', closedDate: deloadPeriod.startDate,
            closedAt: new Date().toISOString(), endReason: 'MANUAL_COMPLETION', returnedToGeneral: false }
        } else deloadPeriod = { ...deloadPeriod, returnedToGeneral: true }
        return reply({ period: deloadPeriod })
      }
      if (mode === 'deload-detail' && path === api + 'statistics/trend') {
        const fromDate = url.searchParams.get('fromDate'), toDateExclusive = url.searchParams.get('toDateExclusive')
        const dayMs = 86_400_000
        const days = Array.from({ length: (Date.parse(toDateExclusive) - Date.parse(fromDate)) / dayMs }, (_, index) => ({
          date: new Date(Date.parse(fromDate) + index * dayMs).toISOString().slice(0, 10), completedSets: '0', volumeKg: '0',
        }))
        return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ...scope, range: { fromDate, toDateExclusive },
          dimension: url.searchParams.get('dimension'), target: url.searchParams.get('target'), days, totals: { completedSets: '0', volumeKg: '0' } }))
      }
      if ((previewMode || mode === 'deload-detail') && path === deloadPath + '/preview' && req.method === 'POST') {
        const { method, split, dates, presetId } = JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString('utf8'))
        const preview = previewFixture(previewToday, { method, split, dates })
        preview.source.presetId = presetId
        if (previewMode) {
          const labels = { PPL: ['PULL', 'PUSH', 'LEGS'], FRONT_BACK: ['FRONT', 'BACK'], UPPER_LOWER: ['UPPER', 'LOWER'], EQUAL: ['A', 'B', 'C'], ORIGINAL: ['상체 루틴', '하체 루틴'], FREE: [], REST: [] }[split]
          const tags = ['UPPER', 'LOWER']
          preview.source.days = preview.source.days.filter(day => originalDays.includes(day.weekday)).map((day, index) => ({ ...day,
            routine: { ...day.routine, tag: tags[index % tags.length] } }))
          const [sample] = preview.generated.plans
          const cardioComparisons = (sample?.cardio ?? []).flatMap(cardio => [
            { name: '러닝머신', original: [600, '1.5'], target: [300, '0.654321'] },
            { name: '시간만 지정', original: [600, null], target: [300, null] },
            { name: '거리만 변경', original: [600, '1.5'], target: [600, '0.75'] },
          ].map(({ name, original, target }, index) => ({ ...cardio,
            original: { ...cardio.original, id: `81000000-1111-4222-8333-00000000002${index}`,
              plan: { ...cardio.original.plan, name, targetSeconds: original[0], targetDistanceKm: original[1] } },
            target: { ...cardio.target, name, targetSeconds: target[0], targetDistanceKm: target[1],
              inclinePercent: '3', intensity: { mode: 'SPEED', value: '7.5' } } })))
          preview.generated.plans = dates.map((date, index) => ({ date, label: labels[index % labels.length],
            weights: ['인클라인 체스트 프레스', '체스트 프레스'].map((exerciseName, slot) => ({ ...sample.weights[0],
              original: { ...sample.weights[0].original, id: `81000000-1111-4222-8333-00000000001${slot}`, exerciseName,
                approvedWeightKg: slot ? '45' : '80', setCount: 3, minReps: 6, maxReps: 10 },
              weightKg: slot ? '35' : '65', minReps: 5, maxReps: 8 })),
            cardio: index === 0 ? cardioComparisons : [] }))
          preview.previewToken = String(previews.length + 1).padStart(64, '0')
          previews.push(preview)
        }
        return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(preview))
      }
      if (previewMode && path === deloadPath && req.method === 'POST') {
        const body = JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString('utf8'))
        const latest = previews.at(-1)
        if (rejectNextDeloadStart) {
          rejectNextDeloadStart = false
          return res.writeHead(409, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 'DELOAD_PREVIEW_STALE' }))
        }
        if (body.previewToken !== latest.previewToken || body.method !== latest.choice.method || body.split !== latest.choice.split
          || body.presetId !== latest.source.presetId || JSON.stringify(body.dates) !== JSON.stringify(latest.choice.dates)) {
          return res.writeHead(409, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 'DELOAD_PREVIEW_STALE' }))
        }
        const repeated = deloadStarts.at(-1)?.requestId === body.requestId
        deloadStarts.push(body)
        if (repeated) {
          assert.deepEqual(body, deloadStarts.at(-2))
          return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ...scope, period: deloadPeriod }))
        }
        const sample = periodFixture(previewToday)
        deloadPeriod = { ...sample, source: latest.source, currentMethod: body.method, currentSplit: body.split,
          routines: latest.generated.plans.map((plan, index) => ({ ...sample.routines[index], content: { ...sample.routines[index].content, label: plan.label } })),
          plans: latest.generated.plans.map((plan, index) => ({ ...sample.plans[index], plannedDate: plan.date, position: index,
            plan, current: { ...sample.plans[index].current, label: plan.label } })) }
        if (loseDeloadStart) {
          loseDeloadStart = false
          return res.writeHead(503, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 'DELOAD_DATA_UNAVAILABLE' }))
        }
        return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ ...scope, period: deloadPeriod }))
      }
      if (path === analysisPath + '/settings' && req.method === 'PUT') {
        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        const settings = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        deloadSettings.push(settings)
        if (timeZoneFault) {
          const fault = timeZoneFault
          timeZoneFault = undefined
          if (fault === 'unavailable') return res.writeHead(503, { 'content-type': 'application/json' }).end('{"code":"DELOAD_DATA_UNAVAILABLE"}')
          if (fault === 'version') return res.writeHead(409, { 'content-type': 'application/json' }).end('{"code":"DELOAD_VERSION_CONFLICT"}')
          if (fault === 'lost-ack') {
            deloadAnalysis = { ...deloadAnalysis, timeZone: settings.timeZone, version: '1', calculationStatus: 'INITIAL' }
            deloadEligibility.eligibility = { ...noRecentEligibility, timeZone: settings.timeZone }
            res.writeHead(200, { 'content-type': 'application/json', 'content-length': '128' })
            res.write('{')
            await delay(50)
            return res.destroy()
          }
        }
        if (deloadAnalysis.timeZone === null && (timeZoneReview || mode === 'deload-detail')) {
          deloadEligibility.eligibility = { ...(timeZoneReview ? noRecentEligibility : eligibilityFixture(deloadToday)), timeZone: settings.timeZone }
        }
        deloadAnalysis = analysisFixture({ ...deloadAnalysis, enabled: settings.enabled, timeZone: settings.timeZone,
          version: String(Number(deloadAnalysis.version) + 1), calculationStatus: settings.enabled ? 'INITIAL' : 'DISABLED' })
        return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(deloadAnalysis))
      }
      if (path === analysisPath + '/policy' && req.method === 'PUT') {
        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        const settings = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        assert.equal(settings.dataGeneration, scope.dataGeneration)
        assert.equal(settings.expectedVersion, deloadAnalysis.policy.version)
        deloadPolicies.push(settings)
        const { targetWeeks, weightPercent, cardioTimePercent, cardioSpeedPercent } = settings
        deloadAnalysis = { ...deloadAnalysis, recommendationThreshold: { numerator: String(targetWeeks), denominator: '1' },
          policy: { version: String(Number(settings.expectedVersion) + 1), targetWeeks, weightPercent, cardioTimePercent, cardioSpeedPercent } }
        return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(deloadAnalysis))
      }
      if (routineFiles && req.method === 'POST' && [routinesPath + '/export', routinesPath + '/import'].includes(path)) {
        const chunks = []
        for await (const chunk of req) chunks.push(chunk)
        const raw = Buffer.concat(chunks).toString('utf8')
        if (path.endsWith('/export')) {
          routineFiles.exports.push(JSON.parse(raw))
          return res.writeHead(200, { 'content-type': 'application/json', 'content-disposition': 'attachment; filename="overload-routines.json"' })
            .end(routineFiles.file)
        }
        routineFiles.imports.push(raw)
        if (routineFiles.imports.length === 1) return res.writeHead(503, { 'content-type': 'application/json' }).end('{}')
        routineFiles.routines.push({ ...routineFiles.routines[0], id: routineFiles.copyId, name: '가져온 루틴' })
        return res.writeHead(201, { 'content-type': 'application/json' }).end(JSON.stringify({
          routineIds: [routineFiles.copyId], memoStatus: 'SKIPPED_UNVERIFIED', restoredMemoCount: 0, preservedMemoCount: 0,
        }))
      }
      if (editorLost && path === api + 'workout-sessions/' + session().id + '/snapshot') {
        workoutSaves.push(JSON.parse(Buffer.concat(await Array.fromAsync(req)).toString('utf8')))
        if (takenBy === 'offline') return res.destroy()
        if (typeof takenBy === 'object') active = takenBy
        return res.writeHead(409, { 'content-type': 'application/json' }).end('{"code":"EDITOR_OWNERSHIP_LOST"}')
      }
      if (editorLost && workoutSaves.length && takenBy === 'unreadable' && path === api + 'workout-sessions/' + session().id) {
        return res.writeHead(503, { 'content-type': 'application/json' }).end('{"code":"TEMPORARILY_UNAVAILABLE"}')
      }
      const now = Date.now()
      if ((workoutUpdate || discardUpdate || resumeUpdate) && (req.method === 'PUT' && path === api + 'workout-sessions/' + session().id + '/snapshot'
        || finishUpdate && req.method === 'POST' && path === api + 'workout-sessions/' + session().id + '/finish')) {
        workoutUpdateRequests.push({ version: req.headers['x-app-version'], body: Buffer.concat(await Array.fromAsync(req)).toString('utf8') })
        return res.writeHead(503, { 'content-type': 'application/json' }).end('{"code":"TEMPORARILY_UNAVAILABLE"}')
      }
      const data = {
        [api + 'auth/session']: sessionStatus === 200 ? timeZoneReviewSession : { code: 'AUTHENTICATION_REQUIRED' },
        [api + 'auth/csrf']: { headerName: 'X-CSRF-TOKEN', token: 'isolated-a06' },
        [api + 'auth/identities']: { identities: [{ id: scope.userId, provider: 'email' }] },
        [api + 'auth/reauth/email/contact']: { status: 'VERIFIED', maskedEmail: 'f•••@e•••.test',
          emailProof: mode === 'data-removal' || mode === 'modal-frames' ? { valid: true, verifiedAt: new Date(now - 30_000).toISOString(),
            checkedAt: new Date(now).toISOString(), expiresAt: new Date(now + 570_000).toISOString() } : undefined },
        [devicesPath]: { userId: scope.userId, currentDeviceId: null, devices: [] },
        [routinesPath]: { ...scope, routines: routineFiles?.routines ?? (previewMode ? importSources : timeZoneReview ? [] : mode === 'deload-detail' ? [...bootstrap.routines, extraRoutine] : bootstrap.routines) },
        [routinesPath + '/' + routine.id]: routine,
        [memoPath]: { ...scope, version: '1', text: '첫 화면 메모', updatedAt: new Date(now).toISOString() },
        [api + 'workout-settings']: bootstrap.settings,
        [api + 'workout-settings/manufacturers']: makerReview?.preferences ?? { ...bootstrap.scope, version: '0', useAll: true, selectedIds: [], lockedIds: [], routineCounts: {} },
        [api + 'standard-exercises/search-data']: { schemaVersion: 1, exercises: bootstrap.exercises },
        [api + 'standard-exercises/cardio-choices']: { activities: [] },
        [api + 'manufacturers']: { manufacturers: makerReview?.manufacturers ?? [] },
        [api + 'workout-sessions/active']: { ...scope, session: active },
        [api + 'workout-sessions/' + session().id]: active,
        [api + 'weekly-schedule']: { ...scope, stateVersion: '0', activePresetId: OTHER,
          timeZone: scheduleZone, appliedScheduleVersion: null, appliedAt: null, autoEnabled: false, nextRotationAt: null,
          presets: [{ id: OTHER, name: '검수 일정', displayOrder: 1, presetVersion: '0', rotationIncluded: false,
            assignments: (demoTrial ? [1, 2, 3, 4, 5, 6, 7] : previewMode ? originalDays : []).map(dayOfWeek => ({ dayOfWeek, routineId: routine.id })) },
            ...(mode === 'deload-detail' ? [{ id: planningPreset, name: '운동 배정 일정', displayOrder: 2, presetVersion: '0', rotationIncluded: false,
              assignments: [1, 3, 5, 6].map(dayOfWeek => ({ dayOfWeek, routineId: routine.id })) }] : [])] },
        [deloadPath + '/current']: { ...scope, period: deloadPeriod },
        [deloadPath + '/history']: { ...scope, periods: [], nextOffset: null },
        [api + 'workout-sessions/deload/' + deloadPeriod?.id]: { ...scope, periodId: deloadPeriod?.id, sessions: periodSessions },
        [deloadPath + '/eligibility']: deloadEligibility,
        [deloadPath + '/options']: { ...scope, sourcePresetId: url.searchParams.get('presetId') === planningPreset ? planningPreset : OTHER, sourcePresetVersion: '0',
          options: [{ method: 'REST', split: 'REST', available: true, suggestedDates: [], issues: [] },
            ...((previewMode || mode === 'deload-detail') ? [{ method: 'FREE', split: 'FREE', available: true, suggestedDates: [], issues: [] }] : []),
            ...(previewMode ? [{ method: 'KEEP', split: 'ORIGINAL', available: true, suggestedDates: [deloadDates[5], deloadDates[0], deloadDates[2], deloadDates[3]], issues: [] }] : []),
            ...(previewMode || url.searchParams.get('presetId') === planningPreset ? [
              { method: 'THREE', split: 'PPL', available: true, suggestedDates: [deloadDates[0], deloadDates[2], deloadDates[4]], issues: [] },
              { method: 'THREE', split: 'EQUAL', available: true, suggestedDates: [deloadDates[0], deloadDates[2], deloadDates[4]], issues: [] },
              { method: 'TWO', split: 'FRONT_BACK', available: previewMode, suggestedDates: [deloadDates[0], deloadDates[3]], issues: previewMode ? [] : [{ code: 'SPLIT_UNAVAILABLE', sourceId: null }] },
              { method: 'TWO', split: 'EQUAL', available: true, suggestedDates: [deloadDates[0], deloadDates[3]], issues: [] },
              { method: 'TWO', split: 'UPPER_LOWER', available: previewMode, suggestedDates: [deloadDates[0], deloadDates[3]], issues: previewMode ? [] : [{ code: 'SPLIT_UNAVAILABLE', sourceId: null }] },
            ] : [])] },
        [analysisPath]: deloadAnalysis,
        [api + 'statistics/overview']: { statistics: { ...scope, fromDate: url.searchParams.get('fromDate'),
          toDateExclusive: url.searchParams.get('toDateExclusive'), planCoverage: 'PARTIAL_SCHEDULE_HISTORY', plannedWorkoutDays: null,
          routineAchievementPercent: null, summary: { plannedSets: '0', completedSets: '0', reps: '0', volumeLoadKg: null, setsWithoutVolume: '0' },
          officialWorkoutMs: '0', cardioActiveMs: '0', cardioWorkoutDays: '0', days: [], exercises: [], cardio: [] },
          hasCompletedWorkout: false, completedSessions: 0, noPlannedWorkouts: false, effectiveWorkoutDays: null, unknownPlanDays: 7, unverifiableDays: 0, plannedDays: [], cardioByKind: [], plannedCardioMs: null, ...emptyOverviewGroups() },
        [api + 'workout-sessions/closed']: { ...scope, sessions: [], nextCursor: null,
          range: { fromDate: null, toDateExclusive: null, timeZone: null, dateBasis: null } },
      }
      const status = path === sessionPath ? sessionStatus : data[path] === undefined || req.method !== 'GET' ? 404 : 200
      return res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
        .end(JSON.stringify(data[path] ?? { code: 'NOT_FOUND' }, (key, value) => {
          if (serverGeneration !== undefined && key === 'dataGeneration') return serverGeneration
          if (timeZoneReview && key === 'userId' && value === scope.userId) return timeZoneReviewSession.userId
          return value
        }))
    }
    if (req.headers['sec-fetch-dest'] === 'document') documents++
    if (activationOrder && path === '/fixture/finish-activation') {
      activationStarted = true
      finishActivation = () => res.writeHead(204).end()
      return
    }
    if (path === '/release.json') {
      releaseReads++
      if (releaseUnavailable) return res.writeHead(503).end()
    }
    if (path === '/app-recovery.html' && !url.searchParams.has('overload-release')) recoveryReads++
    if (url.searchParams.has('overload-release')) {
      shellReads.push({ directory: served, path })
      if (path === '/index.html') await gates.get('shell')?.promise
    }
    if (served === nextDirectory && assetUnavailable && path === '/index.html' && url.searchParams.has('overload-release')) {
      failedAssetReads++
      return res.writeHead(503).end()
    }
    if ((workoutUpdate || resumeUpdate || silentWindow) && path === '/other-update-window') {
      return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end('<!doctype html><title>Second update client</title>')
    }
    if (reviewPreviewWindow && path === '/common-ui-preview.html') {
      return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        .end('<!doctype html><title>Overload · Common UI Preview</title>')
    }
    if (path.endsWith('.js') && path.startsWith('/assets/')) await gates.get('app')?.promise
    if (guideFileMissing && /^\/assets\/(Home|Records)Example/.test(path)) {
      missingGuideReads++
      return res.writeHead(404).end()
    }
    if (assetFailure?.pattern.test(path) && assetFailure.times-- > 0) {
      if (assetFailure.status) return res.writeHead(assetFailure.status).end()
      return req.socket.destroy()
    }
    const file = path === '/' || path === '/auth/failed' || mode === 'startup-legal' && (path === '/terms' || path === '/privacy') || updateMode && path === '/account' ? '/index.html' : path
    try {
      let bytes = await readFile(join(served, file))
      if (path === '/sw.js' && (lostClaimCommit || lostCommit && served === nextDirectory)) {
        bytes = Buffer.concat([bytes, Buffer.from(`
          const notify = notifyWindows
          notifyWindows = (windows, message) => {
            if (message.type !== 'COMMIT_RELEASE') notify(windows, message)
          }
        `)])
      }
      if (activationOrder && path === '/sw.js' && served === nextDirectory) {
        bytes = Buffer.concat([bytes, Buffer.from(`
          // Model an engine that resolves skipWaiting when activation is requested.
          const skipWaiting = self.skipWaiting.bind(self)
          self.skipWaiting = () => {
            void skipWaiting()
            return Promise.resolve()
          }
          let markerWritten = false
          const put = Cache.prototype.put
          Cache.prototype.put = async function(key, response) {
            if (key !== activationKey) return put.call(this, key, response)
            await fetch('/fixture/finish-activation', { signal: AbortSignal.timeout(6000) })
            await put.call(this, key, response)
            markerWritten = true
          }
          const notify = notifyWindows
          notifyWindows = (windows, message) => {
            if (message.type === 'COMMIT_RELEASE' && !markerWritten) {
              for (const client of windows) client.postMessage({ type: 'FIXTURE_EARLY_COMMIT' })
            }
            notify(windows, message)
          }
        `)])
      }
      res.writeHead(200, { 'content-type': mime[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
        .end(path === '/sw.js' && workerRevision ? Buffer.concat([bytes, Buffer.from('\n// Fixture revision ' + workerRevision)]) : bytes)
    } catch { res.writeHead(404).end() }
  })
  let browser, closed, socket
  const windowVerification = []
  let next = 0, canceledDialogs = 0
  const pending = new Map()
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = ++next
    pending.set(id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params, sessionId }))
  })
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text)
    return result.result.value
  }
  const until = async (action, label, timeout = 12000) => {
    const deadline = Date.now() + timeout
    let last
    while (Date.now() < deadline) {
      try { if (last = await action()) return last }
      catch (error) { last = String(error) }
      await delay(30)
    }
    assert.fail(label + ' · ' + JSON.stringify(last))
  }
  const hold = path => {
    const gate = Promise.withResolvers()
    gates.set(path, gate)
    return () => { gates.delete(path); gate.resolve() }
  }
  const snapshot = () => evaluate(stateExpression)
  const capture = async name => {
    if (!evidence) return
    const image = await send('Page.captureScreenshot', { format: 'png' })
    await writeFile(join(evidence, name + '.png'), Buffer.from(image.data, 'base64'))
  }
  const setMarker = value => evaluate(`sessionStorage.setItem('${marker}', ${value})`)
  const readMarker = () => evaluate(`sessionStorage.getItem('${marker}')`)
  const browserReload = () => send('Page.reload', { ignoreCache: true })
  const ready = async () => until(() => evaluate('document.getElementById("root")?.inert === false'), 'application ready')
    .catch(async error => { throw Error('Startup screen: ' + await evaluate('document.readyState + " · " + document.body?.innerText'), { cause: error }) })
  const openSettings = async () => {
    await until(() => evaluate(`(() => { const button = document.querySelector('${settingsTab}'); if (!button || button.disabled) return false; if (button.getAttribute('aria-current') !== 'page') button.click(); return true })()`), 'settings tab')
    await until(() => evaluate(`!!(${reloadButton}) && document.body.innerText.includes('f•••@e•••.test')`), 'settings account data')
  }
  const clickReload = (times = 1) => evaluate(`(() => { const button = ${reloadButton}; button.focus(); for (let i = 0; i < ${times}; i++) button.click() })()`)
  const idbRequest = (store, method, value, key) => evaluate(`(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('${idb}')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(${JSON.stringify(store)}, '${method === 'get' || method === 'count' ? 'readonly' : 'readwrite'}')
        const request = tx.objectStore(${JSON.stringify(store)})[${JSON.stringify(method)}](...${JSON.stringify(key === undefined ? value === undefined ? [] : [value] : [value, key])})
        tx.oncomplete = () => resolve(request.result)
        tx.onabort = () => reject(tx.error)
      })
    } finally { db.close() }
  })()`)
  const nav = () => send('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + '/' })
  const afterNavigation = before => until(async () => {
    const current = await snapshot()
    return current.origin !== before && current
  }, 'new document')
  const blocked = async () => {
    const before = documents
    // Keep tests independent of an already visible toast from the previous attempt.
    await evaluate(`document.querySelector('[aria-label="알림 닫기"]')?.click()`)
    await clickReload()
    await until(() => evaluate(`!document.getElementById('root').inert && !(${reloadButton})?.disabled && document.body.innerText.includes(${JSON.stringify(warning)})`), 'reload protection notice')
    assert.equal(documents, before)
    const result = await snapshot()
    assert.equal(result.reload, false)
    assert.equal(await readMarker(), null)
  }

  try {
    if (evidence) await mkdir(evidence, { recursive: true })
    if (localSupport) assert.ok(expectedSupportAddress, 'Set VITE_SUPPORT_EMAIL in the local build configuration')
    served = diagnosticTest || mode === 'startup-asset'
        ? await fixtureRelease('diagnostics', { ...overloadViteConfig({ command: 'build', mode: 'production' }, currentVersion, true), configFile: false })
        : localSupport
          ? await fixtureRelease('local-support-email', { configFile: false, mode: 'ui-review', envDir: false, plugins: [react(), appShell(currentVersion, true)] })
          : supportMode
            ? await fixtureRelease(mode, { define: { 'import.meta.env.VITE_SUPPORT_EMAIL': JSON.stringify(supportConfigured ? expectedSupportAddress : '') } })
            : await fixtureRelease('current')
    const nextVersion = currentVersion.replace(/\d+$/, patch => String(BigInt(patch) + 1n))
    if (updateMode) {
      nextDirectory = await fixtureRelease((reviewPreviewWindow ? 'common-review-' : 'next-') + nextVersion, {
        ...(reviewPreviewWindow
          ? { mode: 'ui-review', envDir: false, plugins: [react(), appShell(nextVersion, true, '/common-ui-preview.html')] }
          : overloadViteConfig({ command: 'build', mode: 'production' }, nextVersion)), configFile: false,
      })
    }
    await new Promise((done, fail) => server.once('error', fail).listen(0, '127.0.0.1', done))
    const profile = join(temp, 'profile')
    const launchBrowser = async () => {
      await rm(join(profile, 'DevToolsActivePort'), { force: true })
      browser = spawn(chromeExecutable(), [...headless, '--disable-gpu', '--disable-background-networking',
        '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0', '--window-size=700,810',
        '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
      closed = new Promise(done => browser.once('close', done))
      const port = await devtoolsPort(profile)
      const [target] = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()
      socket = new WebSocket(target.webSocketDebuggerUrl)
      await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail })
      socket.onmessage = onMessage
      await send('Page.enable')
      if (previewMode || makerDeload) await send('Page.addScriptToEvaluateOnNewDocument', { source: `{
        const RealDate = Date, offset = RealDate.parse('${deloadToday}T03:00:00Z') - RealDate.now();
        window.Date = class extends RealDate {
          constructor(...args) { super(...(args.length ? args : [RealDate.now() + offset])); }
          static now() { return RealDate.now() + offset; }
        };
      }` })
      await send('Runtime.enable')
      await send('Network.enable')
      if (mode === 'deload-detail') await send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Seoul' })
      if (timeZoneReview) await send('Emulation.setTimezoneOverride', { timezoneId: 'America/Los_Angeles' })
    }
    const onMessage = ({ data }) => {
      const event = JSON.parse(data)
      if (event.method === 'Runtime.consoleAPICalled' && event.params.args[0]?.value === 'overload-a06-frame') {
        frames.push(JSON.parse(event.params.args[1].value))
      }
      if (event.method === 'Runtime.consoleAPICalled' && event.params.args[0]?.value === 'Overload update window verification') {
        windowVerification.push(event.params.args.slice(1, 3).map(arg => arg.value))
      }
      if (event.method === 'Page.javascriptDialogOpening' && event.params.type === 'beforeunload') {
        void send('Page.handleJavaScriptDialog', { accept: false }).then(() => { canceledDialogs++ }, () => {})
      }
      const callback = pending.get(event.id)
      if (!callback) return
      pending.delete(event.id)
      if (event.error) callback.reject(Error(event.error.message))
      else callback.resolve(event.result)
    }
    await launchBrowser()
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
    await send('Network.setBypassServiceWorker', { bypass: true })
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `{
      let last
      const frame = () => {
        const value = ${stateExpression}
        const mode = JSON.stringify([value.startup, value.reload, value.locked, value.ready, value.tab])
        if (document.getElementById('root') && mode !== last) {
          last = mode
          console.debug('overload-a06-frame', JSON.stringify({ ...value, ms: performance.now() }))
        }
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    }` })

    if (makerReview) {
      await nav()
      await checkManufacturerSettings({ evaluate, until, send, evidence, deload: makerDeload, review: makerReview })
      return
    }
    if (diagnosticTest) {
      const origin = 'http://127.0.0.1:' + server.address().port
      await send('Page.navigate', { url: origin + '/' })
      const events = () => diagnostics.flatMap(row => row.body.events)
      await until(() => events().find(event => event.event === 'client.response.invalid'), 'diagnostic DTO event')
      const invalid = events().find(event => event.event === 'client.response.invalid')
      assert.equal(invalid.requestId, diagnosticRequestId)
      assert.equal(invalid.status, 200)
      await evaluate(`(() => {
        document.cookie = 'fixture=test'
        setTimeout(() => { throw new TypeError('synthetic-browser-marker') }, 0)
        Promise.reject(new Error('synthetic-promise-marker'))
      })()`)
      await until(() => ['UNCAUGHT', 'REJECTION'].every(code => events().some(event => event.errorCode === code)), 'global diagnostic events')
      assert.ok(diagnostics.every(row => row.cookie === undefined && row.origin === origin))
      assert.doesNotMatch(JSON.stringify(diagnostics), /synthetic-(response|browser|promise)-marker|fixture=test/)
      return
    }
    const inquiryDialog = `[...document.querySelectorAll('dialog[open]')].at(-1)`
    const inInquiry = name => evaluate(`(() => {
      const button = [...${inquiryDialog}.querySelectorAll('button')].find(button => button.innerText.trim() === ${JSON.stringify(name)})
      if (!button || button.disabled) return false
      button.click(); return true
    })()`)
    const writeInquiry = async text => {
      await evaluate(`${inquiryDialog}.querySelector('textarea').focus()`)
      await send('Input.insertText', { text })
    }
    const inquiryReceipt = dialogs => until(() => evaluate(`(() => {
      const toast = document.querySelector('[data-screen-fixed][data-tone="success"]')
      if (!toast || document.querySelectorAll('dialog[open]').length !== ${dialogs}) return false
      const { left, right, top, bottom } = toast.getBoundingClientRect()
      return toast.innerText.trim() === '문의를 접수했어요. 답변이 필요한 경우 가입한 이메일로 보내드려요.'
        && left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight
        && toast.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2))
    })()`), 'the inquiry closes and a visible toast confirms the receipt')
    const inquiryText = () => evaluate(`${inquiryDialog}?.innerText ?? ''`)
    if (supportMode) {
      const settings = 'section[aria-label="설정"]'
      const support = 'section[aria-label="고객지원"]'
      const entry = `${settings} [aria-label="서비스 정보 메뉴"] button:last-child`
      const addressLink = `${support} a[href^="mailto:"]:not([href*="?"])`
      const inquiryTitles = ['버그 신고', '기능 건의', '일반 문의']
      const click = name => evaluate(`(() => {
        const button = [...document.querySelectorAll(${JSON.stringify(support + ' button')})]
          .find(button => button.checkVisibility() && (button.querySelector('strong')?.textContent ?? button.getAttribute('aria-label') ?? button.textContent) === ${JSON.stringify(name)})
        button.focus({ preventScroll: true }); button.click()
      })()`)
      const open = async selector => {
        await evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
        await until(() => evaluate(`document.querySelector(${JSON.stringify(support)})?.checkVisibility()`), 'support screen visible')
      }
      const openDocument = async title => {
        await click(title)
        await until(() => evaluate(`document.querySelector('dialog[open] [data-dialog-heading]')?.textContent === ${JSON.stringify(title)}`), title)
        const style = await evaluate(`(() => {
          const dialog = document.querySelector('dialog[open]'), button = dialog.querySelector('[data-dialog-close]')
          const css = getComputedStyle(button), { width, height } = button.getBoundingClientRect()
          return [button.ariaLabel, css.color, css.backgroundColor, width, height, [...dialog.querySelectorAll('button')].filter(node => node.textContent.trim() === '닫기').length]
        })()`)
        assert.deepEqual(style, ['닫기', 'rgb(169, 173, 183)', 'rgba(0, 0, 0, 0)', 44, 44, 0], title)
      }
      const closeDocument = async title => {
        await evaluate(`document.querySelector('dialog[open] [data-dialog-close]').click()`)
        await until(() => evaluate(`!document.querySelector('dialog[open]') && document.activeElement?.querySelector('strong')?.textContent === ${JSON.stringify(title)}`), 'dialog closes and restores focus')
      }
      const viewport = (width, height) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 })
      const appActionsAligned = () => evaluate(`(() => {
        const card = document.querySelector('[aria-label="앱 관리"]');
        const buttons = [...card.querySelectorAll('button')];
        const install = buttons.find(button => button.querySelector('strong')?.textContent === '앱 설치')?.lastElementChild;
        const version = buttons.find(button => button.textContent.trim() === '버전 확인');
        if (!install || !version) return false;
        const metrics = node => {
          const arrow = node.querySelector('svg');
          const style = getComputedStyle(node), bounds = arrow.getBoundingClientRect();
          const box = node.getBoundingClientRect();
          return [style.fontSize, style.color, style.columnGap, bounds.width, bounds.height, bounds.right, bounds.top + bounds.height / 2 - box.top - box.height / 2];
        };
        return JSON.stringify(metrics(install)) === JSON.stringify(metrics(version));
      })()`)
      const fits = () => evaluate(`(() => {
        const screen = document.querySelector(${JSON.stringify(support)})
        return document.documentElement.scrollWidth <= innerWidth && screen.getBoundingClientRect().width <= 520
          && !document.querySelector('nav[aria-label="기본 탐색"]')
          && [...screen.querySelectorAll('button, a')].filter(el => el.checkVisibility())
            .every(el => el.scrollWidth <= el.clientWidth + 1)
      })()`)
      const addressLayout = () => evaluate(`(() => {
        const link = document.querySelector(${JSON.stringify(addressLink)})
        const card = link.closest('.app-card')
        const rows = [...card.children].slice(0, 4)
        const addressRow = rows[3]
        const button = addressRow.querySelector(':scope > button')
        const addressRect = link.getBoundingClientRect(), buttonRect = button.getBoundingClientRect(), cardRect = card.getBoundingClientRect()
        const center = node => { const rect = node.getBoundingClientRect(); return rect.top + rect.height / 2 }
        const size = node => { const rect = node.getBoundingClientRect(); return [rect.width, rect.height] }
        const style = (node, keys) => keys.map(key => getComputedStyle(node)[key])
        const font = node => style(node, ['fontSize', 'fontWeight', 'lineHeight', 'color'])
        const linkStyle = getComputedStyle(link)
        const text = document.createRange()
        text.selectNodeContents(link)
        return {
          titles: rows.map(row => row.querySelector('strong').textContent),
          text: link.textContent,
          lineCount: text.getClientRects().length,
          selectable: linkStyle.userSelect === 'text',
          linkStyle: [linkStyle.textDecorationLine, linkStyle.borderTopWidth, linkStyle.backgroundColor],
          fonts: rows.map(row => [font(row.querySelector('strong')), font(row.querySelector('small'))]),
          addressFont: font(link),
          rowGrid: rows.map(row => style(row, ['paddingInlineStart', 'paddingInlineEnd', 'columnGap', 'alignItems'])),
          separators: rows.map(row => getComputedStyle(row).borderTopWidth),
          heights: rows.map(row => row.getBoundingClientRect().height),
          edges: rows.map(row => { const rect = row.getBoundingClientRect(); return [rect.left, rect.right] }),
          icons: rows.map(row => [...size(row.firstElementChild), ...style(row.firstElementChild, ['borderRadius', 'backgroundColor', 'color'])]),
          glyphs: rows.map(row => row.firstElementChild.querySelector('path').getAttribute('d')),
          centered: rows.every(row => [row.firstElementChild, row.children[1]].every(part => Math.abs(center(part) - center(row)) <= 1))
            && Math.abs(center(button) - center(addressRow)) <= 1,
          copyTarget: size(button), copyFace: size(button.firstElementChild),
          fits: [addressRect, buttonRect].every(rect => rect.left >= cardRect.left && rect.right <= cardRect.right),
          separate: addressRect.right <= buttonRect.left,
        }
      })()`)
      const verifyAddressLayout = (layout, matchHeight) => {
        assert.deepEqual(layout.titles, [...inquiryTitles, '고객지원 이메일'])
        assert.equal(layout.text, expectedSupportAddress)
        assert.ok(layout.fits && layout.separate && layout.selectable && layout.centered)
        assert.deepEqual(layout.linkStyle, ['none', '0px', 'rgba(0, 0, 0, 0)'])
        assert.ok(layout.heights.slice(0, 3).every(height => height === 64))
        assert.ok(matchHeight ? layout.heights[3] === 64 : layout.heights[3] >= 64)
        assert.deepEqual(layout.separators, ['0px', '1px', '1px', '1px'])
        for (let index = 0; index < 4; index++) {
          assert.deepEqual(layout.fonts[index], layout.fonts[0])
          assert.deepEqual(layout.rowGrid[index], ['0px', '0px', '12px', 'center'])
          assert.deepEqual(layout.edges[index], layout.edges[0])
          assert.deepEqual(layout.icons[index], layout.icons[0])
        }
        assert.deepEqual(layout.addressFont, layout.fonts[0][1])
        assert.deepEqual(layout.copyTarget, [44, 44])
        assert.deepEqual(layout.copyFace, [36, 36])
        assert.deepEqual(layout.icons[0], [36, 36, '10px', 'rgb(37, 40, 46)', 'rgb(159, 188, 227)'])
        assert.equal(new Set(layout.glyphs).size, 4, 'each inquiry and the address have a distinct icon')
      }
      await viewport(320, 510)
      await nav()
      await ready()
      await openSettings()
      assert.equal(await appActionsAligned(), true)
      assert.deepEqual(await evaluate(`(() => {
        const main = document.querySelector(${JSON.stringify(settings)});
        return [...main.querySelectorAll(':scope > section')].map(card => [...card.querySelectorAll('strong')].map(title => title.textContent));
      })()`), [
        ['내 계정'],
        ['세트 사이 휴식', '휴식 타이머 알림', '편의 기능', '운동 종목 보기', '사용 제조사 설정', '디로딩 설정'],
        ['앱 새로고침', '앱 설치', '앱 버전'],
        ['루틴 가져오기', '루틴 내보내기'],
        ['공지사항', '사용 가이드', '고객지원'],
        ['이용약관', '개인정보 처리방침'],
        ['전체 운동 데이터 초기화', '회원 탈퇴'],
      ])
      const convenience = 'section[aria-label="편의 기능"]'
      const openConvenience = async () => {
        await evaluate(`[...document.querySelectorAll('${settings} button')].find(row => row.querySelector('strong')?.textContent === '편의 기능').click()`)
        await until(() => evaluate(`!!document.querySelector('${convenience}')`), 'convenience settings')
      }
      const closeConvenience = async () => {
        await evaluate(`document.querySelector('${convenience} button[aria-label="설정으로"]').click()`)
        await until(() => evaluate(`document.activeElement?.querySelector('strong')?.textContent === '편의 기능'`), 'convenience row focus restored')
      }
      await openConvenience()
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('${convenience} [role="switch"]')].map(row => [row.ariaLabel, row.ariaChecked])`),
        [['운동 자동 시작', 'false'], ['운동 중 중량 안내', 'true'], ['유산소 거리 자동 추정', 'false']])
      assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth && !document.querySelector('nav[aria-label="기본 탐색"]')`), true)
      const startSwitch = '[role="switch"][aria-label="운동 자동 시작"]', waits = '[role="group"][aria-label="준비 화면이 나오고 몇 분 뒤에 시작할까요?"]'
      const autoStart = () => evaluate(`[document.querySelector('${startSwitch}').ariaChecked, !!document.querySelector('${waits}').closest('[inert]'),
        ...[...document.querySelectorAll('${waits} button')].map(button => button.textContent + (button.ariaPressed === 'true' ? ' 선택' : ''))]`)
      assert.deepEqual(await autoStart(), ['false', true, '2분 선택', '3분', '4분'])
      await evaluate(`document.querySelector('${startSwitch}').click()`)
      await evaluate(`document.querySelectorAll('${waits} button')[2].click()`)
      assert.deepEqual(await autoStart(), ['true', false, '2분', '3분', '4분 선택'])
      const guideSwitch = '[role="switch"][aria-label="운동 중 중량 안내"]'
      await evaluate(`document.querySelector('${guideSwitch}').click()`)
      await closeConvenience()
      await openConvenience()
      assert.equal(await evaluate(`document.querySelector('${guideSwitch}').ariaChecked`), 'false')
      await evaluate(`document.querySelector('${guideSwitch}').click()`)
      assert.equal(await evaluate(`document.querySelector('${guideSwitch}').ariaChecked`), 'true')
      await evaluate(`document.querySelector('${startSwitch}').click()`)
      assert.deepEqual(await autoStart(), ['false', true, '2분', '3분', '4분 선택'], 'OFF keeps the chosen time')
      const estimateSwitch = '[role="switch"][aria-label="유산소 거리 자동 추정"]'
      assert.equal(await evaluate(`document.querySelector('${estimateSwitch}').ariaChecked`), 'false')
      await evaluate(`document.querySelector('${estimateSwitch}').click()`)
      assert.equal(await evaluate(`document.querySelector('${estimateSwitch}').ariaChecked`), 'true')
      assert.ok(await evaluate(`Object.keys(localStorage).some(key => key.startsWith('overload.cardio-estimate.v1:') && localStorage.getItem(key) === 'on')`))
      await evaluate(`document.querySelector('${estimateSwitch}').click()`)
      assert.equal(await evaluate(`document.querySelector('${estimateSwitch}').ariaChecked`), 'false')
      const reported = (...values) => until(() => environments.join() === values.join(), 'reported environment ' + values.at(-1))
      const returnToApp = () => evaluate(`document.dispatchEvent(new Event('visibilitychange'))`)
      await reported('BROWSER')
      await evaluate(`Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })`)
      await returnToApp()
      await reported('BROWSER', 'STANDALONE')
      await closeConvenience()
      assert.deepEqual(await evaluate(`(() => {
        const card = document.querySelector('[aria-label="앱 관리"]');
        return [...card.children].filter(row => row.querySelector('strong')).map(row => [row.querySelector('strong').textContent, getComputedStyle(row).borderTopWidth]);
      })()`), [['앱 새로고침', '0px'], ['앱 버전', '1px']])
      await evaluate('delete navigator.standalone')
      await returnToApp()
      await reported('BROWSER', 'STANDALONE', 'BROWSER')
      await openConvenience()
      await closeConvenience()
      assert.equal(await appActionsAligned(), true)
      assert.deepEqual(await evaluate(`(() => {
        const main = document.querySelector(${JSON.stringify(settings)})
        const row = [...main.querySelectorAll(${JSON.stringify(entry)})].find(button => button.querySelector('strong').textContent === '고객지원')
        return {
          entries: [...main.querySelectorAll('[aria-label="서비스 정보 메뉴"] button strong')].filter(title => title.textContent === '고객지원').length,
          supportTitle: row?.querySelector('strong')?.textContent,
          description: row?.querySelector('small')?.textContent,
          afterApp: row?.closest('section').previousElementSibling?.ariaLabel === '루틴 관리' &&
            row.closest('section').previousElementSibling.previousElementSibling?.ariaLabel === '앱 관리',
          version: main.querySelector('[aria-label="앱 관리"] > div small')?.textContent,
          separate: [...main.querySelectorAll('strong')].some(el => ${JSON.stringify(inquiryTitles)}.includes(el.textContent)),
        }
      })()`), { entries: 1, supportTitle: '고객지원', description: '문의, 도움말 및 서비스 정보', afterApp: true, version: 'v' + currentVersion, separate: false })
      assert.equal(await evaluate(`(() => {
        const logout = [...document.querySelectorAll(${JSON.stringify(settings + ' button')})].find(button => button.textContent === '로그아웃')
        return getComputedStyle(logout).color
      })()`), 'rgb(214, 188, 101)', 'settings warning action keeps its color')
      const originTop = await evaluate(`(() => {
        const row = document.querySelector(${JSON.stringify(entry)})
        row.scrollIntoView({ block: 'center' }); row.focus({ preventScroll: true }); return scrollY
      })()`)
      assert.ok(originTop > 0)
      await open(entry)
      assert.equal(await evaluate('window.scrollY'), 0)
      assert.equal(await evaluate('document.activeElement.textContent'), '고객지원')
      assert.equal(await fits(), true)

      if (supportConfigured) {
        assert.equal(await evaluate(`document.querySelectorAll('a[href^="mailto:"][href*="?"]').length`), 0, 'inquiries no longer open a mail app')
        const layout = await addressLayout()
        verifyAddressLayout(layout, localSupport)
        if (!localSupport) assert.ok(layout.lineCount > 1, 'the long address wraps at 320px')
        await evaluate(`(() => {
          document.addEventListener('click', event => {
            const link = event.target.closest('a[href^="mailto:"]')
            if (link) { event.preventDefault(); window.supportOpened = link.getAttribute('href') }
          })
        })()`)
        await evaluate(`document.querySelector(${JSON.stringify(addressLink)}).click()`)
        const openedAddress = new URL(await evaluate('window.supportOpened'))
        assert.equal(decodeURIComponent(openedAddress.pathname), expectedSupportAddress)
        assert.equal(openedAddress.search, '')
        const origin = await evaluate('location.origin')
        await send('Page.bringToFront')
        await send('Browser.grantPermissions', { origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] })
        await evaluate('window.supportOpened = null')
        await click('이메일 주소 복사')
        await until(() => evaluate(`document.querySelector(${JSON.stringify(support + ' button[data-copied]')})?.getAttribute('aria-label') === '이메일 주소 복사됨'`), 'copy button shows success')
        assert.equal(await evaluate('navigator.clipboard.readText()'), expectedSupportAddress)
        assert.equal(await evaluate('window.supportOpened'), null, 'copying never opens the mail link')
        await send('Browser.grantPermissions', { origin, permissions: [] })
        await click('이메일 주소 복사됨')
        await until(() => evaluate("document.body.innerText.includes('위 이메일 주소를 직접 선택해 복사해 주세요.')"), 'manual copy fallback')
        inquiryReplies.push({ status: 503, data: { code: 'INQUIRY_UNAVAILABLE' } })
        await click('일반 문의')
        await writeInquiry('주소가 보이나요?')
        assert.equal(await inInquiry('보내기'), true)
        await until(async () => (await inquiryText()).includes('이메일로 문의해 주세요'), 'a failed inquiry offers the address')
        assert.ok((await inquiryText()).includes(expectedSupportAddress))
        assert.equal(await evaluate(`${inquiryDialog}.scrollWidth <= ${inquiryDialog}.clientWidth`), true)
        assert.equal(await inInquiry('닫기'), true)
        await until(() => evaluate(`!document.querySelector('dialog[open]')`), 'inquiry closed')
      } else {
        assert.equal(await evaluate(`document.querySelectorAll('a[href^="mailto:"]').length`), 0)
        assert.equal(await evaluate(`document.querySelectorAll(${JSON.stringify(support + ' button:disabled')}).length`), 0, 'inquiries work without an address')
        assert.match(await evaluate('document.body.innerText'), /고객지원 이메일을 준비 중이에요/)
        await click('버그 신고')
        await until(() => evaluate(`document.activeElement?.textContent === '버그 신고'`), 'inquiry opens with its heading focused')
        assert.equal(await inInquiry('보내기'), false, 'an empty inquiry cannot be sent')
        await writeInquiry('첫 줄\n둘째 줄')
        assert.match(await inquiryText(), /8 \/ 2,000자/)
        assert.doesNotMatch(await inquiryText(), /오류 내용/)
        assert.equal(await evaluate(`${inquiryDialog}.scrollWidth <= ${inquiryDialog}.clientWidth`), true)
        inquiryReplies.push('lost', { status: 429, data: { code: 'INQUIRY_TOO_SOON' }, headers: { 'retry-after': '2' } })
        assert.equal(await inInquiry('보내기'), true)
        await until(async () => (await inquiryText()).includes('문의를 보내지 못했어요. 작성한 내용은 그대로 있어요.'), 'lost response')
        assert.equal(await inInquiry('닫기'), true)
        await until(() => evaluate(`document.activeElement?.querySelector('strong')?.textContent === '버그 신고'`), 'focus returns to the row')
        await click('버그 신고')
        assert.equal(await evaluate(`${inquiryDialog}.querySelector('textarea').value`), '첫 줄\n둘째 줄', 'closing keeps the text')
        assert.equal(await inInquiry('보내기'), true)
        await until(async () => (await inquiryText()).includes('1분에 한 번'), 'rate limit')
        assert.equal(await inInquiry('보내기'), false, 'sending waits for Retry-After')
        await until(() => inInquiry('보내기'), 'sending is available after the wait')
        await inquiryReceipt(0)
        await until(() => evaluate(`document.activeElement?.querySelector('strong')?.textContent === '버그 신고'`), 'focus returns to the row after sending')
        assert.equal(inquiries.length, 3)
        assert.deepEqual(inquiries[1], inquiries[0])
        assert.deepEqual(inquiries[2], inquiries[0])
        const { requestId, ...sent } = inquiries[0]
        assert.match(requestId, /^[a-f0-9-]{36}$/)
        assert.deepEqual(sent, { expectedUserId: scope.userId, kind: 'BUG', body: '첫 줄\n둘째 줄', appVersion: currentVersion, execution: 'browser' })
        await click('버그 신고')
        assert.equal(await evaluate(`${inquiryDialog}.querySelector('textarea').value`), '', 'a received inquiry starts over')
        await evaluate('history.back()')
        await until(() => evaluate(`!document.querySelector('dialog[open]') && document.querySelector(${JSON.stringify(support)})?.checkVisibility()`), 'back closes only the inquiry')
        await openDocument('자주 묻는 질문')
        assert.equal(await evaluate(`(() => {
          const faq = document.querySelector('dialog[open] details:last-child')
          const question = faq.querySelector('summary')
          question.click()
          const opened = faq.open && faq.querySelector('p').checkVisibility()
          question.click()
          return opened && !faq.open
        })()`), true)
        await closeDocument('자주 묻는 질문')
        await openDocument('사용법')
        assert.match(await evaluate(`document.querySelector('dialog[open]').textContent`), /길게 눌러 다른 칸으로 끌면/)
        assert.doesNotMatch(await evaluate(`document.querySelector('dialog[open]').textContent`), /일정 교환|두 날짜를 선택/)
        assert.deepEqual(await evaluate(`[...document.querySelectorAll('dialog[open] details')].map(entry => entry.open).slice(0, 3)`), [true, false, false])
        assert.equal(await evaluate(`(() => {
          const dialog = document.querySelector('dialog[open]')
          for (const summary of dialog.querySelectorAll('details:not([open]) > summary')) summary.click()
          dialog.scrollTop = dialog.scrollHeight
          return dialog.scrollTop > 0 && dialog.scrollWidth <= dialog.clientWidth
        })()`), true)
        await closeDocument('사용법')
        await click('오픈소스 라이선스')
        await until(() => evaluate("document.querySelector('h1')?.textContent === '오픈소스 라이선스'"), 'license list')
        assert.match(await evaluate('document.body.innerText'), /Pretendard Variable.*OFL-1.1 · 1.3.9/s)
        assert.match(await evaluate('document.body.innerText'), /Google Sans.*OFL-1.1/s)
        assert.match(await evaluate('document.body.innerText'), /Lucide icons.*ISC \/ MIT/s)
        assert.match(await evaluate('document.body.innerText'), /react-dom.*MIT · [0-9]/s)
        await evaluate("[...document.querySelectorAll('button')].find(row => row.querySelector('strong')?.textContent === 'Google Sans').click()")
        await until(() => evaluate("document.querySelector('h1')?.textContent === 'Google Sans'"), 'license detail')
        const expectedLicense = await readFile(join(served, 'licenses/Google-Sans-OFL.txt'), 'utf8')
        assert.equal(await evaluate("document.querySelector('pre').textContent"), expectedLicense)
        for (const width of [320, 393, 1280]) {
          await viewport(width, 850)
          assert.equal(await evaluate("document.querySelector('pre').scrollWidth <= document.querySelector('pre').clientWidth"), true)
        }
        await viewport(320, 510)
        await evaluate('history.back()')
        await until(() => evaluate("document.activeElement.querySelector('strong')?.textContent === 'Google Sans'"), 'license list focus restored')
        await evaluate('history.back()')
        await until(() => evaluate("document.activeElement.querySelector('strong')?.textContent === '오픈소스 라이선스'"), 'support focus restored')
        await openDocument('업데이트 내역')
        assert.deepEqual(await evaluate(`[...document.querySelectorAll('dialog[open] section, dialog[open] details')].map(node => node.querySelector('h3, summary').textContent)`),
          releaseHistory.map((release, index) => 'v' + release.version + (index ? '' : '최신') + release.date.replaceAll('-', '.')))
        assert.equal(await evaluate(`document.querySelectorAll('dialog[open] section > dl').length === 1 && !document.querySelector('dialog[open] details[open]')`), true, 'only the newest version starts open')
        await capture('release-history')
        await closeDocument('업데이트 내역')
      }
      await evaluate(`document.querySelector(${JSON.stringify(support + ' button[aria-label="설정으로"]')}).click()`)
      const returned = () => evaluate(`document.querySelector(${JSON.stringify(settings)})?.checkVisibility()
        && Math.abs(scrollY - ${originTop}) <= 1 && document.activeElement === document.querySelector(${JSON.stringify(entry)})`)
      await until(returned, 'settings returned at the original scroll and focus')
      await evaluate('history.forward()')
      await until(() => evaluate(`document.querySelector(${JSON.stringify(support)})?.checkVisibility()`), 'browser forward returns to support')
      await evaluate('history.back()')
      await until(returned, 'browser back restores settings scroll and focus')
      await viewport(1280, 850)
      assert.equal(await appActionsAligned(), true)
      await open(entry)
      assert.equal(await fits(), true)
      if (supportConfigured) {
        verifyAddressLayout(await addressLayout(), localSupport)
        const selectionPoints = await evaluate(`(() => {
          const text = document.querySelector(${JSON.stringify(addressLink)})
          text.scrollIntoView({ block: 'center' })
          const range = document.createRange()
          range.setStart(text.firstChild, 0)
          range.setEnd(text.firstChild, 8)
          const bounds = range.getBoundingClientRect()
          return { start: Math.ceil(bounds.left), end: Math.floor(bounds.right), y: Math.round(bounds.top + bounds.height / 2) }
        })()`)
        const { start, end, y } = selectionPoints
        await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: start, y, button: 'left', buttons: 1, clickCount: 1 })
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: end, y, button: 'left', buttons: 1 })
        await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: end, y, button: 'left', clickCount: 1 })
        const selection = await evaluate('window.getSelection().toString()')
        assert.ok(selection.length >= 3 && expectedSupportAddress.includes(selection), 'the email text can be selected with a pointer')
        sessionStatus = 401
        await viewport(320, 780)
        await send('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + '/auth/failed?google=suspended&reason=POLICY_VIOLATION' })
        const notice = 'section[aria-label="로그인"] [role="alert"]'
        await until(() => evaluate(`!!document.querySelector('${notice}')?.checkVisibility()`), 'Google sign-in explains the suspension')
        const suspended = await evaluate(`document.querySelector('${notice}').innerText`)
        for (const text of ['이용이 정지된 계정이에요', '사유: 이용약관 위반', '고객지원 이메일로 문의해 주세요.', expectedSupportAddress]) assert.ok(suspended.includes(text), text)
        assert.doesNotMatch(suspended, /자세히|문의하기/)
        assert.deepEqual(await evaluate(`[location.pathname + location.search, document.documentElement.scrollWidth <= innerWidth]`), ['/', true])
      } else {
        const member = timeZoneReviewSession
        timeZoneReviewSession = demoSession(scope.userId)
        await nav()
        await ready()
        await until(() => evaluate(`document.querySelector(${JSON.stringify(support)})?.checkVisibility()`), 'the demo reopens support')
        await click('버그 신고')
        await until(() => evaluate("document.body.innerText.includes('로그인한 회원만 앱에서 문의할 수 있어요.')"), 'demo explanation')
        assert.equal(await evaluate(`!!document.querySelector('dialog[open]')`), false)
        assert.equal(inquiries.length, 3)
        // A browser page opened by a Google return must not replace what the installed app reported.
        timeZoneReviewSession = member
        environments.length = 0
        await send('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + '/auth/failed' })
        await until(() => evaluate(`location.pathname === '/' && !!document.querySelector('nav[aria-label="기본 탐색"]')?.checkVisibility()`), 'signed-in app after a Google return')
        await returnToApp()
        await delay(300)
        assert.deepEqual(environments, [])
        await evaluate(`Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })`)
        await returnToApp()
        await reported('STANDALONE')
      }
      return
    }
    if (mode === 'startup-legal') {
      const open = path => send('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + path })
      const back = () => evaluate(`(() => { const node = [...document.querySelectorAll('button')].find(node => /으로$/.test(node.ariaLabel ?? node.textContent) && node.checkVisibility()); return node && (node.ariaLabel ?? node.textContent) })()`)
      for (const [name, status, path, label, destination] of [
        ['without a server', 503, '/terms', '로그인으로', '.auth-recovery'],
        ['signed in', 200, '/privacy', '홈으로', 'nav [aria-current=page]'],
        ['signed out', 401, '/terms', '로그인으로', '[aria-label=로그인]'],
      ]) await t.test(name, async () => {
        sessionStatus = status
        await open(path)
        await until(() => evaluate(`document.body.innerText.includes('이 문서는 공개 전 검수용')`), 'document')
        await ready()
        assert.equal(await back(), label)
        await evaluate(`[...document.querySelectorAll('button')].find(node => (node.ariaLabel ?? node.textContent) === '${label}' && node.checkVisibility()).click()`)
        await until(() => evaluate(`location.pathname === '/' && !!document.querySelector('${destination}')?.checkVisibility()`), 'the screen behind the document')
      })
      return
    }
    if (mode === 'startup-asset') {
      const script = /^\/assets\/index-[^/]+\.js$/, styles = /^\/assets\/index-[^/]+\.css$/
      const failed = () => evaluate(`(() => { const node = document.querySelector('#startup-error'); return !node.hidden && node.querySelector('#startup-error-information').textContent })()`)
      for (const [name, pattern, status] of [['script', script, undefined], ['styles', styles, 503]]) await t.test('a failed ' + name + ' file', async () => {
        const before = documents
        assetFailure = { pattern, times: 1, status }
        await nav()
        await until(() => documents === before + 2, 'one automatic reload')
        await ready()
        assert.equal(await failed(), false)
        assert.equal(await evaluate(`sessionStorage.getItem('overload.startupRetry')`), null)
        assert.equal(await evaluate(`localStorage.getItem('overload.startupFailure')`), null)
        await until(() => diagnostics.length, 'the server is told after the app starts')
        const { event, component, errorCode, status: answered } = diagnostics.splice(0)[0].body.events[0]
        assert.deepEqual({ event, component, errorCode, status: answered }, { event: 'client.boot.failed', component: 'app', errorCode: 'ASSET', status: 200 })
        assert.equal(await evaluate(`[...document.styleSheets].some(sheet => sheet.href?.includes('/assets/index-'))`), true)
      })
      for (const [name, status, reloads, expected] of [
        ['a server that keeps failing', 502, 0, /HTTP 상태 · 502/], ['a file the server no longer has', 404, 1, /HTTP 상태 · 404/],
        ['no answer', undefined, 0, /연결 · 응답 없음/],
      ]) await t.test(name, async () => {
        const before = documents
        assetFailure = { pattern: script, times: Infinity, status }
        await nav()
        const report = await until(failed, 'the start-up error')
        assert.equal(documents, before + 1 + reloads)
        assert.match(report, /^앱 화면을 열지 못했어요\n오류 코드 · ASSET\n이벤트 · client\.boot\.failed\n발생 시각 · /)
        assert.match(report, /\n파일 · index-[^/\n]+\.js(\n|$)/)
        assert.match(report, expected)
        await delay(1500)
        assert.equal(documents, before + 1 + reloads, 'the error stays without reloading again')
        assetFailure = undefined
        await nav()
        await ready()
      })
      return
    }
    if (mode === 'startup-version') {
      const versionPath = api + 'app-version'
      const reads = path => requests.filter(request => request.path === path).length
      const suspendedPolicy = hold(versionPath)
      startupSessionFailures = 1
      await send('Network.setBypassServiceWorker', { bypass: false })
      await nav()
      await until(() => releaseReads === 1 && reads(versionPath) === 1, 'policy and release reads can start together')
      suspendedPolicy()
      await until(() => reads(sessionPath) === 2, 'initial session retry')
      assert.equal(await evaluate('!!document.querySelector(".auth-recovery, [aria-label=로그인]")'), false)
      await ready()
      await openSettings()
      await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 780, deviceScaleFactor: 1, mobile: true })
      const beforeResume = reads(sessionPath)
      await evaluate(`window.dispatchEvent(new PageTransitionEvent('pageshow')); document.dispatchEvent(new Event('visibilitychange'))`)
      assert.equal(reads(versionPath), 1)
      assert.equal(reads(sessionPath), beforeResume)
      const card = 'document.querySelector(\'[aria-label="앱 관리"]\')'
      const layout = () => evaluate(`(() => {
        const card = ${card}; const row = card.lastElementChild.getBoundingClientRect()
        return [card.getBoundingClientRect().height, row.height]
      })()`)
      const click = label => until(() => evaluate(`(() => {
        const button = [...document.querySelectorAll('button')].find(button => button.innerText.trim() === ${JSON.stringify(label)} && button.checkVisibility())
        if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return false
        button.click(); return true
      })()`), label)
      const before = await layout()
      policyFailed = true
      await click('버전 확인')
      await click('오류 자세히')
      await until(() => evaluate(`document.querySelector('dialog[open]')?.innerText.includes('발생 시각')`), 'common error detail dialog')
      assert.deepEqual(await layout(), before)
      assert.doesNotMatch(await inquiryText(), /문의 정보 복사/)
      await click('문의하기')
      await until(() => evaluate(`document.querySelectorAll('dialog[open]').length === 2 && document.activeElement?.textContent === '버그 신고'`), 'inquiry opens above the details')
      for (const label of ['함께 보낼 오류 내용', '발생 시각', `앱 버전: v${currentVersion} · 브라우저`, '릴리스']) assert.ok((await inquiryText()).includes(label), label)
      assert.equal(await evaluate(`${inquiryDialog}.scrollWidth <= ${inquiryDialog}.clientWidth`), true)
      await writeInquiry('버전 확인이 안 돼요.')
      assert.equal(await inInquiry('보내기'), true)
      await inquiryReceipt(1)
      const { error } = inquiries[0]
      assert.equal(inquiries[0].kind, 'BUG')
      assert.ok(error.title && error.feature && /^[a-f0-9]{24}$/.test(error.releaseId) && Number.isFinite(Date.parse(error.occurredAt)))
      await evaluate(`document.querySelector('[aria-label="알림 닫기"]').click()`)
      await click('문의하기')
      await inInquiry('빼기')
      assert.match(await inquiryText(), /오류 내용은 보내지 않아요/)
      await writeInquiry('오류 없이 보내요.')
      assert.equal(await inInquiry('보내기'), true)
      await inquiryReceipt(1)
      assert.deepEqual([inquiries.length, Object.hasOwn(inquiries[1], 'error')], [2, false])
      assert.equal(reads(versionPath), 3)
      assert.equal(releaseReads, 2)
      policyFailed = false
      await evaluate(`window.dispatchEvent(new Event('online'))`)
      await until(() => reads(versionPath) === 4, 'online rechecks inside the usual interval')
      await until(() => evaluate(`${card}.querySelector('button[data-failed]') === null && ${card}.querySelector('button[aria-busy=true]') === null`), 'recheck clears the failure')
      assert.equal(await evaluate(`!!document.querySelector('dialog[open]')`), true)
      await click('닫기')
      const connection = offline => send('Network.emulateNetworkConditions', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
      await connection(true)
      await until(() => evaluate('!navigator.onLine && !!document.querySelector(".auth-recovery")'), 'offline recovery is available')
      assert.equal(await evaluate('!!document.querySelector("[aria-label=로그인]")'), false)
      await connection(false)
      await until(() => evaluate('navigator.onLine && !!document.querySelector("nav") && !document.querySelector(".auth-recovery")'), 'connected account opens again')
      sessionStatus = 401
      const origin = await evaluate('performance.timeOrigin')
      const session = hold(sessionPath)
      await browserReload()
      await afterNavigation(origin)
      assert.equal(await evaluate('!!document.querySelector(".auth-recovery, [aria-label=로그인]")'), false)
      session()
      await ready()
      assert.equal(await evaluate('!!document.querySelector("[aria-label=로그인]")'), true)
      return
    }
    if (mode === 'startup-generation' || restoredServer) {
      const generationKey = 'overload.workout-generation.v1:' + scope.userId
      const otherGeneration = 'overload.workout-generation.v1:' + OTHER
      const seed = await send('Page.addScriptToEvaluateOnNewDocument', { source:
        `localStorage.setItem(${JSON.stringify(generationKey)}, '2'); localStorage.setItem(${JSON.stringify(otherGeneration)}, '7')` })
      if (restoredServer) await send('Network.setBypassServiceWorker', { bypass: false })
      await nav()
      await ready()
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: seed.identifier })
      await until(() => evaluate("document.body.innerText.includes('서버의 기록이 이 기기보다 이전 상태예요.')"), 'authenticated startup shows generation error')
      assert.equal(requests.some(request => request.path === api + 'workout-sessions/active'), false)
      assert.equal(await evaluate(`localStorage.getItem(${JSON.stringify(generationKey)})`), '2')
      if (restoredServer) {
        await evaluate('navigator.serviceWorker.ready.then(() => true)')
        const oldScope = { ...scope, dataGeneration: '2' }
        const startRequest = { ...start, dataGeneration: '2' }
        await idbRequest('startAttempts', 'put', { ...oldScope, request: startRequest, requestJson: JSON.stringify(startRequest) })
        const click = label => until(() => evaluate(`(() => {
          const button = [...document.querySelectorAll('button')].find(b => b.innerText === ${JSON.stringify(label)})
          if (!button?.checkVisibility() || button.disabled) return false
          button.click(); return true
        })()`), label)
        await click('기록 지우고 계속')
        await click('취소')
        await until(() => evaluate("!document.querySelector('dialog[open]')"), 'the confirmation closes')
        assert.equal(await evaluate(`localStorage.getItem(${JSON.stringify(generationKey)})`), '2')
        assert.ok(await idbRequest('startAttempts', 'get', [scope.userId, '2']))
        await click('기록 지우고 계속')
        await click('지우고 계속')
        await until(() => evaluate(`localStorage.getItem(${JSON.stringify(generationKey)}) === '0'
          && document.body.innerText.includes('홈을 불러오지 못했어요') === false`), 'the workspace opens in the restored server generation')
        assert.equal(await idbRequest('startAttempts', 'get', [scope.userId, '2']) ?? null, null)
        assert.equal(await evaluate(`localStorage.getItem(${JSON.stringify(otherGeneration)})`), '7')
        assert.ok(requests.some(request => request.path === api + 'workout-sessions/active'))
        await openSettings()
        assert.equal(requests.some(request => request.method !== 'GET' && request.path === routinesPath), false)
        return
      }
      generationFailure = true
      const retry = () => until(() => evaluate(`(() => {
        const heading = [...document.querySelectorAll('h2')].find(node => node.textContent === '홈을 불러오지 못했어요')
        const button = heading?.closest('section')?.querySelector('button[data-refresh]:not(:disabled)')
        if (!button?.checkVisibility()) return false
        button.click()
        return true
      })()`), 'ready startup retry control')
      await retry()
      await until(() => evaluate("document.body.innerText.includes('홈을 불러오지 못했어요') && !document.body.innerText.includes('이전 상태예요.')"), 'unknown generation shows a retryable read failure')
      assert.equal(await evaluate(`localStorage.getItem(${JSON.stringify(generationKey)})`), '2')
      assert.equal(requests.some(request => request.path === api + 'workout-sessions/active'), false)
      generationFailure = false
      serverGeneration = '2'
      // The shared refresh control releases its same-frame click guard on the next paint.
      await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))')
      await retry()
      try {
        await until(() => evaluate("document.body.innerText.includes('홈을 불러오지 못했어요') === false && !!document.querySelector('nav')"), 'matching server generation reopens the workspace')
      } catch (error) {
        throw new Error('Recovery screen: ' + await evaluate('document.body.innerText') + '\nRequests: ' + requests.map(r => r.path).join(', '), { cause: error })
      }
      assert.equal(await evaluate(`localStorage.getItem(${JSON.stringify(generationKey)})`), '2')
      assert.equal(requests.some(request => request.path === api + 'workout-sessions/active'), true)
      return
    }
    if (updateMode) {
      await send('Network.setBypassServiceWorker', { bypass: false })
      if (failedAssetUpdate || releaseSkew || silentWindow) await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        const interval = window.setInterval.bind(window)
        window.setInterval = (callback, milliseconds, ...args) => interval(
          callback, milliseconds === 60_000 ? 1800 : milliseconds, ...args)
      ` })
      if (activationOrder) await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        const post = ServiceWorker.prototype.postMessage
        ServiceWorker.prototype.postMessage = function(message, ...rest) {
          if (message.type.startsWith('COOPERATE_')) sessionStorage.setItem('fixture:cooperative-request', message.type)
          return post.call(this, message, ...rest)
        }
        navigator.serviceWorker.addEventListener('message', event => {
          if (event.data?.type === 'FIXTURE_EARLY_COMMIT') sessionStorage.setItem('fixture:early-commit', 'true')
        })
      ` })
      await nav()
      await ready()
      await evaluate('navigator.serviceWorker.ready.then(() => true)')
      const refresh = async () => {
        const origin = await evaluate('performance.timeOrigin')
        await send('Page.reload')
        await afterNavigation(origin)
        await ready()
      }
      await refresh()
      await until(() => evaluate('!!navigator.serviceWorker.controller'), 'first build controlled by its worker')
      await openSettings()
      const versionRow = '[aria-label="앱 관리"]'
      const textIs = text => evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`)
      const button = async (label, within = 'main, dialog[open]') => until(() => evaluate(`(() => {
        const btn=[...document.querySelectorAll(${JSON.stringify(within)})].flatMap(root=>[...root.querySelectorAll('button')])
          .find(node=>node.checkVisibility()&&!node.disabled&&node.getAttribute('aria-disabled')!=='true'
            && (node.getAttribute('aria-label')===${JSON.stringify(label)} || node.textContent.trim().startsWith(${JSON.stringify(label)})));
        if(!btn)return false;btn.click();return true
      })()`), label)
      const runningVersion = version => evaluate(`document.querySelector('${versionRow}')?.innerText.includes('v${version}')`)
      const updateOffered = () => evaluate("document.querySelector('dialog[open] [data-app-update]')?.closest('dialog').innerText.includes('선택 업데이트') === true")
      const pressUpdate = async (label = '업데이트') => {
        await until(updateOffered, 'the update window is open')
        // The window ignores a press that arrives right after it opens.
        await delay(600)
        await button(label, 'dialog[open]')
      }
      const postponedDots = () => evaluate(`[document.querySelector('${settingsTab}'), document.querySelector('${versionRow}')]
        .map(node => !!node.querySelector('[class*="_dot_"]')).join()`)
      const verifyLatest = async () => {
        await button('버전 확인', versionRow)
        await until(() => evaluate(`!!document.querySelector('${versionRow} [data-feedback-icon="check"]')`), 'current bundle equals the published files')
      }
      assert.ok(await runningVersion(currentVersion))
      await verifyLatest()

      if (editorWindowRecovery) {
        active = session({ editorDeviceId: DEVICE })
        await idbRequest('meta', 'put', DEVICE, 'editorDeviceId')
        const original = createLocalWorkout(active)
        original.warmupCompleted = true
        await idbRequest('localWorkouts', 'put', original)
        const origin = `http://127.0.0.1:${server.address().port}/`
        const { targetId } = await send('Target.createTarget', { url: origin })
        const { sessionId: peer } = await send('Target.attachToTarget', { targetId, flatten: true })
        const peerEval = async expression => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, peer)).result.value
        await until(() => peerEval(`navigator.locks.query().then(locks => locks.held.some(lock => lock.name.startsWith('overload.workout.editor:')))`), 'owner window holds the workout lock')
        await send('Page.bringToFront')
        await refresh()
        await openSettings()
        await button('기록', 'nav')
        await until(() => textIs('진행 중인 운동을 마치면 기록을 확인할 수 있어요.'), 'history is blocked with a toast')
        assert.equal(await evaluate(`document.querySelector('${settingsTab}').getAttribute('aria-current')`), 'page')
        await button('홈', 'nav')
        await button('운동 이어가기')
        await until(async () => await textIs('읽기 전용') && await textIs('편집 권한 다시 확인'), 'read-only editor explains the lock')
        await button('편집 권한 다시 확인')
        await until(() => evaluate(`!![...document.querySelectorAll('footer button')].find(b => b.textContent.trim() === '편집 권한 다시 확인' && !b.disabled)`), 'retry leaves the original owner in place')
        assert.equal(await evaluate(`document.querySelector('[data-workout-save-status]').dataset.workoutSaveStatus`), 'readonly')
        assert.equal(await idbRequest('localWorkouts', 'count'), 1)
        await send('Target.closeTarget', { targetId })
        await until(() => evaluate(`navigator.locks.query().then(locks => !locks.held.some(lock => lock.name.startsWith('overload.workout.editor:')))`), 'owner lock released')
        await button('편집 권한 다시 확인')
        await until(() => evaluate(`!!document.querySelector('button[data-click-action$=":start"]:enabled')`), 'the same workout becomes editable')
        await button('운동 시작하기')
        await until(() => evaluate(`!!document.querySelector('button[data-click-action$=":complete:1"]:enabled')`), 'set completion is available')
        await button('운동 종료')
        await until(() => evaluate(`!!document.querySelector('dialog[open]') && [...document.querySelectorAll('dialog[open] button')].some(b => b.textContent === '운동 종료' && !b.disabled)`), 'finish confirmation is available')
        assert.equal(await idbRequest('localWorkouts', 'count'), 1)
        return
      }

      if (workoutSettings) {
        assert.equal(await textIs('운동으로 돌아가기'), false, 'Settings has no way back without a workout')
        active = session({ editorDeviceId: DEVICE })
        await idbRequest('meta', 'put', DEVICE, 'editorDeviceId')
        const original = createLocalWorkout(active)
        original.warmupCompleted = true
        await idbRequest('localWorkouts', 'put', original)
        await refresh()
        await button('홈', 'nav')
        await button('운동 이어가기')
        const inWorkout = () => evaluate(`!!document.querySelector('[data-workout-frame]')?.checkVisibility() && !document.querySelector('nav[aria-label="기본 탐색"]')`)
        const inSettings = () => evaluate(`!!document.querySelector('section[aria-label="설정"]')?.checkVisibility() && document.querySelector('${settingsTab}')?.getAttribute('aria-current') === 'page'`)
        const position = () => evaluate('history.state.overloadNavigation.index')
        await until(inWorkout, 'the workout opens from Home')
        await button('운동 시작하기')
        await until(() => evaluate(`!!document.querySelector('button[data-click-action$=":complete:1"]:enabled')`), 'the first set has started')
        const workoutEntry = await position()
        const reps = () => evaluate(`document.querySelector('[aria-label="1세트 이번 반복 횟수"] > button:nth-child(2)').textContent`)
        await button('1세트 이번 반복 횟수 증가')
        const changedReps = await reps()

        await button('설정', '[data-workout-frame]')
        await until(inSettings, 'the workout leads to Settings')
        assert.equal(await position(), workoutEntry + 1)
        await button('세트 사이 휴식')
        await until(() => evaluate(`!!document.querySelector('section[aria-label="세트 사이 휴식"]')?.checkVisibility()`), 'a settings detail opens')
        await button('설정으로')
        await until(inSettings, 'the detail returns to Settings')
        await button('진행 중인 운동으로 돌아가기')
        await until(inWorkout, 'Settings returns to the workout')
        assert.equal(await position(), workoutEntry, 'the return adds no History entry')
        assert.equal(await reps(), changedReps, 'the unfinished input is kept')

        await evaluate('history.back()')
        await until(() => evaluate(`[...document.querySelectorAll('main button')].some(button => button.textContent.trim() === '운동 이어가기' && button.checkVisibility())`), 'Back leaves the workout for Home')
        await button('설정', 'nav')
        await until(inSettings, 'the Settings tab opens from Home')
        const settingsEntry = await position()
        await button('진행 중인 운동으로 돌아가기')
        await until(inWorkout, 'the Settings tab also resumes the workout')
        assert.equal(await reps(), changedReps)
        await button('설정', '[data-workout-frame]')
        await until(inSettings, 'a workout resumed from Settings goes back there')
        assert.equal(await position(), settingsEntry)
        return
      }

      if (mode === 'auto-repeated-releases') {
        const shells = () => evaluate("caches.keys().then(names => names.filter(name => name.startsWith('overload-static-shell-v1-')).length)")
        // The growth screen loads its own script and stylesheet into the running document.
        await button('기록', 'nav')
        await button('성장 추적')
        await until(() => evaluate(`!!document.querySelector('link[href*="GrowthPanel"]')`), 'growth screen adds its files to the document')
        await until(() => evaluate(`(() => { const back = document.querySelector('button[aria-label="기록으로"]'); back?.click(); return !!back })()`), 'back from the growth screen')
        await openSettings()
        await button('버전 확인', versionRow)
        const lazyScreen = await until(() => evaluate(`(() => {
          const row = document.querySelector('${versionRow}')
          return row.querySelector('[data-feedback-icon="check"]') ? 'latest' : row.innerText.includes('오류 자세히') ? 'failed' : ''
        })()`), 'version check settles')

        let release = hold('shell'), before = await evaluate('performance.timeOrigin')
        served = nextDirectory
        latestVersion = nextVersion
        await button(lazyScreen === 'latest' ? '버전 확인' : '다시 확인', versionRow)
          .catch(() => evaluate("window.dispatchEvent(new Event('online'))"))
        await until(() => shellReads.some(read => read.directory === nextDirectory && read.path === '/index.html'), 'the next release is downloading')
        await delay(1200)
        const usableWhileDownloading = await evaluate("!document.querySelector('nav').closest('[inert]')")
          && await evaluate("[...document.querySelectorAll('dialog[open] button')].some(button => button.textContent === '나중에' && !button.disabled)")
        release()
        await pressUpdate()
        await afterNavigation(before)
        await until(() => evaluate(`document.querySelector('meta[name=overload-release]')?.content === 'v${nextVersion}'`), 'the first release is running')
        const unchangedFontDownloads = shellReads.filter(read => read.directory === nextDirectory && read.path.endsWith('.woff2')).length
        await ready()
        await openSettings()

        const [major, minor, patch] = nextVersion.split('.').map(Number), lastVersion = [major, minor, patch + 1].join('.')
        const lastDirectory = await fixtureRelease('next-' + lastVersion,
          { ...overloadViteConfig({ command: 'build', mode: 'production' }, lastVersion), configFile: false })
        before = await evaluate('performance.timeOrigin')
        served = lastDirectory
        latestVersion = lastVersion
        await button('버전 확인', versionRow)
        await pressUpdate()
        await afterNavigation(before)
        await until(() => evaluate(`document.querySelector('meta[name=overload-release]')?.content === 'v${lastVersion}'`), 'the second release is running')
        assert.deepEqual({ lazyScreen, usableWhileDownloading, unchangedFontDownloads, shells: await shells() },
          { lazyScreen: 'latest', usableWhileDownloading: true, unchangedFontDownloads: 0, shells: 2 })
        return
      }

      if (mode === 'auto-guide') {
        const guideStep = () => evaluate("document.querySelector('[data-guide-step]')?.dataset.guideStep")
        const recheck = () => evaluate(`(() => {
          const now = Date.now
          Date.now = () => now() + 61_000
          try { window.dispatchEvent(new Event('focus')) }
          finally { Date.now = now }
        })()`)
        await button('루틴', 'nav')
        await until(async () => await guideStep() === '1', 'the routine guide opens with its tab')
        const before = await evaluate('performance.timeOrigin'), reads = releaseReads
        served = nextDirectory
        latestVersion = nextVersion
        guideFileMissing = true
        await recheck()
        await until(() => releaseReads > reads, 'the open app checks the new release')
        await delay(4000)
        assert.equal(await evaluate('performance.timeOrigin'), before, 'the app is not reopened under the guide')
        assert.equal(await guideStep(), '1', 'the guide stays open during the version check')
        assert.equal(await updateOffered(), false, 'the update window waits for the guide')
        await evaluate("document.querySelector('[data-guide-skip]').click()")
        await pressUpdate()
        await afterNavigation(before)
        await until(() => evaluate(`document.querySelector('meta[name=overload-release]')?.content === 'v${nextVersion}'`), 'the release is applied after the guide closes')
        await ready()
        assert.deepEqual(guideEnds, ['routine SKIPPED'], 'the closed guide is saved once')

        await button('기록', 'nav')
        await until(() => evaluate(`document.querySelector('nav [aria-current=page]')?.dataset.tab === 'history'`), 'the records tab opens without its guide file')
        await delay(600)
        assert.equal(await guideStep(), undefined)
        assert.equal(await evaluate("!!document.querySelector('nav').closest('[inert]')"), false)
        await openSettings()
        await button('사용 가이드')
        await button('첫 운동 시작하기')
        await until(() => evaluate(`[...document.querySelectorAll('main button')].some(node => node.checkVisibility() && node.textContent.trim() === '다시 시도')`), 'Settings offers a retry for the missing file')
        guideFileMissing = false
        await button('다시 시도')
        await until(async () => await guideStep() === '1', 'the guide opens once its file is available')
        await evaluate("document.querySelector('[data-guide-skip]').click()")
        await until(async () => await guideStep() === undefined, 'the guide returns to its Settings list')
        await evaluate('history.back()')
        await openSettings()
        await verifyLatest()

        guideFileMissing = true
        const missing = missingGuideReads
        await refresh()
        await until(() => missingGuideReads > missing, 'the early download of the records guide is lost')
        await delay(300)
        guideFileMissing = false
        await button('기록', 'nav')
        await until(() => evaluate(`document.querySelector('nav [aria-current=page]')?.dataset.tab === 'history'`), 'the records tab opens')
        await delay(600)
        if (!await guideStep()) {
          await button('홈', 'nav')
          await until(() => evaluate(`document.querySelector('nav [aria-current=page]')?.dataset.tab === 'home'`), 'back on Home')
          await button('기록', 'nav')
        }
        await until(async () => await guideStep() === '1', 'a lost early download does not turn the guide off')
        return
      }

      if (silentWindow) {
        const { targetId } = await send('Target.createTarget', { url: `http://127.0.0.1:${server.address().port}/other-update-window`, background: true })
        await evaluate(`(() => {
          window.fixtureAttempts = 0
          const post = ServiceWorker.prototype.postMessage
          ServiceWorker.prototype.postMessage = function(message, ...rest) {
            if (message.type.startsWith('COOPERATE_')) window.fixtureAttempts++
            return post.call(this, message, ...rest)
          }
        })()`)
        const before = await evaluate('performance.timeOrigin')
        served = nextDirectory
        latestVersion = nextVersion
        await pressUpdate()
        await until(() => evaluate('window.fixtureAttempts === 1'), 'the other window is asked')
        const reason = '다른 창을 닫고 다시 시도해 주세요'
        await until(() => textIs(reason), 'the unanswered request is explained in the window', 30_000)
        await delay(4000)
        assert.ok(await textIs(reason), 'later version checks leave the reason on screen')
        assert.equal(await evaluate('window.fixtureAttempts'), 1)
        assert.equal(await evaluate('performance.timeOrigin'), before)
        await send('Target.closeTarget', { targetId })
        await until(async () => !(await send('Target.getTargets')).targetInfos.some(target => target.targetId === targetId), 'the other window has closed')
        await pressUpdate('다시 시도')
        await afterNavigation(before)
        await until(() => evaluate(`document.querySelector('meta[name=overload-release]')?.content === 'v${nextVersion}'`), 'the next press applies the release')
        return
      }

      if (automaticUpdate) {
        if (lostClaimCommit) {
          const installedRelease = JSON.parse(await readFile(join(served, 'release.json'), 'utf8'))
          const cache = JSON.stringify('overload-static-shell-v1-' + installedRelease.id)
          const marker = JSON.stringify('/?overload-activated=' + installedRelease.id)
          await verifyLatest()
          assert.equal(await evaluate(`caches.open(${cache}).then(entry => entry.delete(${marker}))`), true)
          const before = await evaluate('performance.timeOrigin')
          await button('버전 확인', versionRow)
          await afterNavigation(before)
          await ready()
          await openSettings()
          assert.equal(await runningVersion(currentVersion), true)
          assert.equal(await evaluate(`caches.open(${cache}).then(async entry => !!await entry.match(${marker}))`), true)
          const reopened = await evaluate('performance.timeOrigin')
          await verifyLatest()
          assert.equal(await evaluate('performance.timeOrigin'), reopened)
          return
        }
        const protectedWorkout = mode === 'auto-protected'
        const activeWorkout = mode.endsWith('-active')
        const failure = mode === 'auto-retry'
        const retryPolicy = mode === 'auto-retry-policy'
        const resumePolicy = mode === 'auto-resume-policy'
        const relaunch = mode === 'auto-relaunch'
        const pendingStart = { ...scope, request: start, requestJson: JSON.stringify(start) }
        if (protectedWorkout) await idbRequest('startAttempts', 'put', pendingStart)
        if (activeWorkout) {
          active = (mode === 'auto-deload-active' ? deloadSession : session)({ editorDeviceId: DEVICE })
          await idbRequest('meta', 'put', DEVICE, 'editorDeviceId')
          await refresh()
          await openSettings()
          await until(async () => !!await idbRequest('sessionCopies', 'get', [scope.userId, scope.dataGeneration, active.id, DEVICE, active.writerEpoch]),
            'active workout is visible in the device store')
        }
        let preview
        if (reviewPreviewWindow) {
          const { targetId } = await send('Target.createTarget', {
            url: `http://127.0.0.1:${server.address().port}/common-ui-preview.html?tier=TEST`,
          })
          const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
          preview = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true }, sessionId)).result.value
          await until(() => preview("document.title === 'Overload · Common UI Preview' && !!navigator.serviceWorker.controller"),
            'same-origin preview is open and controlled by the old Worker')
          await send('Page.bringToFront')
        }
        const previewOrigin = await preview?.('performance.timeOrigin')
        if (missingShell) {
          const oldRelease = JSON.parse(await readFile(join(served, 'release.json'), 'utf8'))
          const removed = mode === 'auto-missing-document' ? '/index.html' : oldRelease.appFiles.find(path => path.endsWith('.js'))
          assert.ok(removed)
          assert.equal(await evaluate(`caches.open(${JSON.stringify('overload-static-shell-v1-' + oldRelease.id)})
            .then(cache => cache.delete(${JSON.stringify(removed)}))`), true)
          await idbRequest('meta', 'put', 'preserve this isolated value', 'fixture:missing-shell')
        }
        latestVersion = nextVersion
        if (mode === 'auto-required' || failure) minimumSupportedVersion = nextVersion
        if (!failure && !releaseSkew) served = nextDirectory
        const before = await evaluate('performance.timeOrigin')
        if (retryPolicy || resumePolicy) {
          policyReadsBeforeFailure = 1
          remainingPolicyFailures = resumePolicy ? 2 : 1
        }
        if (relaunch) {
          await button('버전 확인', versionRow)
          await until(updateOffered, 'the release is offered')
          await button('나중에', 'dialog[open]')
          await until(() => evaluate('navigator.serviceWorker.getRegistration().then(registration => !!registration.waiting)'), 'the new Worker waits')
          assert.equal(await postponedDots(), 'true,true')
          assert.equal(await evaluate('performance.timeOrigin'), before)
          await send('Page.navigate', { url: 'about:blank' })
          await delay(1000)
          await nav()
          await ready()
          const opened = await evaluate('performance.timeOrigin')
          assert.equal(await evaluate("document.querySelector('meta[name=overload-release]').content"), 'v' + nextVersion)
          await openSettings()
          await verifyLatest()
          await delay(1200)
          assert.equal(await evaluate('performance.timeOrigin'), opened, 'the new version does not reload itself')
          assert.equal(await updateOffered(), false)
          assert.equal(await postponedDots(), 'false,false')
          return
        }
        if (missingShell || mode === 'auto-optional' || mode === 'auto-required') await nav()
        else if (!failedAssetUpdate && !releaseSkew) await button('버전 확인', versionRow)
        if (mode === 'auto-optional') {
          await evaluate(`{
            new MutationObserver((_, observer) => {
              const press = [...document.querySelectorAll('dialog[open] button')].find(button => button.textContent.startsWith('업데이트'))
              if (!press) return
              observer.disconnect()
              press.click()
              window.fixtureEarlyPress = true
            }).observe(document.body, { subtree: true, childList: true, attributes: true })
          }`)
          await until(() => evaluate('window.fixtureEarlyPress === true'), 'the window opens by itself after the start')
          const opened = await evaluate('performance.timeOrigin')
          assert.equal(await evaluate("!!document.getElementById('startup-splash')"), false, 'the window waits for the start screen')
          await delay(2500)
          assert.equal(await evaluate('performance.timeOrigin'), opened, 'nothing reloads without a press')
          assert.equal(await evaluate("!!document.querySelector('dialog[open] [aria-busy]')"), false, 'a press meant for the screen underneath is ignored')
          await button('나중에', 'dialog[open]')
          await until(() => evaluate("!document.querySelector('dialog[open]')"), 'the window closes')
          await openSettings()
          assert.equal(await postponedDots(), 'true,true')
          assert.ok(await textIs('v' + currentVersion + ' → v' + nextVersion))
          await evaluate(`(() => {
            const now = Date.now
            Date.now = () => now() + 61_000
            try { window.dispatchEvent(new Event('focus')) }
            finally { Date.now = now }
          })()`)
          await delay(2000)
          assert.equal(await updateOffered(), false, 'the same version is not offered again')
          await refresh()
          await openSettings()
          await delay(1500)
          assert.equal(await updateOffered(), false, 'reopening the page does not offer it again')
          assert.equal(await postponedDots(), 'true,true')
          await button('업데이트', versionRow)
        }
        if (releaseSkew) {
          await until(() => textIs('오류 자세히'), 'policy and release disagreement is visible while the app stays usable')
          assert.equal(await updateOffered(), false)
          assert.equal(await evaluate('performance.timeOrigin'), before)
          assert.ok(await runningVersion(currentVersion))
          served = nextDirectory
        }
        const pressed = !missingShell && !activeWorkout && !protectedWorkout && mode !== 'auto-required' && !failure
        if (pressed) await pressUpdate()
        if (failedAssetUpdate) {
          await until(() => textIs('새 버전을 내려받지 못했어요'), 'failed worker download after a version found in the foreground')
          assert.ok(failedAssetReads > 0)
          assert.equal(await evaluate('performance.timeOrigin'), before)
          assert.equal(await evaluate('navigator.onLine'), true)
          assetUnavailable = false
          await pressUpdate('다시 시도')
        }
        if (resumePolicy) {
          await until(() => textIs('버전 정보를 확인하지 못했어요'), 'failed apply remains visible after the metadata retry')
          assert.equal(failedPolicyReads, 2)
          assert.equal(await evaluate('navigator.onLine'), true)
          assert.equal(await evaluate('performance.timeOrigin'), before)
          await evaluate(`(() => {
            const now = Date.now
            Date.now = () => now() + 61_000
            try { window.dispatchEvent(new Event('focus')) }
            finally { Date.now = now }
          })()`)
          await delay(1500)
          assert.ok(await textIs('버전 정보를 확인하지 못했어요'), 'returning to the app keeps the failure on screen')
          assert.equal(await evaluate('performance.timeOrigin'), before)
          await pressUpdate('다시 시도')
        }
        if (activationOrder) {
          await until(() => activationStarted, 'candidate reached the activation marker write')
          try { assert.equal(await evaluate('performance.timeOrigin'), before) }
          finally { finishActivation() }
        }
        if (failure) {
          await until(() => textIs('아직 새 버전을 준비하고 있어요'), 'mismatched deployment blocks a mandatory update')
          served = nextDirectory
          releaseUnavailable = true
          await button('다시 시도')
          await until(() => textIs('새 버전을 내려받지 못했어요'), 'release endpoint failure remains actionable')
          await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 })
          await button('다시 시도')
          await until(() => textIs('인터넷 연결을 확인해 주세요'), 'offline failure preserves the mandatory screen')
          assert.equal(await evaluate('performance.timeOrigin'), before)
          releaseUnavailable = false
          await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
        }
        if (activeWorkout) {
          await until(() => textIs('업데이트'), 'latest release detected during an active workout')
          await until(() => textIs('운동을 마치고 업데이트해 주세요.'), 'manual update explains its deferral')
          const overviewReads = requests.filter(request => request.path.includes('/statistics/overview')).length
          await button('기록', 'nav')
          await until(() => textIs('진행 중인 운동을 마치면 기록을 확인할 수 있어요.'), 'history is blocked with a toast')
          assert.equal(await evaluate(`document.querySelector('${settingsTab}').getAttribute('aria-current')`), 'page')
          assert.equal(requests.filter(request => request.path.includes('/statistics/overview')).length, overviewReads)
          await delay(1800)
          assert.equal(await evaluate('performance.timeOrigin'), before)
          assert.ok(await runningVersion(currentVersion))
          assert.equal(await updateOffered(), false)
          return
        }
        if (protectedWorkout) {
          await until(() => textIs('업데이트'), 'latest release detected while START is pending')
          await evaluate(`(() => {
            window.fixtureReads = 0
            const open = IDBFactory.prototype.open
            IDBFactory.prototype.open = function(...args) { window.fixtureReads++; return open.apply(this, args) }
          })()`)
          await delay(3000)
          assert.ok(await evaluate('window.fixtureReads') <= 1, 'protected work is not read continuously')
          assert.deepEqual(await idbRequest('startAttempts', 'get', key), pendingStart)
          assert.equal(await evaluate('performance.timeOrigin'), before)
          // Simulate the existing START flow resolving its durable request.
          assert.equal(await updateOffered(), false, 'the pending START holds the window back')
          await idbRequest('startAttempts', 'delete', key)
          await pressUpdate()
        }
        try { await afterNavigation(before) } catch (error) {
          throw new Error('Update state: ' + await evaluate('document.body.innerText'), { cause: error })
        }
        if (retryPolicy) assert.equal(failedPolicyReads, 1)
        if (missingShell) {
          await until(() => evaluate(`location.pathname === '/' &&
            document.querySelector('meta[name=overload-release]')?.content === 'v${nextVersion}'`), 'the recovery page returns to the app')
          assert.equal(recoveryReads, 1)
          assert.equal(await idbRequest('meta', 'get', 'fixture:missing-shell'), 'preserve this isolated value')
        }
        await until(() => evaluate(`document.querySelector('meta[name=overload-release]')?.content === 'v${nextVersion}'`), 'startup activates the verified release')
        const nextRelease = JSON.parse(await readFile(join(nextDirectory, 'release.json'), 'utf8'))
        const actualWorker = await evaluate(`new Promise(resolve => {
          const channel = new MessageChannel()
          channel.port1.onmessage = event => { channel.port1.close(); resolve(event.data) }
          navigator.serviceWorker.controller.postMessage({ type: 'GET_RELEASE' }, [channel.port2])
        })`)
        assert.deepEqual(actualWorker, { id: nextRelease.id, version: nextVersion, activated: true })
        await ready()
        await openSettings()
        assert.ok(await runningVersion(nextVersion))
        assert.equal(await updateOffered(), false)
        assert.equal(await postponedDots(), 'false,false')
        assert.equal(await evaluate('/개 창 중|개에서 업데이트를 확인했어요|나머지 창에서 앱 버전을 확인/.test(document.body.textContent)'), false)
        if (activationOrder) {
          assert.equal(await evaluate("sessionStorage.getItem('fixture:cooperative-request')"), 'COOPERATE_APPLY')
          assert.equal(await evaluate("sessionStorage.getItem('fixture:early-commit')"), null)
        }
        const applied = await evaluate('performance.timeOrigin')
        await verifyLatest()
        assert.equal(await evaluate('performance.timeOrigin'), applied)
        if (preview) assert.equal(await preview('performance.timeOrigin'), previewOrigin)
        return
      }

      if (resumeUpdate) {
        active = session({ editorDeviceId: DEVICE })
        await idbRequest('meta', 'put', DEVICE, 'editorDeviceId')
        const saved = applyLocalChange(applyLocalChange(createLocalWorkout(active, bootstrap.settings), next => {
          editDraft(next, SESSION_EXERCISE, 1, { weight: '67.5', reps: '8' })
          completeSet(next, SESSION_EXERCISE, 1, Date.parse(active.startedAt) + 60_000)
        }), sealSnapshot)
        const local = localKey(saved)
        await idbRequest('localWorkouts', 'put', saved)
        await evaluate("localStorage.setItem('work-a-unrelated', 'keep')")
        served = nextDirectory
        minimumSupportedVersion = latestVersion = nextVersion
        await button('버전 확인', versionRow)
        await until(() => textIs('필수 업데이트'), 'mandatory update offered')
        const base = 'http://127.0.0.1:' + server.address().port
        const { targetId: peerTarget } = await send('Target.createTarget', { url: base + '/other-update-window' })
        const { sessionId: peer } = await send('Target.attachToTarget', { targetId: peerTarget, flatten: true })
        await until(async () => (await send('Runtime.evaluate', { expression: "document.title === 'Second update client'", returnByValue: true }, peer)).result.value,
          'other tab has loaded its document')
        await send('Page.bringToFront')
        let before = await evaluate('performance.timeOrigin')
        await send('Page.navigate', { url: base + appRecoveryPath })
        await afterNavigation(before)
        await until(() => textIs('필수 업데이트'), 'the recovery document still requires a verified Worker')
        await until(() => evaluate(`document.querySelector('meta[name=overload-release]')?.content === 'v${nextVersion}'`), 'latest recovery document')
        before = await evaluate('performance.timeOrigin')
        await until(() => textIs('다른 창을 닫고 다시 시도해 주세요'), 'another tab keeps the original storage')
        // The current app can advance the live timeline while the sealed upload stays fixed.
        const protectedLocal = await idbRequest('localWorkouts', 'get', local)
        assert.deepEqual(protectedLocal.snapshot.performedSets, saved.snapshot.performedSets)
        assert.deepEqual(protectedLocal.drafts, saved.drafts)
        assert.deepEqual(protectedLocal.pendingSnapshot, saved.pendingSnapshot)
        await send('Target.closeTarget', { targetId: peerTarget })
        await until(async () => !(await send('Target.getTargets')).targetInfos.some(target => target.targetId === peerTarget), 'other tab has closed')
        await button('다시 시도')
        await afterNavigation(before)
        await ready()
        assert.equal(await idbRequest('meta', 'get', 'editorDeviceId'), DEVICE)
        assert.equal(await evaluate("localStorage.getItem('work-a-unrelated')"), 'keep')
        await until(() => workoutUpdateRequests.some(request => request.version === nextVersion), 'verified workout resumes in the new document')
        assert.ok(workoutUpdateRequests.every(request => request.body === saved.pendingSnapshot.requestJson))
        const restored = await idbRequest('localWorkouts', 'get', local)
        assert.deepEqual(restored.snapshot.performedSets, saved.snapshot.performedSets)
        assert.deepEqual(restored.drafts, saved.drafts)
        assert.equal(restored.pendingSnapshot.requestJson, saved.pendingSnapshot.requestJson)
        const release = JSON.parse(await readFile(join(nextDirectory, 'release.json'), 'utf8'))
        assert.deepEqual(await evaluate(`new Promise(resolve => {
          const channel = new MessageChannel()
          channel.port1.onmessage = event => resolve(event.data)
          navigator.serviceWorker.controller.postMessage({ type: 'GET_RELEASE' }, [channel.port2])
        })`), { id: release.id, version: nextVersion, activated: true })
        return
      }

      if (idleWindowsUpdate) {
        const origin = `http://127.0.0.1:${server.address().port}/`
        const target = await send('Target.createTarget', { url: 'about:blank' })
        const { sessionId: peer } = await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })
        if (partialWindowsUpdate) {
          await send('Page.enable', {}, peer)
          await send('Page.addScriptToEvaluateOnNewDocument', { source: `
            window.workCR1DropReceipt = true
            const post = ServiceWorker.prototype.postMessage
            ServiceWorker.prototype.postMessage = function (message, ...args) {
              if (message?.type !== 'RELEASE_REOPENED') return post.call(this, message, ...args)
            }
          ` }, peer)
        }
        await send('Page.navigate', { url: origin }, peer)
        const peerEval = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true }, peer)).result.value
        await until(() => peerEval("!!navigator.serviceWorker.controller && !!document.querySelector('nav')"), 'idle peer is ready and controlled')
        if (partialWindowsUpdate) assert.equal(await peerEval('window.workCR1DropReceipt'), true)
        served = nextDirectory
        latestVersion = nextVersion
        minimumSupportedVersion = nextVersion
        const before = await evaluate('performance.timeOrigin')
        const peerBefore = await peerEval('performance.timeOrigin')
        await send('Page.bringToFront')
        await button('버전 확인', versionRow)
        await until(() => textIs('업데이트가 필요해요'), 'required update is visible')
        try { await afterNavigation(before) }
        catch (error) { throw new Error('Two-window update did not navigate: ' + await evaluate("document.querySelector('dialog[open]')?.innerText"), { cause: error }) }
        await until(() => peerEval(`performance.timeOrigin !== ${peerBefore} && document.querySelector('meta[name=overload-release]')?.content === 'v${nextVersion}'`), 'peer updated after the same click')
        if (partialWindowsUpdate) assert.equal(await peerEval('window.workCR1DropReceipt'), true)
        const verified = partialWindowsUpdate ? 1 : 2
        await until(() => windowVerification.some(([completed, total]) => completed === verified && total === 2), 'execution receipts verified in developer logs')
        const countNotice = '/개 창 중|개에서 업데이트를 확인했어요|나머지 창에서 앱 버전을 확인/.test(document.body.textContent)'
        assert.equal(await evaluate(countNotice), false)
        assert.equal(await peerEval(countNotice), false)
        return
      }

      if (workoutUpdate) {
        active = (activeDeloadUpdate ? deloadSession : session)({ editorDeviceId: DEVICE })
        await idbRequest('meta', 'put', DEVICE, 'editorDeviceId')
        const original = applyLocalChange(createLocalWorkout(active, bootstrap.settings), next => {
          editDraft(next, SESSION_EXERCISE, 1, { weight: '00062.500000', reps: '0008' })
          completeSet(next, SESSION_EXERCISE, 1, Date.parse(active.startedAt) + 60_000)
        })
        const saved = applyLocalChange(original, finishUpdate ? next => {
          intendFinish(next, Date.parse(active.startedAt) + 120_000)
          sealFinish(next)
        } : sealSnapshot)
        assert.ok(localWorkout(saved))
        if (!finishUpdate) assert.equal(saved.syncState, 'UNKNOWN')
        if (startUpdate) await idbRequest('startAttempts', 'put', { ...scope, request: start, requestJson: JSON.stringify(start) })
        else await idbRequest('localWorkouts', 'put', saved)
        await refresh()
        await until(async () => !!await idbRequest('sessionCopies', 'get', localKey(saved)), 'verified current ACTIVE copy')
        served = nextDirectory
        latestVersion = nextVersion
        minimumSupportedVersion = nextVersion
        await openSettings()
        if (activeDeloadUpdate) {
          await evaluate(`(() => {
            const post = ServiceWorker.prototype.postMessage;
            const trace = event => sessionStorage.setItem('activation-wire', (sessionStorage.getItem('activation-wire') || '') + event + ' ');
            ServiceWorker.prototype.postMessage = function(message, ...rest) {
              trace('send:' + message.type + ':' + this.state);
              return post.call(this, message, ...rest);
            };
            navigator.serviceWorker.addEventListener('message', event => trace('receive:' + event.data?.type));
          })()`)
          const before = await evaluate('performance.timeOrigin')
          await button('버전 확인', versionRow)
          try {
            await until(() => evaluate(`performance.timeOrigin !== ${before} && document.querySelector('meta[name=overload-release]')?.content === 'v${nextVersion}'`),
              'new release takes over the existing tab', 30_000)
          } catch (error) {
            throw new Error(await evaluate("JSON.stringify({ wire: sessionStorage.getItem('activation-wire'), dialog: document.querySelector('dialog[open]')?.innerText })"), { cause: error })
          }
          const restored = await idbRequest('localWorkouts', 'get', localKey(saved))
          assert.equal(restored.pendingSnapshot.requestJson, saved.pendingSnapshot.requestJson)
          assert.deepEqual(restored.snapshot.performedSets, saved.snapshot.performedSets)
          return
        }
        await button('버전 확인', versionRow)
        await until(() => textIs('업데이트가 필요해요'), 'required workout update')
        if (finishUpdate || startUpdate) {
          if (finishUpdate) await evaluate(`navigator.serviceWorker.addEventListener('message', event => {
            if (event.data?.type !== 'VERIFY_WORKOUT_RESUME') return
            const count = Number(sessionStorage.getItem('phase-g-verifications') ?? 0) + 1
            sessionStorage.setItem('phase-g-verifications', String(count))
            if (count === 1) { event.stopImmediatePropagation(); event.ports[0].postMessage({ ready: false }) }
          }, { capture: true })`)
          const before = await evaluate('performance.timeOrigin')
          await button('업데이트')
          try { await afterNavigation(before) }
          catch (error) { throw new Error('One-click update did not navigate: ' + await evaluate("document.querySelector('dialog[open]')?.innerText"), { cause: error }) }
          await ready()
          assert.equal(await evaluate("document.querySelector('meta[name=overload-release]').content"), 'v' + nextVersion)
          if (startUpdate) {
            assert.equal(await idbRequest('startAttempts', 'get', key), undefined)
            assert.equal(requests.some(request => request.method === 'POST' && request.path === api + 'workout-sessions'), false)
            await until(async () => !!await idbRequest('localWorkouts', 'get', localKey(saved)), 'confirmed START opens its active document')
            assert.equal((await idbRequest('localWorkouts', 'get', localKey(saved))).sessionId, start.id)
          } else {
            assert.equal(await evaluate("sessionStorage.getItem('phase-g-verifications')"), '2')
            await until(() => workoutUpdateRequests.some(request => request.version === nextVersion), 'new app repeats the fixed FINISH')
            assert.ok(workoutUpdateRequests.every(request => request.body === saved.finish.requestJson))
            const stored = await idbRequest('localWorkouts', 'get', localKey(saved))
            assert.equal(stored.finish.requestJson, saved.finish.requestJson)
            assert.equal(stored.finish.ack, undefined)
          }
          return
        }
        const other = await send('Target.createTarget', { url: `http://127.0.0.1:${server.address().port}/other-update-window` })
        const { sessionId: peer } = await send('Target.attachToTarget', { targetId: other.targetId, flatten: true })
        await until(async () => (await send('Runtime.evaluate', { expression: `document.title === 'Second update client'
          && !!navigator.serviceWorker.controller`, returnByValue: true }, peer)).result.value, 'controlled peer')
        await send('Page.bringToFront')
        const before = await evaluate('performance.timeOrigin')
        await button('업데이트')
        try { await until(() => textIs('다른 창을 닫고 다시 시도해 주세요'), 'other window prevents protected handoff') }
        catch (error) { throw new Error('Expected the separate-window block: ' + await evaluate("document.querySelector('dialog[open]')?.innerText"), { cause: error }) }
        assert.equal(await evaluate('performance.timeOrigin'), before)
        const deferred = await idbRequest('localWorkouts', 'get', localKey(saved))
        assert.equal(deferred.pendingSnapshot.requestJson, saved.pendingSnapshot.requestJson)
        assert.deepEqual(deferred.snapshot.performedSets, saved.snapshot.performedSets)
        await send('Target.closeTarget', { targetId: other.targetId })
        await until(async () => !(await send('Target.getTargets')).targetInfos.some(target => target.targetId === other.targetId), 'other tab has closed')
        await button('다시 시도')
        try { await afterNavigation(before) }
        catch (error) { throw new Error('Workout update did not navigate: ' + await evaluate("document.querySelector('dialog[open]')?.innerText"), { cause: error }) }
        await ready()
        assert.equal(await evaluate("document.querySelector('meta[name=overload-release]').content"), 'v' + nextVersion)
        const stored = await idbRequest('localWorkouts', 'get', localKey(saved))
        assert.equal(stored.pendingSnapshot.requestJson, saved.pendingSnapshot.requestJson)
        assert.deepEqual(stored.snapshot.performedSets, saved.snapshot.performedSets)
        assert.deepEqual(stored.drafts, saved.drafts)
        assert.equal(stored.localRevision, saved.localRevision)
        assert.equal(stored.syncState, 'UNKNOWN')
        await until(() => workoutUpdateRequests.some(request => request.version === nextVersion), 'the restored editor safely rechecks the sealed request')
        assert.ok(workoutUpdateRequests.every(request => request.body === saved.pendingSnapshot.requestJson))
        await until(() => evaluate(`JSON.parse(localStorage.getItem('overload.offline.access.v1'))?.allowed === true`), 'verified editor can resume offline')
        await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
        await refresh()
        await until(() => evaluate(`!!document.querySelector('[aria-label="오프라인 운동 이어가기"] [data-workout-frame]')`), 'cold offline launch restores the admitted workout')
        assert.equal(await evaluate('!!document.querySelector(".auth-recovery, [aria-label=로그인]")'), false)
        assert.equal((await idbRequest('localWorkouts', 'get', localKey(saved))).pendingSnapshot.requestJson, saved.pendingSnapshot.requestJson)
        return
      }

      if (discardUpdate) {
        active = session({ editorDeviceId: DEVICE })
        await idbRequest('meta', 'put', DEVICE, 'editorDeviceId')
        const original = applyLocalChange(createLocalWorkout(active, bootstrap.settings), next => {
          editDraft(next, SESSION_EXERCISE, 1, { weight: '67.5', reps: '8' })
          completeSet(next, SESSION_EXERCISE, 1, Date.parse(active.startedAt) + 60_000)
        })
        const unreadable = { ...original, initialPlan: { malformed: true } }
        const local = localKey(original)
        await idbRequest('localWorkouts', 'put', unreadable)
        const other = { ...unreadable, userId: OTHER }
        await idbRequest('localWorkouts', 'put', other)
        await refresh()
        await until(async () => !!await idbRequest('sessionCopies', 'get', local), 'ACTIVE copy available')
        served = nextDirectory
        latestVersion = nextVersion
        minimumSupportedVersion = nextVersion
        await refresh()
        await until(() => textIs('업데이트가 필요해요'), 'required update visible')
        const confirmation = '이 기기의 작업을 지우고 업데이트할까요?'
        const before = await evaluate('performance.timeOrigin')
        await until(() => textIs('다시 시도'), 'automatic update defers when another account has protected work')
        assert.equal(await textIs(confirmation), false)
        assert.deepEqual(await idbRequest('localWorkouts', 'get', localKey(other)), other)
        await idbRequest('localWorkouts', 'delete', localKey(other))
        await button('다시 시도')
        await until(() => textIs(confirmation), 'single scoped discard confirmation')
        assert.ok(await textIs('서버에 저장된 운동 기록은 유지돼요.'))
        await button('취소')
        await until(async () => !await textIs(confirmation), 'cancel closes confirmation')
        assert.deepEqual(await idbRequest('localWorkouts', 'get', local), unreadable)
        assert.equal(await evaluate('performance.timeOrigin'), before)
        await button('다시 시도')
        await until(() => textIs(confirmation), 'explicit confirmation is required again')
        await evaluate(`{
          window.phaseGTransaction = IDBDatabase.prototype.transaction
          IDBDatabase.prototype.transaction = function(stores, mode, ...args) {
            if (mode === 'readwrite' && Array.isArray(stores) && stores.join(',') === 'startAttempts,localWorkouts,sessionCopies,meta')
              throw new DOMException('Fixture storage unavailable', 'SecurityError')
            return window.phaseGTransaction.call(this, stores, mode, ...args)
          }
        }`)
        await button('지우고 업데이트')
        await until(() => evaluate(`[...document.querySelectorAll('dialog[open] button')].some(button => button.textContent.startsWith('다시 시도')
          && !button.disabled && button.getAttribute('aria-disabled') !== 'true')`), 'failed discard cannot complete activation')
        assert.equal(await evaluate('performance.timeOrigin'), before)
        assert.deepEqual(await idbRequest('localWorkouts', 'get', local), unreadable)
        await evaluate('IDBDatabase.prototype.transaction = window.phaseGTransaction')
        await button('다시 시도')
        await until(() => textIs(confirmation), 'storage recovery allows a new confirmation')
        const beforeDeletes = requests.filter(row => row.method === 'DELETE' && row.path.includes('workout-sessions')).length
        await send('Page.addScriptToEvaluateOnNewDocument', { source: `sessionStorage.setItem('phase-g-document-count', String(1 + Number(sessionStorage.getItem('phase-g-document-count') ?? 0)))` })
        await button('지우고 업데이트')
        try { await afterNavigation(before) }
        catch (error) { throw new Error('Discard update did not navigate: ' + await evaluate("[...document.querySelectorAll('dialog[open]')].map(x=>x.innerText).join('\n')"), { cause: error }) }
        await ready()
        assert.equal(await evaluate("document.querySelector('meta[name=overload-release]').content"), 'v' + nextVersion)
        assert.equal(await evaluate("sessionStorage.getItem('phase-g-document-count')"), '1')
        assert.equal(requests.filter(row => row.method === 'DELETE' && row.path.includes('workout-sessions')).length, beforeDeletes)
        assert.ok(workoutUpdateRequests.every(request => JSON.parse(request.body).snapshot.performedSets.length === 0))
        const copy = await idbRequest('sessionCopies', 'get', local)
        assert.equal(copy.discardedEdit, original.editVersion)
        assert.deepEqual(copy.server, active)
        await until(async () => (await idbRequest('localWorkouts', 'get', local))?.schemaVersion === 2, 'new editor opens from the server baseline')
        const baseline = await idbRequest('localWorkouts', 'get', local)
        assert.equal(baseline.snapshot.performedSets.length, 0)
        assert.deepEqual(baseline.drafts, {})
        assert.ok(BigInt(baseline.editVersion) > BigInt(original.editVersion))
        return
      }

      if (optionalUpdate) {
        const confirmed = updateArchive()
        const unreadable = { ...updateArchive({ userId: OTHER, dataGeneration: '0' }), initialPlan: { malformed: true } }
        const archiveKey = localKey(unreadable)
        const uncertain = { ...unreadable, finish: { ...unreadable.finish, ack: { ...unreadable.finish.ack, writerEpoch: '9' } } }
        assert.ok(confirmedWorkoutForUpdate(unreadable))
        await idbRequest('localWorkouts', 'put', confirmed)
        await idbRequest('localWorkouts', 'put', recoveryUpdate ? unreadable : uncertain)
        served = nextDirectory
        latestVersion = nextVersion
        releaseUnavailable = recoveryUpdate
        const before = await evaluate('performance.timeOrigin')
        await button('버전 확인', versionRow)
        if (recoveryUpdate) {
          await until(() => textIs('오류 자세히'), 'supported app exposes the failed read in settings')
          assert.equal(await evaluate('performance.timeOrigin'), before)
          releaseUnavailable = false
          await send('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + appRecoveryPath })
          await until(() => evaluate("location.pathname === '/' && document.querySelector('meta[name=overload-release]')?.content === 'v" + nextVersion + "'"),
            'same-origin recovery automatically claims the verified worker')
        } else {
          await until(() => textIs('업데이트'), 'new release detected while an unproved archived workout is preserved')
          await delay(1200)
          assert.equal(await evaluate('performance.timeOrigin'), before)
          assert.deepEqual(await idbRequest('localWorkouts', 'get', archiveKey), uncertain)
          assert.equal(await updateOffered(), false)
          await idbRequest('localWorkouts', 'put', unreadable)
          await pressUpdate()
        }
        await afterNavigation(before)
        await ready()
        await openSettings()
        assert.ok(await runningVersion(nextVersion))
        await verifyLatest()
        assert.deepEqual(await idbRequest('localWorkouts', 'get', localKey(confirmed)), confirmed)
        assert.deepEqual(await idbRequest('localWorkouts', 'get', archiveKey), unreadable)
        return
      }
    }
    if (mode === 'deload-policy') {
      await nav()
      await ready()
      await openSettings()
      const click = label => until(() => evaluate(`(() => {
        const label = ${JSON.stringify(label)}
        const node = [...document.querySelectorAll('button')].find(button => {
          const labelled = button.getAttribute('aria-labelledby')?.split(' ').map(id => document.getElementById(id)?.textContent).join(' ')
          return button.checkVisibility() && !button.disabled && (button.ariaLabel || labelled || button.textContent.trim()) === label
        })
        if (!node) return false
        node.focus()
        node.click()
        return true
      })()`), label)
      const navQuery = "document.querySelector('nav[aria-label=\"기본 탐색\"]')"
      assert.equal(await evaluate(`${navQuery}.querySelector('[aria-current=page]').dataset.tab`), 'settings')
      await click('디로딩 설정')
      assert.equal(await evaluate(`!${navQuery}`), true)
      assert.equal(await evaluate("parseFloat(getComputedStyle(document.querySelector('main')).paddingBottom)"), 28)
      const comparisonEntry = "[...document.querySelectorAll('button')].some(button => button.innerText === '슬라이더 동작 비교')"
      assert.equal(await evaluate(comparisonEntry), false)
      await click('권장 유효 주수')
      await until(() => evaluate(`(() => {
        const input = document.querySelector('[data-open=true] input[type=range][aria-label="권장 유효 주수"]')
        if (!input) return false
        input.focus()
        return true
      })()`), 'target weeks slider')
      assert.equal(await evaluate(`!${navQuery} && !!document.querySelector('footer[aria-label="디로딩 설정 저장"]')`), true)
      await send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } })
      await until(() => evaluate(`(() => {
        const page = document.querySelector('section[aria-label="디로딩 설정"]')
        const footer = page.querySelector('footer')
        const note = [...page.querySelectorAll('p')].find(node => node.textContent.startsWith('저장한 적용률'))
        window.scrollTo(0, document.scrollingElement.scrollHeight)
        return parseFloat(getComputedStyle(footer).paddingBottom) === 43
          && note.getBoundingClientRect().bottom < footer.getBoundingClientRect().top
      })()`), 'settings footer and bottom note stay clear of safe area')
      assert.equal(await evaluate(`!${navQuery}`), true)
      await send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 0 } })
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'End', code: 'End', windowsVirtualKeyCode: 35 })
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'End', code: 'End', windowsVirtualKeyCode: 35 })
      await click('변경 사항 저장')
      await until(() => evaluate("document.body.innerText.includes('디로딩 설정을 저장했어요.')"), 'saved settings acknowledged')
      assert.equal(await evaluate(`!${navQuery}`), true)
      assert.deepEqual(deloadPolicies, [{ dataGeneration: scope.dataGeneration, expectedVersion: '0',
        targetWeeks: 12, weightPercent: 85, cardioTimePercent: 50, cardioSpeedPercent: 85 }])
      assert.deepEqual(deloadSettings, [])
      await click('설정으로')
      await until(() => evaluate("!document.querySelector('section[aria-label=\"디로딩 설정\"]')"), 'settings root restored')
      await until(() => evaluate("document.activeElement.textContent.includes('디로딩 설정')"), 'settings row focus restored')
      assert.equal(await evaluate(`${navQuery}.querySelector('[aria-current=page]').dataset.tab`), 'settings')
      await click('디로딩 설정')
      await until(() => evaluate("document.querySelector('section[aria-label=\"디로딩 설정\"]')?.innerText.includes('12주')"), 'saved target on reentry')
      const analysisMessage = () => evaluate(`document.querySelector('button[role="switch"][aria-label="디로딩 분석"]').parentElement.parentElement.querySelector('[data-open=true] p').textContent`)
      assert.equal(await analysisMessage(), '운동 기록을 분석하여 디로딩을 추천해요.')
      await evaluate(`(() => { const toggle = document.querySelector('button[role="switch"][aria-label="디로딩 분석"]'); toggle.click(); toggle.click() })()`)
      await until(async () => await analysisMessage() === '분석을 다시 켜면 0주부터 시작해요.', 'disabled analysis message')
      assert.equal(deloadSettings.length, 1)
      assert.equal(deloadSettings[0].enabled, false)
      await click('디로딩 분석')
      await until(async () => await analysisMessage() === '운동 기록을 분석하여 디로딩을 추천해요.', 'enabled analysis message')
      assert.equal(deloadSettings.length, 2)
      assert.equal(deloadSettings[1].enabled, true)
      await evaluate('history.back()')
      await until(() => evaluate(`${navQuery}?.querySelector('[aria-current=page]')?.dataset.tab === 'settings'`), 'browser back restores navigation')
      return
    }
    if (previewMode) {
      const detail = 'section[aria-label="디로딩 상세"]'
      const rows = `${detail} [data-order-row]`
      const dates = `${detail} [data-week-day]`
      const button = label => `[...document.querySelectorAll('${detail} button')].find(node => node.textContent.trim() === ${JSON.stringify(label)} || node.ariaLabel === ${JSON.stringify(label)})`
      const click = label => until(() => evaluate(`(() => { const node = ${button(label)}; if (!node || node.disabled) return false; node.click(); return true })()`), label)
      const clickVisible = label => until(() => evaluate(`(() => {
        const label = ${JSON.stringify(label)};
        const node = [...document.querySelectorAll('button')].find(button => button.checkVisibility() && !button.disabled
          && (button.ariaLabel === label || button.textContent.trim() === label));
        if (!node) return false;
        node.click(); return true;
      })()`), label)
      const select = method => until(() => evaluate(`(() => {
        const input = [...document.querySelectorAll('${detail} input[type=radio]')].find(node => node.parentElement.textContent.trim() === ${JSON.stringify(method)});
        if (!input || input.disabled) return false;
        input.click();
        return true;
      })()`), method)
      const showPlan = async () => {
        await click('이 일정으로 미리보기')
        await until(() => evaluate(`document.querySelector('${detail} h1')?.textContent === '디로딩 일정 미리보기'`), 'preview ready')
        assert.equal(await evaluate('scrollY'), 0)
        assert.equal(await evaluate(`!!document.querySelector('nav[aria-label="기본 탐색"]')`), false)
      }
      const openChoices = async () => {
        await until(() => evaluate(`(() => { const node = document.querySelector('button[aria-label^="디로딩 상세"]:not(:disabled)'); if (!node?.checkVisibility()) return false; node.click(); return true })()`), 'home deload entry')
        await click('디로딩 시작 계획')
      }
      const headers = () => evaluate(`[...document.querySelectorAll('${rows}')].map(row => [...row.querySelector('h3').children].map(node => node.textContent))`)
      const weightNames = () => evaluate(`[...document.querySelectorAll('${rows} h4')].map(node => node.innerText)`)
      const capturePreview = async (name, width) => {
        if (!evidence) return
        const { cssContentSize } = await send('Page.getLayoutMetrics')
        const image = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
          clip: { x: 0, y: 0, width, height: cssContentSize.height, scale: 1 } })
        await writeFile(join(evidence, `${name}.png`), Buffer.from(image.data, 'base64'))
      }
      await nav()
      await ready()
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      await clickVisible('루틴')
      await clickVisible('세로 일정 보기')
      assert.equal(await evaluate(`document.querySelectorAll('[aria-label="세로 주간 일정"] [data-rest-icon]').length`), 3)
      await clickVisible('가로 일정 보기')
      assert.equal(await evaluate(`document.querySelectorAll('[aria-label="가로 주간 일정"] [data-rest-icon]').length`), 0)
      await clickVisible('홈')
      await openChoices()
      await showPlan()
      assert.deepEqual((await headers()).map(([, tag]) => tag), ['LOWER', 'UPPER', 'LOWER', 'UPPER'])
      const beforeKeep = previews.length
      await evaluate(`(${button('1일차 루틴 순서 이동')}).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))`)
      await until(async () => (await headers())[0][0] === '12.11 금요일', 'KEEP cards move without changing their dates')
      assert.equal(previews.length, beforeKeep)
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('${dates}')].filter(day => day.querySelector('[aria-label="운동"]')).map(day => day.dataset.weekDay)`),
        [0, 2, 3, 5].map(index => deloadDates[index]))

      const selectedDateChecks = () => evaluate(`(() => {
        const buttons = [...document.querySelectorAll('${detail} [data-check-selection] button[aria-pressed="true"]')];
        return buttons.length && buttons.every(button => {
          const mark = button.querySelector('strong');
          return mark.querySelector('svg[data-glyph=check] path') && getComputedStyle(mark).borderTopWidth === '0px' &&
            getComputedStyle(button).borderTopWidth === '0px' && getComputedStyle(button, '::after').display === 'none';
        }) ? buttons.length : 0;
      })()`)
      await evaluate('history.back()')
      const headingIs = title => evaluate(`document.querySelector('${detail} h1')?.textContent === ${JSON.stringify(title)}`)
      await until(() => headingIs('디로딩 방식 선택'), 'browser back returns from preview to method choice')
      const selectedMethod = () => evaluate(`document.querySelector('${detail} input[type=radio]:checked')?.parentElement.textContent.trim()`)
      assert.equal(await selectedMethod(), '기존 운동일 유지')
      await evaluate('history.forward()')
      await until(() => headingIs('디로딩 일정 미리보기'), 'browser forward restores the confirmed preview')
      assert.equal(previews.length, beforeKeep)
      await click('방식·요일 선택으로')
      await until(() => headingIs('디로딩 방식 선택'), 'header back uses the same method choice')
      await select('주 3일 운동')
      await until(async () => await selectedDateChecks() === 3, 'three-day date picker shows three plain checks')
      await showPlan()
      assert.deepEqual((await headers()).map(([, tag]) => tag), ['PULL', 'PUSH', 'LEGS'])
      await click('뒤로 가기')
      await click('균등 분배')
      await showPlan()
      assert.deepEqual((await headers()).map(row => row.slice(1)), [['1일차 루틴'], ['2일차 루틴'], ['3일차 루틴']])

      await click('뒤로 가기')
      await select('주 2일 운동')
      await until(async () => await selectedDateChecks() === 2, 'two-day date picker shows two plain checks')
      const releasePreview = hold('POST ' + deloadPath + '/preview')
      try {
        const requestStart = requests.length
        const readsBefore = requests.filter(row => row.path === deloadPath + '/preview').length
        await click('이 일정으로 미리보기')
        await until(() => requests.filter(row => row.path === deloadPath + '/preview').length > readsBefore, 'preview request in flight')
        assert.deepEqual(requests.slice(requestStart).filter(row => [sessionPath, api + 'auth/csrf', deloadPath + '/preview'].includes(row.path))
          .map(row => [row.method, row.path]), [['POST', deloadPath + '/preview']])
        await evaluate('history.back()')
        await until(() => headingIs('디로딩 상세'), 'browser back while loading returns from choice to detail')
      } finally { releasePreview() }
      await evaluate('history.forward()')
      await until(() => headingIs('디로딩 방식 선택'), 'late response does not open a preview after navigating away')
      assert.equal(await selectedMethod(), '주 2일 운동')
      await showPlan()
      assert.deepEqual(await headers(), [['12.09 수요일', 'FRONT', '1일차 루틴'], ['12.12 토요일', 'BACK', '2일차 루틴']])
      await click('뒤로 가기')
      await click('상체·하체')
      await showPlan()
      assert.deepEqual(await headers(), [['12.09 수요일', 'UPPER', '1일차 루틴'], ['12.12 토요일', 'LOWER', '2일차 루틴']])
      assert.equal(previews.at(-1).choice.split, 'UPPER_LOWER')
      await click('뒤로 가기')
      await click('전면·후면')
      await showPlan()
      const selectedPreviewDay = () => evaluate(`document.querySelector('${dates}[aria-pressed=true]')?.dataset.weekDay ?? null`)
      const openPreviewDay = () => evaluate(`document.querySelector('${rows}[data-expanded] time')?.dateTime ?? null`)
      assert.equal(await selectedPreviewDay(), deloadDates[0])
      assert.equal(await openPreviewDay(), deloadDates[0])
      const previewReads = previews.length
      assert.equal(await evaluate(`document.querySelector('${dates}[data-week-day="${deloadDates[1]}"]').tagName`), 'DIV')
      await evaluate(`document.querySelector('${dates}[data-week-day="${deloadDates[3]}"]').click()`)
      assert.equal(await openPreviewDay(), deloadDates[3])
      await evaluate(`document.querySelector('${dates}[data-week-day="${deloadDates[3]}"]').click()`)
      assert.equal(await selectedPreviewDay(), null)
      assert.equal(await openPreviewDay(), null)
      assert.equal(previews.length, previewReads)
      await click('1일차 루틴 펼치기')
      assert.equal(await selectedPreviewDay(), deloadDates[0])
      assert.equal(await evaluate(`(() => {
        const tags = [...document.querySelectorAll('${rows} [data-uniform-width]')];
        return tags.length === 2 && tags[0].offsetWidth === tags[1].offsetWidth
          && tags.every(tag => Math.abs((tag.offsetWidth - tag.firstElementChild.offsetWidth) / 2 - tag.firstElementChild.getBoundingClientRect().left + tag.getBoundingClientRect().left) < 1);
      })()`), true)
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('${dates}')].map(day => [day.dataset.weekDay, day.querySelector('strong').textContent, day.querySelector('[data-week-info] svg')?.dataset.glyph ?? day.querySelector('[data-week-info]').textContent])`),
        deloadDates.map((date, index) => [date, ['수', '목', '금', '토', '일', '월', '화'][index], [0, 3].includes(index) ? 'check' : '휴식']))
      const visiblePreview = await evaluate(`document.querySelector('${detail}').innerText`)
      assert.match(visiblePreview, /1\. 검수 일정.*12\.09 수 ~ 12\.15 화/s)
      assert.doesNotMatch(visiblePreview, /날짜별 운동 루틴|카드 표시 순서|핸들을 끌거나|시작 전 확인/)
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width <= 430 })
        assert.equal(await evaluate(`(() => {
          const original = document.querySelector('[title="80kg · 3세트 · 6~10회"]');
          const target = document.querySelector('[title="65kg · 2세트 · 5~8회"]');
          const bounds = node => node.getBoundingClientRect();
          const pair = original.parentElement.parentElement, arrow = bounds(pair.querySelector('svg'));
          const recommendation = [...document.querySelectorAll('b')].find(node => node.textContent === '디로딩 추천');
          const back = (${button('뒤로 가기')}), start = (${button('디로딩 시작')});
          const center = box => (box.left + box.right) / 2;
          return document.documentElement.scrollWidth <= document.documentElement.clientWidth &&
            [original, target].every(el => el.scrollWidth <= el.clientWidth && getComputedStyle(el).whiteSpace === 'nowrap') &&
            Math.abs(center(arrow) - center(bounds(pair)) + 3) < 1 &&
            Math.abs(bounds(recommendation).left - bounds(target).left) < 1 &&
            bounds(back).width === bounds(start).width && bounds(back).height === bounds(start).height;
        })()`), true, `comparison and actions fit at ${width}px`)
        assert.deepEqual(await evaluate(`(() => {
          const page = document.querySelector('${detail}');
          const rect = node => node.getBoundingClientRect();
          const centerY = node => { const box = rect(node); return box.top + box.height / 2; };
          const sameLine = (a, b) => Math.abs(centerY(a) - centerY(b)) < 2;
          const summary = page.querySelector('[aria-label="선택한 디로딩 방식"]');
          const [title, tag] = summary.firstElementChild.children;
          const period = page.querySelector('[aria-label="디로딩 예정 기간"]');
          const [heading, range, recommendation] = period.firstElementChild.children;
          const dateGrid = period.querySelector('[data-week-grid]');
          const checks = [...period.querySelectorAll('[data-week-info][aria-label="운동"]')];
          const routines = [...page.querySelectorAll('[data-order-row]')];
          const [handle, collapse] = routines[0].querySelectorAll('button');
          const centerX = node => { const box = rect(node); return box.left + box.width / 2; };
          const [shield, edit] = [...page.querySelectorAll('h3')].filter(node => ['원본 루틴 보존', '시작 후 변경 가능'].includes(node.textContent))
            .map(node => getComputedStyle(node.parentElement.previousElementSibling).color);
          const theme = getComputedStyle(page);
          const color = token => { const swatch = document.createElement('span'); swatch.style.color = token; page.append(swatch);
            const value = getComputedStyle(swatch).color; swatch.remove(); return value; };
          const exerciseHeadings = [...routines[0].querySelectorAll('h4')];
          const exerciseRows = exerciseHeadings.map(item => item.parentElement.parentElement);
          return {
            summary: sameLine(title, tag) && tag.dataset.kind === 'activity' && rect(tag).right > rect(summary).right - 20 &&
              getComputedStyle(summary).borderTopWidth === '1px' && getComputedStyle(summary.children[1]).borderTopWidth === '1px',
            period: sameLine(heading, range) && sameLine(range, recommendation) && recommendation.dataset.kind === 'success' &&
              getComputedStyle(recommendation).color === color(theme.getPropertyValue('--status-done')) &&
              getComputedStyle(range).color === getComputedStyle(summary.lastElementChild).color &&
              getComputedStyle(range).fontSize === getComputedStyle(summary.lastElementChild).fontSize &&
              period.classList.contains('app-card') && getComputedStyle(period).borderTopWidth === '1px' &&
              getComputedStyle(period).backgroundColor === color(theme.getPropertyValue('--surface-card')) &&
              [...dateGrid.children].every(day => getComputedStyle(day).backgroundColor === 'rgba(0, 0, 0, 0)' &&
                getComputedStyle(day).borderTopColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(day, '::after').borderTopColor ===
                  (day.getAttribute('aria-pressed') === 'true' ? color(theme.getPropertyValue('--accent')) : 'rgba(0, 0, 0, 0)')) &&
              getComputedStyle(dateGrid).backgroundColor === 'rgba(0, 0, 0, 0)' && getComputedStyle(dateGrid).borderTopWidth === '0px' &&
              rect(recommendation).right <= rect(period).right && dateGrid.children.length === 7,
            checks: checks.length === 2 && checks.every(check => check.querySelector('svg[data-glyph=check] path') && check.children.length === 1 &&
              getComputedStyle(check).borderTopWidth === '0px' && getComputedStyle(check).color === color(theme.getPropertyValue('--status-done'))),
            routine: routines.every(row => getComputedStyle(row).borderTopWidth === '1px' &&
              getComputedStyle(row).backgroundColor === color(theme.getPropertyValue('--surface-card'))) &&
              getComputedStyle(routines[0]).borderTopColor === color(theme.getPropertyValue('--accent')) &&
              getComputedStyle(routines[0].querySelector('time')).color === color(theme.getPropertyValue('--normal-accent')) &&
              getComputedStyle(routines[1].querySelector('time')).color === color(theme.getPropertyValue('--text-muted')) &&
              getComputedStyle(routines[1]).borderTopColor === color(theme.getPropertyValue('--border-subtle')) && rect(routines[1]).height <= 54,
            controls: [handle, collapse].every(control => rect(control).width >= 44 && rect(control).height >= 44) &&
              centerX(collapse.querySelector('svg')) - centerX(handle.querySelector('span')) < 40,
            icons: shield === color(theme.getPropertyValue('--status-done')) && edit === color(theme.getPropertyValue('--status-warning')),
            sameList: exerciseRows.length === 5 && exerciseRows.every(row => row.parentElement === exerciseRows[0].parentElement &&
              !row.classList.contains('app-card') && getComputedStyle(row).borderTopColor === color(theme.getPropertyValue('--border-subtle')) &&
              getComputedStyle(row.querySelector('svg')).color === color(theme.getPropertyValue('--normal-accent'))),
            goals: exerciseRows.filter(row => row.querySelector('dl')).map(row => [...row.querySelectorAll('dl')].map(side => {
              const groups = [...side.children];
              if (groups.some(group => rect(group).right > rect(side).right + 1) ||
                (groups.length === 2 && (rect(groups[0]).right > rect(groups[1]).left || rect(groups[0]).top !== rect(groups[1]).top))) return null;
              return groups.map(group => [group.querySelector('dt').textContent, group.querySelector('dd').textContent]);
            })),
          };
        })()`), { summary: true, period: true, checks: true, routine: true, controls: true, icons: true, sameList: true,
          goals: [[[['목표 시간', '10:00'], ['목표 거리', '1.5 km']], [['목표 시간', '5:00'], ['목표 거리', '0.7 km']]],
            [[['목표 시간', '10:00']], [['목표 시간', '5:00']]],
            [[['목표 시간', '10:00'], ['목표 거리', '1.5 km']], [['목표 시간', '10:00'], ['목표 거리', '0.8 km']]]] },
        `preview cards and cardio metrics at ${width}px`)
        if (width !== 320) await capturePreview(`deload-workout-${width}`, width)
      }
      const originalOrder = await weightNames()
      const clickDate = index => evaluate(`(() => {
        const date = document.querySelectorAll('${rows} h3 time')[${index}];
        date.scrollIntoView({ block: 'center' });
        const { x, y, width, height } = date.getBoundingClientRect();
        const target = document.elementFromPoint(x + width / 2, y + height / 2);
        target?.closest('button[aria-expanded]')?.click();
        return target?.closest('button[aria-expanded]') !== null;
      })()`)
      assert.equal(await clickDate(0), true, 'routine date activates the accordion')
      assert.deepEqual(await weightNames(), [])
      assert.equal(await selectedPreviewDay(), null)
      assert.equal(await clickDate(1), true)
      await until(() => evaluate(`(${button('2일차 루틴 접기')})?.getAttribute('aria-expanded') === 'true'`), 'second routine opens from the date')
      assert.equal(await evaluate(`(() => {
        const [first, second] = [...document.querySelectorAll('${rows} h3 time')];
        const arrow = second.closest('[data-order-row]').querySelector('h4').parentElement.nextElementSibling.querySelector('svg');
        return getComputedStyle(second).color === getComputedStyle(arrow).color && getComputedStyle(first).color !== getComputedStyle(second).color;
      })()`), true, 'only the expanded date takes the blue theme color')
      await click('2일차 루틴 접기')
      await click('1일차 루틴 펼치기')
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      const points = await evaluate(`(() => {
        const grip = (${button('1일차 루틴 순서 이동')});
        grip.scrollIntoView({ block: 'center' });
        const box = grip.getBoundingClientRect();
        const [from, to] = document.querySelectorAll('${rows}');
        const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        return { start, end: { x: start.x, y: start.y + to.getBoundingClientRect().top - from.getBoundingClientRect().top + 4 } };
      })()`)
      const releaseReorder = hold('POST ' + deloadPath + '/preview')
      try {
        await send('Emulation.setTouchEmulationEnabled', { enabled: true })
        await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points.start] })
        await until(() => evaluate(`!!document.querySelector('${rows}[data-dragging="true"]')`), 'drag starts via touch')
        await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [points.end] })
        await until(() => evaluate(`[...document.querySelectorAll('${rows}')].every(row => getComputedStyle(row).transform !== 'none')`), 'shared drag animation moves both rows')
        await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
        await until(() => evaluate(`(${button('디로딩 시작')}).disabled`), 'START locked until reordered preview arrives')
        assert.equal((await headers())[0][1], 'FRONT')
      } finally { releaseReorder() }
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })
      await until(async () => (await headers())[0][1] === 'BACK', 'confirmed server order displayed')
      assert.deepEqual(previews.at(-1).choice.dates, [deloadDates[3], deloadDates[0]])
      assert.equal(await selectedPreviewDay(), deloadDates[3])
      assert.equal(await openPreviewDay(), deloadDates[3])
      await evaluate('history.back()')
      await until(() => headingIs('디로딩 방식 선택'), 'reordering does not add a separate history entry')
      assert.equal(await selectedMethod(), '주 2일 운동')
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('${detail} [data-week-day][aria-pressed="true"]')].map(day => day.dataset.weekDay)`),
        [deloadDates[0], deloadDates[3]])
      await evaluate('history.forward()')
      await until(async () => (await headers())[0]?.[1] === 'BACK', 'browser forward restores the reordered preview')
      if ((await weightNames()).length) await click('1일차 루틴 접기')
      await click('2일차 루틴 펼치기')
      assert.deepEqual(await weightNames(), originalOrder)
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 640, deviceScaleFactor: 1, mobile: true })
      const scrollPlan = () => evaluate('window.scrollTo(0, 220); document.scrollingElement.scrollTop')
      const firstHomeFrame = () => evaluate(`window.firstDeloadHomeFrame = null; requestAnimationFrame(function sample() {
        if (document.querySelector('section[aria-label="디로딩 홈"]')?.checkVisibility()) {
          const y = document.scrollingElement.scrollTop
          window.firstDeloadHomeFrame = [y, document.querySelector('section[aria-label="디로딩 홈"] [aria-label="최근 운동"]').ariaBusy]
        } else requestAnimationFrame(sample)
      })`)
      rejectNextDeloadStart = true
      const failedOffset = await scrollPlan()
      assert.ok(failedOffset > 0)
      await click('디로딩 시작')
      await until(() => evaluate("document.body.innerText.includes('새 미리보기를 확인해 주세요')"), 'definite start failure')
      assert.equal(await evaluate('document.scrollingElement.scrollTop'), failedOffset, 'a definite failure preserves the preview position')
      await click('최신 계획 다시 선택')
      await showPlan()
      if ((await headers())[0][1] !== 'BACK') {
        await evaluate(`(${button('1일차 루틴 순서 이동')}).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))`)
        await until(async () => (await headers())[0]?.[1] === 'BACK', 'reordered refreshed preview')
      }
      const startOffset = await scrollPlan()
      assert.ok(startOffset > 0)
      await firstHomeFrame()
      const releaseStart = hold('POST ' + deloadPath)
      const periodSessions = api + 'workout-sessions/deload/' + periodFixture(previewToday).id
      const releaseSessions = hold('GET ' + periodSessions)
      const beforeStart = requests.length
      try {
        await click('디로딩 시작')
        await until(() => requests.slice(beforeStart).some(row => row.path === deloadPath && row.method === 'POST'), 'start is in flight')
        assert.equal(await evaluate('document.scrollingElement.scrollTop'), startOffset)
        const startEntry = await evaluate('history.state.overloadNavigation.index')
        await evaluate(`window.deloadBackMoves = []; window.addEventListener('popstate', () => window.deloadBackMoves.push(history.state.overloadNavigation.index)); history.back()`)
        await until(() => evaluate(`window.deloadBackMoves.length === 2 && history.state.overloadNavigation.index === ${startEntry}`), 'native back is rolled back during a pending start')
        assert.equal(await headingIs('디로딩 일정 미리보기'), true)
        assert.equal(await evaluate('document.scrollingElement.scrollTop'), startOffset)
      } finally { releaseStart() }
      try {
        await until(() => requests.slice(beforeStart).some(row => row.path === periodSessions), 'new Home recent records are in flight')
        assert.equal(await headingIs('디로딩 일정 미리보기'), true)
        assert.equal(await evaluate('document.scrollingElement.scrollTop'), startOffset)
      } finally { releaseSessions() }
      await until(() => evaluate(`document.querySelector('section[aria-label="디로딩 홈"]')?.checkVisibility()`), 'reordered workout period started').catch(async error => {
        const page = await evaluate(`({ history: history.state?.overloadNavigation, path: location.pathname,
          text: document.body.innerText.slice(0, 1200), backMoves: window.deloadBackMoves,
          firstHomeFrame: window.firstDeloadHomeFrame })`)
        throw new Error('Deload start transition: ' + JSON.stringify({ page, recentRequests: requests.slice(beforeStart), period: deloadPeriod?.status }), { cause: error })
      })
      assert.deepEqual(await until(() => evaluate('window.firstDeloadHomeFrame'), 'first visible deload Home frame'), [0, 'false'])
      assert.deepEqual(deloadStarts.at(-1).dates, [deloadDates[3], deloadDates[0]])
      const homeOffset = await evaluate('window.scrollTo(0, 100); document.scrollingElement.scrollTop')
      assert.ok(homeOffset > 0)
      const beforeHomeRefresh = requests.length
      await evaluate("window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))")
      await until(() => requests.slice(beforeHomeRefresh).some(row => row.path === deloadPath + '/current'), 'existing Home refreshes its period')
      assert.equal(await evaluate('document.scrollingElement.scrollTop'), homeOffset)

      deloadPeriod = null
      const before = (await snapshot()).origin
      await browserReload()
      await afterNavigation(before)
      await ready()
      await openChoices()
      await select('완전 휴식')
      await showPlan()
      assert.equal(await evaluate(`!!document.querySelector('${rows}, ${dates}')`), false)
      assert.equal(await evaluate(`document.querySelector('${detail} [role="img"][aria-label="디로딩"]')?.checkVisibility()`), true)
      const restPreview = await evaluate(`document.querySelector('${detail}').innerText`)
      assert.match(restPreview, /완전 휴식.*12\.09 수 ~ 12\.15 화.*이번 기간은 완전 휴식.*예정된 운동 루틴 없이 7일간 휴식하는 일정이에요\..*원본 루틴 보존.*시작 후 변경 가능.*디로딩 시작 후 루틴을 생성하거나 편집, 이동, 삭제할 수 있어요\./s)
      assert.doesNotMatch(restPreview, /시작 전 확인/)
      assert.equal(await evaluate(`(() => {
        const period = document.querySelector('${detail} [aria-label="디로딩 예정 기간"]');
        const range = period.querySelector('p');
        const summary = document.querySelector('${detail} [aria-label="선택한 디로딩 방식"] p');
        return period.classList.contains('app-card') && period.querySelector('[data-kind="success"]').textContent === '권장 7일' &&
          getComputedStyle(range).color === getComputedStyle(summary).color &&
          getComputedStyle(range).fontSize === getComputedStyle(summary).fontSize;
      })()`), true, 'rest uses the same period card, date typography and recommendation tag')
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width <= 430 })
        assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true)
        if (width !== 320) await capturePreview(`deload-rest-${width}`, width)
      }
      loseDeloadStart = true
      await click('디로딩 시작')
      await until(() => evaluate("document.body.innerText.includes('디로딩 시작을 확인하지 못했어요')"), 'start result uncertain')
      await click('다시 확인')
      await until(() => headingIs('디로딩 상세'), 'confirmed start opens detail')
      assert.deepEqual(deloadStarts.at(-1), deloadStarts.at(-2))
      await firstHomeFrame()
      await click('홈으로')
      await until(() => evaluate(`document.querySelector('section[aria-label="디로딩 홈"]')?.innerText.includes('오늘은 쉬어가는 날')`), 'complete rest period started')
      assert.deepEqual(await until(() => evaluate('window.firstDeloadHomeFrame'), 'recovered Home first frame'), [0, 'false'])
      assert.deepEqual(deloadStarts.at(-1).dates, [])
      assert.deepEqual(deloadPeriod.plans, [])
      deloadPeriod = null
      deloadEligibility = { ...scope, activePeriod: false, eligibility: eligibilityFixture(previewToday) }
      const previousOrigin = (await snapshot()).origin
      await browserReload()
      await afterNavigation(previousOrigin)
      await ready()
      await openChoices()
      await until(() => headingIs('디로딩 방식 선택'), 'free choice is ready')
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('${detail} input[type=radio]')]
        .map(input => input.parentElement.textContent.trim())`), ['기존 운동일 유지', '주 3일 운동', '주 2일 운동', '자율 구성', '완전 휴식'])
      await select('자율 구성')
      assert.match(await evaluate(`document.querySelector('${detail}').innerText`), /정해진 운동 일정 없이 원하는 날 자유롭게 운동을 구성해요\./)
      assert.equal(await evaluate(`!!document.querySelector('${detail} [aria-label="운동 요일 선택"], ${detail} [aria-label="운동 분할 방식"]')`), false)
      await click('자율 구성 접기')
      await click('자율 구성 펼치기')
      await showPlan()
      assert.equal(await evaluate(`!!document.querySelector('${rows}, ${dates}, ${detail} [role="img"][aria-label="디로딩"]')`), false)
      assert.match(await evaluate(`document.querySelector('${detail}').innerText`),
        /정해진 운동 일정 없이 자유롭게 운동을 구성해요\..*권장 7일.*이번 기간은 자율 구성.*미리 배정된 운동 루틴이 없어요\..*디로딩 시작 후 원하는 날에 운동 루틴을 직접 구성할 수 있어요\./s)
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width <= 430 })
        assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true)
        await capturePreview(`deload-free-${width}`, width)
      }
      await click('뒤로 가기')
      assert.equal(await selectedMethod(), '자율 구성')
      await showPlan()
      await click('변경 적용')
      const freeHome = 'section[aria-label="디로딩 홈"]'
      await until(() => evaluate(`document.querySelector('${freeHome}')?.innerText.includes('오늘은 쉬어가는 날')`), 'free period starts with rest')
      assert.deepEqual(deloadStarts.at(-1).dates, [])
      assert.equal(deloadStarts.at(-1).method, 'FREE')
      assert.deepEqual([deloadPeriod.plans, deloadPeriod.routines], [[], []])
      await clickVisible('루틴')
      await clickVisible('+ 새 루틴')
      await until(() => evaluate('!!document.querySelector(\'[aria-label="루틴 생성"]\')'), 'shared temporary routine form')
      await clickVisible('루틴 목록으로')
      const paired = labels => evaluate(`(() => {
        const buttons = [...document.querySelectorAll('button')].filter(button => button.checkVisibility());
        const [left, right] = ${JSON.stringify(labels)}.map(label => buttons.find(button => button.textContent.trim() === label).getBoundingClientRect());
        return left.top === right.top && left.right < right.left && Math.abs(left.width - right.width) < 1
          && document.documentElement.scrollWidth <= document.documentElement.clientWidth;
      })()`)
      for (const width of [320, 393]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: true })
        assert.equal(await paired(['주간 일정 편집', '일반 루틴 불러오기']), true)
      }
      await clickVisible('세로 일정 보기')
      assert.equal(await evaluate(`document.querySelectorAll('[aria-label="세로 주간 일정"] [data-rest-icon]').length`), 7)
      deloadPeriod = { ...deloadPeriod, version: String(Number(deloadPeriod.version) + 1) }
      const importVersion = deloadPeriod.version
      await clickVisible('일반 루틴 불러오기')
      const importButton = 'footer[aria-label="일반 루틴 불러오기 실행"] button'
      const readSelection = () => evaluate(`[...document.querySelectorAll('[data-routine-selected]')].map(card => card.ariaLabel)`)
      const filter = async tag => {
        await until(() => evaluate(`(() => {
          const button = [...document.querySelectorAll('button[data-dropdown-label="저장된 루틴 필터"]')]
            .find(node => node.checkVisibility() && !node.disabled);
          if (!button) return false;
          button.click(); return true;
        })()`), 'routine filter trigger')
        await until(() => evaluate(`(() => {
          const option = [...document.querySelectorAll('[role="option"]')].find(row => row.checkVisibility() && row.textContent.trim() === ${JSON.stringify(tag)});
          if (!option) return false;
          option.click(); return true;
        })()`), 'routine filter ' + tag)
      }
      await until(() => evaluate(`document.querySelector('${importButton}')?.disabled`), 'import starts disabled')
      await filter('PUSH')
      const cardAppearance = () => evaluate(`(() => {
        const card = document.querySelector('article[aria-label=${JSON.stringify(routine.name + ' 루틴 카드')}]');
        const { width, height, top } = card.getBoundingClientRect();
        const css = getComputedStyle(card);
        return { width, height, top, background: css.background, border: css.borderColor };
      })()`)
      const { border, background, ...originalCard } = await cardAppearance()
      const paddingPoint = await evaluate(`(() => {
        const card = document.querySelector('article[aria-label=${JSON.stringify(routine.name + ' 루틴 카드')}]');
        const rect = card.getBoundingClientRect(), x = rect.left + 3, y = rect.top + 4;
        return { x, y, label: document.elementFromPoint(x,y)?.getAttribute('aria-label'), cursor: getComputedStyle(document.elementFromPoint(x,y)).cursor };
      })()`)
      assert.equal(paddingPoint.label, routine.name + ' 선택')
      assert.equal(paddingPoint.cursor, 'pointer')
      for (const type of ['mousePressed', 'mouseReleased']) {
        await send('Input.dispatchMouseEvent', { type, x: paddingPoint.x, y: paddingPoint.y, button: 'left', clickCount: 1 })
      }
      await until(async () => (await readSelection()).length === 1, 'card padding toggles selection')
      await clickVisible('선택 해제')
      await clickVisible('전체 선택')
      assert.deepEqual(await readSelection(), [routine.name + ' 루틴 카드'])
      const { border: selectedBorder, background: selectedBackground, ...selectedCard } = await cardAppearance()
      assert.equal(selectedBorder, 'rgb(108, 147, 198)')
      assert.notEqual(border, selectedBorder)
      assert.notEqual(background, selectedBackground)
      assert.deepEqual(selectedCard, originalCard)
      await filter('PULL')
      await clickVisible(extraRoutine.name + ' 선택')
      await clickVisible('선택 해제')
      await filter('LEGS')
      await clickVisible('전체 선택')
      assert.equal((await readSelection()).length, 8)
      await clickVisible('선택 해제')
      await filter('최신순')
      assert.deepEqual(await readSelection(), [])
      await clickVisible(routine.name + ' 선택')
      await clickVisible(extraRoutine.name + ' 선택')
      await evaluate('window.scrollTo(0, 440)')
      const listScroll = await evaluate('window.scrollY')
      assert.ok(listScroll > 0)
      await clickVisible(routine.name + ' 상세보기')
      await until(() => evaluate(`document.querySelector('section[aria-label="루틴 상세"]')?.checkVisibility()`), 'original routine detail')
      assert.equal(await evaluate(`document.querySelector('section[aria-label="루틴 상세"]').innerText.includes('루틴 삭제')`), false)
      await clickVisible('일반 루틴 불러오기로')
      await until(() => evaluate(`document.querySelector('${importButton}')?.checkVisibility() && Math.abs(window.scrollY - ${listScroll}) < 2`), 'import list scroll restored')
      assert.equal((await readSelection()).length, 2)
      assert.equal(await evaluate(`document.querySelector('[data-theme="normal"] [data-dropdown-label="저장된 루틴 필터"]').dataset.value`), 'newest')
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('${importButton}')).backgroundColor`), 'rgb(120, 184, 154)')
      const importPath = deloadPath + '/' + deloadPeriod.id + '/routines'
      const releaseImport = hold('POST ' + importPath)
      try {
        await evaluate(`(() => { const button = document.querySelector('${importButton}'); button.click(); button.click(); })()`)
        await until(() => evaluate(`document.querySelector('${importButton}')?.disabled`), 'import pending is locked')
        assert.equal((await readSelection()).length, 2)
      } finally { releaseImport() }
      await until(() => evaluate(`document.body.innerText.includes('계획 저장을 확인하지 못했어요')`), 'missing acknowledgement preserves selection')
      assert.equal(importWrites.length, 1)
      assert.equal(importWrites[0].expectedVersion, importVersion)
      assert.deepEqual(new Set(importWrites[0].sourceRoutineIds), new Set([routine.id, extraRoutine.id]))
      await evaluate(`window.importWarning = false;
        new MutationObserver(() => { window.importWarning ||= document.body.innerText.includes('기간이 변경됐어요'); })
          .observe(document.body, { subtree: true, childList: true, characterData: true });`)
      await clickVisible('다시 확인')
      await until(() => evaluate(`document.querySelector('[aria-label="디로딩 루틴"]')?.innerText.includes(${JSON.stringify(routine.name)})`), 'unassigned routine is listed')
      assert.equal(await evaluate('window.importWarning'), false)
      assert.deepEqual(importWrites[1], importWrites[0])
      assert.equal(deloadPeriod.plans.length, 0)
      assert.equal(deloadPeriod.routines.length, 2)
      assert.deepEqual(deloadPeriod.routines.map(row => row.content.tag).sort(), ['PULL', 'PUSH'])
      await clickVisible(routine.name + ' 상세')
      await until(() => evaluate(`document.querySelector('section[aria-label="루틴 상세"]')?.checkVisibility()`), 'temporary routine detail')
      assert.equal(await paired(['루틴 삭제', '보관']), true)
      assert.equal(await evaluate(`!!document.querySelector('[aria-label="루틴 관리 메뉴"]')`), false)
      const retentionStyle = label => evaluate(`(() => {
        const button = [...document.querySelectorAll('section[aria-label="루틴 상세"] button')]
          .find(node => node.textContent.trim() === ${JSON.stringify(label)});
        const css = getComputedStyle(button);
        return [css.borderColor, css.color, css.backgroundColor, getComputedStyle(button.querySelector('svg')).stroke];
      })()`)
      assert.deepEqual(await retentionStyle('보관'), ['rgb(120, 184, 154)', 'rgb(120, 184, 154)', 'rgba(0, 0, 0, 0)', 'rgb(120, 184, 154)'])
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 420, deviceScaleFactor: 1, mobile: true })
      await evaluate(`window.archiveDetail = document.querySelector('section[aria-label="루틴 상세"]'); window.scrollTo(0, document.body.scrollHeight);`)
      const archiveScroll = await evaluate('window.scrollY')
      assert.ok(archiveScroll > 0)
      const archiveReads = requests.length
      await clickVisible('보관')
      await until(() => evaluate(`window.archiveDetail?.innerText.includes('보관 취소')`), 'archived without remount')
      assert.equal(await evaluate('window.scrollY'), archiveScroll)
      assert.equal(await paired(['루틴 삭제', '보관 취소']), true)
      await until(async () => (await retentionStyle('보관 취소'))[0] === 'rgb(240, 241, 244)', 'archive outline reaches its settled color')
      assert.deepEqual(await retentionStyle('보관 취소'), ['rgb(240, 241, 244)', 'rgb(240, 241, 244)', 'rgba(0, 0, 0, 0)', 'rgb(240, 241, 244)'])
      await clickVisible('보관 취소')
      await until(() => evaluate(`window.archiveDetail?.innerText.includes('보관') && !window.archiveDetail.innerText.includes('보관 취소')`), 'unarchived without remount')
      assert.equal(await evaluate('window.scrollY'), archiveScroll)
      assert.equal(requests.slice(archiveReads).some(row => row.method === 'GET' &&
        [deloadPath + '/current', api + 'workout-sessions/deload/' + deloadPeriod.id].includes(row.path)), false)
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      await clickVisible('이전으로')
      const archiveCard = `article[aria-label=${JSON.stringify(routine.name + ' 루틴 카드')}]`
      const newRoutineStyle = () => evaluate(`(() => {
        const button = [...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.trim() === '+ 새 루틴');
        const css = getComputedStyle(button), r = button.getBoundingClientRect();
        return [css.opacity, css.color, css.backgroundColor, css.borderColor, r.x, r.y, r.width, r.height];
      })()`)
      const idleNewRoutine = await newRoutineStyle()
      const releaseRetention = hold('PUT ' + importPath + '/' + deloadPeriod.routines[0].id + '/retention')
      try {
        await clickVisible(routine.name + ' 메뉴')
        await clickVisible('보관')
        await until(() => evaluate(`[...document.querySelectorAll('button[data-button-pending]')].some(b => b.checkVisibility() && b.textContent.trim() === '+ 새 루틴')`), 'surrounding action uses pending')
        assert.deepEqual(await newRoutineStyle(), idleNewRoutine)
      } finally { releaseRetention() }
      await until(() => evaluate(`!!document.querySelector('${archiveCard} [aria-label="보관됨"]')`), 'archive folder in the unassigned card')
      await clickVisible('일반 루틴 불러오기')
      await clickVisible(routine.name + ' 선택')
      await clickVisible('불러오기')
      await until(() => evaluate(`document.querySelector('[aria-label="디로딩 루틴"]')?.checkVisibility()`), 'a fresh request can import the same routine')
      assert.equal(await evaluate('window.importWarning'), false)
      assert.notEqual(importWrites[2].requestId, importWrites[0].requestId)
      assert.equal(deloadPeriod.routines.filter(row => row.content.label === routine.name).length, 2)
      assert.equal(new Set(deloadPeriod.routines.map(row => row.id)).size, 3)
      await clickVisible('일반 루틴 불러오기')
      await clickVisible(routine.name + ' 선택')
      deloadPeriod = { ...deloadPeriod, version: String(Number(deloadPeriod.version) + 1) }
      await clickVisible('불러오기')
      await until(() => evaluate(`document.body.innerText.includes('기간이 변경됐어요')`), 'external period conflict remains visible')
      await until(() => evaluate(`document.querySelector('${importButton}')?.disabled`), 'outdated import is blocked')
      assert.equal(await evaluate(`[...document.querySelectorAll('[role=alert]')].filter(row => row.checkVisibility() && row.textContent.includes('기간이 변경')).length`), 1)
      assert.equal((await readSelection()).length, 1)
      await clickVisible('루틴 목록으로')
      await clickVisible('홈')
      await clickVisible('오늘만 다른 루틴 선택')
      await until(() => evaluate(`(() => {
        const button = [...document.querySelectorAll('[aria-label="선택할 루틴"] button')].find(row => row.querySelector('strong')?.textContent === ${JSON.stringify(routine.name)});
        if (!button || button.disabled) return false;
        button.click(); return true;
      })()`), 'assign imported routine today')
      await until(() => evaluate(`!!document.querySelector('${freeHome} [data-click-action=start]:enabled')`), 'assigned routine can start')
      assert.equal(deloadPeriod.plans[0].plannedDate, previewToday)
      await clickVisible('오늘만 다른 루틴 선택')
      assert.equal(await evaluate(`document.querySelector('[aria-label="선택할 루틴"] button strong').textContent`), '휴식')
      await evaluate("document.querySelector('button[data-rest-option]').click()")
      await until(() => evaluate(`document.querySelector('${freeHome}')?.innerText.includes('오늘은 쉬어가는 날')`), 'rest clears only the date')
      assert.equal(deloadPeriod.plans.length, 0)
      assert.equal(deloadPeriod.routines.length, 3)
      assert.equal(requests.some(row => row.method !== 'GET' && (row.path.startsWith(routinesPath) || row.path.startsWith(api + 'weekly-schedule'))), false)
      return
    }

    const sees = text => until(() => evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`), text)
    const has = text => evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`)
    const find = (label, within) => `[...document.querySelectorAll(${JSON.stringify(within)})].flatMap(root => [...root.querySelectorAll('button')])
      .find(node => node.checkVisibility() && (node.getAttribute('aria-label') === ${JSON.stringify(label)} || node.textContent.trim().startsWith(${JSON.stringify(label)})))`
    const click = (label, within = 'main') => until(() => evaluate(`(() => {
      const node = ${find(label, within)}
      if (!node || node.disabled || node.closest('[inert]')) return false
      node.click(); return true
    })()`), label)
    const disabled = (label, within = 'main') => evaluate(`(${find(label, within)})?.disabled`)
    const dialog = 'dialog[open]'
    const noDialog = () => until(() => evaluate(`!document.querySelector('dialog[open]')`), 'the dialog closes')

    if (editorLost) {
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      const savePath = api + 'workout-sessions/' + session().id + '/snapshot'
      const frame = '[data-workout-frame]', reps = '2세트 이번 반복 횟수', reason = '지금은 보기만 할 수 있어요.'
      const top = `[...document.querySelectorAll('dialog[open]')].at(-1)`
      const inWorkout = () => evaluate(`!!document.querySelector('${frame}')?.checkVisibility()`)
      const dialogs = () => evaluate(`document.querySelectorAll('dialog[open]').length`)
      const shown = label => evaluate(`document.querySelector('${frame} [role="group"][aria-label=${JSON.stringify(label)}] [data-wheel-value]')?.textContent`)
      const press = async (key, windowsVirtualKeyCode) => {
        for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode })
      }
      let epoch = 0
      // The first save of the opened workout waits, so a picker can be open when its answer arrives.
      const openWorkout = async cardio => {
        takenBy = null
        workoutSaves.length = 0
        epoch++
        active = session({ editorDeviceId: DEVICE, version: String(epoch), writerEpoch: String(epoch) })
        const workout = applyLocalChange(createLocalWorkout(active, bootstrap.settings), w => {
          const id = w.currentExerciseId, at = Date.parse(active.startedAt) + 1000
          completeWarmup(w, at)
          startExercise(w, id, at)
          editDraft(w, id, 1, { weight: '20', reps: '8' })
          completeSet(w, id, 1, at + 1000)
          if (!cardio) return
          addCardio(w, { kind: 'TREADMILL', name: '실내 러닝', targetSeconds: 600, targetDistanceKm: null, intensity: null, inclinePercent: null, resistance: null })
          timerAction(w, w.currentExerciseId, 'start', at + 2000)
          reviewCardio(w, w.currentExerciseId, at + 122_000)
        })
        for (const store of ['localWorkouts', 'sessionCopies']) await idbRequest(store, 'clear')
        await idbRequest('meta', 'put', DEVICE, 'editorDeviceId')
        await idbRequest('localWorkouts', 'put', workout)
        const release = hold('PUT ' + savePath), before = (await snapshot()).origin
        await nav()
        await afterNavigation(before)
        await ready()
        // A document that left from a workout opens it again by itself.
        await until(async () => await inWorkout() || await evaluate(`(${find('운동 이어가기', 'main')})?.click()`), 'the workout opens')
        await until(() => requests.some(request => request.path === savePath && request.document === documents), 'its save is on the way')
        return release
      }
      const openReps = async () => {
        await click(reps, frame)
        await until(dialogs, 'the picker opens')
      }
      await nav()
      await ready()

      if (mode === 'editor-lost-read') {
        const home = () => until(async () => !await inWorkout() && await evaluate(`document.querySelector('nav [data-tab="home"]')?.getAttribute('aria-current') === 'page'`), 'the app returns to Home')
        const elsewhere = { editorDeviceId: OTHER, version: '90', writerEpoch: '90' }
        const closedAt = new Date().toISOString()
        for (const [name, change] of Object.entries({ moved: {}, closed: { status: 'AUTO_CLOSED', closedAt, endedAt: closedAt } })) {
          const release = await openWorkout()
          await openReps()
          takenBy = { ...active, ...elsewhere, ...change }
          release()
          await home()
          assert.equal(await dialogs(), 0, name + ': the picker leaves with its workout')
          assert.equal(workoutSaves.length, 1, name)
          await capture('read-' + name)
        }
        const release = await openWorkout()
        await openReps()
        takenBy = 'offline'
        await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
        release()
        await until(() => evaluate(`['waiting', 'recovering'].includes(document.querySelector('[data-workout-save-status]').dataset.workoutSaveStatus)`), 'the save waits for the connection')
        assert.equal(await disabled('확인', dialog), false, 'a workout without a connection still takes entries')
        await capture('offline-open')
        await click('직접 입력', dialog)
        await evaluate(`${top}.querySelector('input').select()`)
        await send('Input.insertText', { text: '11' })
        await press('Enter', 13)
        await noDialog()
        assert.equal(await shown(reps), '11회')
        await openReps()
        active = takenBy = { ...active, ...elsewhere }
        // Chromium itself repeats a request whose connection was dropped.
        const sent = workoutSaves.length
        await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
        await home()
        assert.equal(await dialogs(), 0, 'the connection shows the other device')
        assert.equal(workoutSaves.length, sent, 'nothing is sent over the other device')
        await capture('offline-returned')
        return
      }

      const direct = async () => {
        await openReps()
        await click('직접 입력', dialog)
        await evaluate(`${top}.querySelector('input').select()`)
        await send('Input.insertText', { text: '12' })
      }
      const closes = {
        '닫기': () => evaluate(`${top}.querySelector('[data-dialog-close]').click()`),
        '취소': () => evaluate(`[...${top}.querySelectorAll('button')].find(node => node.textContent.trim() === '취소').click()`),
        '바깥': async () => { for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: 196, y: 12, button: 'left', clickCount: 1 }) },
        Esc: async () => {
          // Without a user gesture on the page, Chromium closes a dialog by itself and never asks the app.
          await send('Runtime.evaluate', { expression: '0', userGesture: true })
          await press('Escape', 27)
        },
        '뒤로': () => evaluate('history.back()'),
      }
      const cases = [
        ['reps', openReps, '닫기'], ['reps', openReps, '바깥'], ['reps', openReps, 'Esc'], ['reps', openReps, '뒤로'],
        ['direct', direct, '취소'], ['direct', direct, '닫기'],
        ['weight', async () => {
          await click('중량 변경', frame)
          await click('변경 중량', dialog)
          await until(async () => await dialogs() === 2, 'the weight picker opens')
        }, '닫기'],
        ['time', async () => {
          await click('실제 활동 시간 수정', frame)
          await click('실제 활동 분', frame)
        }, '닫기'],
        ['distance', () => click('실제 거리 수정', frame), '닫기'],
      ]
      const outcomes = {}, expected = {}
      for (const [name, open, way] of cases) {
        const cardio = name === 'time' || name === 'distance', key = name + ' · ' + way
        const release = await openWorkout(cardio)
        await open()
        await until(dialogs, key)
        const values = () => evaluate(`[...document.querySelectorAll('${frame} [data-wheel-value], ${frame} [data-numeric-value]')].map(node => node.textContent).join('|')`)
        const before = await values(), count = await dialogs()
        takenBy = 'unreadable'
        release()
        await until(() => evaluate(`document.querySelector('[data-workout-save-status]').dataset.workoutSaveStatus === 'failed'`), 'the workout becomes read-only')
        await delay(100)
        await capture(key.replace(' · ', '-') + '-open')
        const outcome = outcomes[key] = { confirm: await evaluate(`[...${top}.querySelectorAll('button')].find(node => node.textContent.trim() === '확인').matches(':disabled')`) ? 'blocked' : 'usable',
          explained: await evaluate(`${top}.innerText.includes(${JSON.stringify(reason)})`) }
        if (name === 'direct') {
          await evaluate(`${top}.querySelector('input').focus()`)
          await press('Enter', 13)
        }
        // Nothing behind the picker can be reached, and a step pressed by a script is refused.
        outcome.behind = await evaluate(`(() => {
          const steps = [...document.querySelectorAll('${frame} fieldset button')].filter(node => !node.closest('dialog') && node.checkVisibility())
          const reached = steps.filter(node => { const box = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)) })
          steps.filter(node => / (증가|감소)$/.test(node.ariaLabel ?? '')).forEach(node => node.click())
          return steps.length > 3 && !reached.length ? 'unreachable' : reached.map(node => node.ariaLabel ?? node.textContent).join()
        })()`)
        await delay(100)
        outcome.kept = await dialogs() === count && await values() === before
        await closes[way]()
        await delay(200)
        outcome.closed = await dialogs() < count
        await capture(key.replace(' · ', '-') + '-after')
        if (outcome.closed && count > 1) {
          outcome.confirm += ', ' + (await disabled('확인', dialog) ? 'blocked' : 'usable')
          await closes['취소']()
          await noDialog()
        }
        outcome.locked = await evaluate(`document.querySelector('${frame} fieldset').disabled`) && await values() === before
        outcome.leaves = outcome.closed && await evaluate(`(() => { const node = ${find('홈', frame)}; if (!node || node.disabled) return false; node.click(); return true })()`)
          && await until(async () => !await inWorkout(), 'leaving the workout')
        outcome.saves = workoutSaves.length
        expected[key] = { confirm: name === 'weight' ? 'blocked, blocked' : 'blocked', explained: true, behind: 'unreachable', kept: true, closed: true, locked: true, leaves: true, saves: 1 }
      }
      if (evidence) await writeFile(join(evidence, 'outcomes.json'), JSON.stringify(outcomes, null, 2))
      assert.deepEqual(outcomes, expected)
      return
    }

    if (demoTrial) {
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      const tab = name => click(name, 'nav')
      const inWorkout = () => until(() => evaluate(`!!document.querySelector('[data-workout-frame]')?.checkVisibility() && !document.querySelector('nav[aria-label="기본 탐색"]')`), 'the trial fills the screen')
      const startTrial = async () => {
        await click('운동 시작')
        await sees('체험 운동을 시작할까요?')
        await click('확인', dialog)
        await inWorkout()
      }
      await nav()
      await ready()
      await until(() => evaluate(`!!${find('운동 시작', 'main')}`), 'the sample routine can be tried')
      const before = requests.filter(request => request.path === sessionPath).length
      await evaluate('document.dispatchEvent(new Event("visibilitychange"))')
      await until(() => requests.filter(request => request.path === sessionPath).length > before, 'return session read')

      await until(() => evaluate(`(() => { const node = document.querySelector('button[aria-label^="디로딩 상세"]:enabled'); node?.click(); return !!node })()`), 'deload detail')
      await sees('데모에서는 디로딩 분석과 추천을 확인할 수만 있어요.')
      assert.equal(await disabled('디로딩 시작 계획'), true)
      assert.equal(await evaluate(`[...document.querySelectorAll('[role="switch"]')].filter(node => node.checkVisibility()).every(node => node.disabled)`), true)
      await capture('0-deload')
      await click('홈으로')

      await click('운동 시작')
      await sees('체험 중 입력한 내용은 저장되지 않으며')
      await capture('1-start')
      await click('취소', dialog)
      await noDialog()
      assert.equal(await evaluate(`!!document.querySelector('[data-workout-frame]')`), false)
      await startTrial()
      await sees('체험 중')
      await capture('2-workout')
      await click('준비운동 완료')
      await click('운동 시작하기')
      await click('1세트 이번 반복 횟수 증가')
      await until(() => evaluate(`(() => { const node = document.querySelector('button[data-click-action$=":complete:1"]:enabled'); node?.click(); return !!node })()`), 'the first set is done')
      await sees('1/3')

      await evaluate('history.back()')
      await click('운동 이어가기')
      await inWorkout()
      assert.equal(await evaluate(`!!document.querySelector('dialog[open]')`), false, 'a running trial continues without a question')
      assert.equal(await has('1/3'), true)
      await click('설정', '[data-workout-frame]')
      await sees('데모에서는 루틴을 가져올 수 없어요.')
      await capture('3-settings')
      await click('앱 새로고침')
      await sees('앱을 새로고침할까요?')
      await capture('4-reload')
      await click('취소', dialog)
      await noDialog()
      await click('로그아웃')
      await sees('진행 중인 체험 운동은 저장되지 않고 사라져요.')
      await capture('5-logout')
      await click('취소', dialog)
      await noDialog()
      await click('세트 사이 휴식')
      await sees('데모에서는 설정을 확인할 수만 있어요.')
      await capture('6-rest')
      await click('설정으로')
      await click('편의 기능')
      await sees('변경한 설정은 이번 데모에서만 적용돼요.')
      const guide = `document.querySelector('[role="switch"][aria-label="운동 중 중량 안내"], [role="switch"]')`
      const switched = await until(() => evaluate(`${guide}?.getAttribute('aria-checked') ?? String(${guide}?.checked ?? '')`), 'a device setting')
      await evaluate(`${guide}.click()`)
      await until(async () => await evaluate(`${guide}.getAttribute('aria-checked') ?? String(${guide}.checked)`) !== switched, 'the device setting changes for this demo')
      await click('설정으로')
      await tab('루틴')
      await sees('데모에서는 루틴을 변경할 수 없어요.')
      assert.equal(await disabled('+ 새 루틴'), true)
      await capture('7-routines')
      for (const [menu, item, picture] of [['주간 루틴 일정 메뉴', '현재 일정 삭제', '7-schedule-menu'], [routine.name + ' 메뉴', '삭제', '7-routine-menu']]) {
        await click(menu)
        await until(() => evaluate(`!!${find(item, 'body')}`), item)
        assert.equal(await disabled(item, 'body'), true, item + ' is shown but cannot be used')
        await capture(picture)
        await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
        await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
        await until(() => evaluate(`!document.querySelector('[role="menuitem"]')?.checkVisibility()`), 'the menu closes')
      }
      await click(routine.name + ' 상세')
      await until(() => evaluate(`!!${find('루틴 삭제', 'main')}`), 'routine detail')
      assert.equal(await disabled('루틴 삭제'), true)
      assert.equal(await has('루틴 복제'), false, 'a demo cannot save a copy')
      await click('루틴 목록으로')
      await tab('설정')
      await click('진행 중인 운동으로 돌아가기')
      await inWorkout()
      assert.equal(await has('1/3'), true, 'the trial is the same after every tab')

      await click('운동 종료', '[data-workout-frame]')
      await click('운동 종료', dialog)
      await sees('체험한 운동은 운동 기록과 통계에 반영되지 않아요.')
      await capture('8-result')
      assert.equal(await evaluate(`/목표 달성|승인|증량 가능|기록 정정/.test(document.querySelector('main').innerText)`), false)
      await click('설정으로 돌아가기')
      await sees('데모에서는 루틴을 가져올 수 없어요.')
      assert.equal(await has('운동으로 돌아가기'), false, 'the result is discarded')
      await tab('홈')
      await until(() => evaluate(`!!${find('운동 시작', 'main')}`), 'Home offers a new trial')
      assert.equal(await has('운동 이어가기'), false)

      await startTrial()
      await click('준비운동 완료')
      await sees('0/3')
      await click('운동 취소', '[data-workout-frame]')
      await click('운동 취소', dialog)
      await sees('체험 운동을 취소했어요.')
      await until(() => evaluate(`!!${find('운동 시작', 'main')}`), 'a cancelled trial returns to Home')
      await capture('9-cancelled')

      await startTrial()
      const previous = (await snapshot()).origin
      await browserReload()
      await afterNavigation(previous)
      await ready()
      await until(() => evaluate(`!!${find('운동 시작', 'main')}`), 'a reload keeps the login and drops the trial')
      assert.equal(await has('운동 이어가기'), false)

      const reading = [api + 'workout-sessions/recent-performance/lookup', api + 'workout-sessions/recent-cardio/lookup', api + 'auth/session/environment']
      assert.deepEqual(requests.filter(request => request.method !== 'GET' && !reading.includes(request.path)), [], 'a trial sends nothing')
      const stored = await evaluate(`(async () => {
        const rows = []
        for (const { name } of await indexedDB.databases()) {
          const db = await new Promise((done, fail) => { const open = indexedDB.open(name); open.onsuccess = () => done(open.result); open.onerror = () => fail(open.error) })
          for (const store of db.objectStoreNames) if (/workout|session|cop|memo|start|archive/i.test(store)) {
            const keys = await new Promise((done, fail) => { const read = db.transaction(store).objectStore(store).getAllKeys(); read.onsuccess = () => done(read.result); read.onerror = () => fail(read.error) })
            // The fence that rejects data of an older generation holds nothing the visitor entered.
            rows.push(...keys.filter(key => key[0] !== 'workoutGeneration').map(key => name + '/' + store + ' ' + JSON.stringify(key)))
          }
          db.close()
        }
        return { rows, keys: Object.keys(localStorage).filter(key => /weight-guide|auto-start|cardio-estimate|rest-test/.test(key)) }
      })()`)
      assert.deepEqual(stored, { rows: [], keys: [] }, 'a trial and its settings leave nothing on the device')

      // The next checks after the time limit are 15 seconds apart. This page runs them sooner.
      await evaluate(`(() => { const set = window.setTimeout; window.setTimeout = (run, ms, ...rest) => set(run, ms === 15000 ? 300 : ms, ...rest) })()`)
      const frame = '[data-workout-frame]'
      const passed = '데모 이용 시간이 지나 확인하고 있어요.', near = '데모 이용 시간이 5분 이내에 종료돼요.'
      const answer = seconds => {
        Object.assign(timeZoneReviewSession, { checkedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + seconds * 1000).toISOString() })
        sessionStatus = 200
      }
      const passLimit = async () => {
        const reads = () => requests.filter(request => request.path === sessionPath).length
        const before = reads()
        answer(2)
        await evaluate('document.dispatchEvent(new Event("visibilitychange"))')
        await until(() => reads() > before, 'the time limit is read')
        await new Promise(resolve => setTimeout(resolve, 200))
        sessionStatus = 503
        await until(() => reads() > before + 2, 'the app keeps asking without a new event')
      }
      await passLimit()
      await sees(passed)
      assert.equal(await disabled('운동 시작'), true, 'Home says at once why no trial can start')
      await capture('10-start-passed')
      answer(240)
      await until(async () => await disabled('운동 시작') === false && !await has(passed), 'a confirmed login can start again')
      await click('운동 시작')
      await sees('체험 운동을 시작할까요?')
      await passLimit()
      await click('확인', dialog)
      await noDialog()
      await sees(passed)
      assert.equal(await evaluate(`!!document.querySelector('[data-workout-frame]')`), false, 'no trial starts past the time limit')
      answer(240)
      await until(async () => await disabled('운동 시작') === false, 'the refused start leaves nothing behind')
      await startTrial()
      await sees(near)
      await passLimit()
      await sees(passed)
      assert.equal(await evaluate(`document.querySelector('[data-workout-frame] fieldset').disabled`), true, 'entries wait for the answer')
      assert.equal(await evaluate(`!!${find('준비운동 완료', '[data-workout-frame]')}`), false)
      assert.deepEqual([await disabled('종료', frame + ' header'), await disabled('홈', frame + ' header')], [true, false])
      await capture('11-workout-passed')
      answer(240)
      await sees(near)
      await click('준비운동 완료')
      await sees('0/3')

      // The weight screen has no way back in its header, so its footer offers one that keeps the trial.
      await click('운동 시작하기')
      await click('1세트 이번 반복 횟수 증가')
      await until(() => evaluate(`(() => { const node = document.querySelector('button[data-click-action$=":complete:1"]:enabled'); node?.click(); return !!node })()`), 'the first set is done again')
      await sees('1/3')
      await passLimit()
      await sees(passed)
      assert.equal(await evaluate(`[...document.querySelectorAll('${frame} header button')].every(node => node.disabled)`), true, 'moving on waits')
      await until(() => evaluate(`!!${find('홈으로 돌아가기', frame)}`), 'the way back')
      await capture('13-weight-passed')
      await click('홈으로 돌아가기', frame)
      await sees('운동 이어가기')
      await capture('14-home-running-passed')
      await click('운동 이어가기')
      await inWorkout()
      assert.equal(await has('1/3'), true, 'leaving keeps the trial')
      answer(240)
      await sees(near)
      assert.equal(await evaluate(`!!${find('홈으로 돌아가기', frame)}`), false)

      await click('휴식 종료', frame)

      // A dialog that is already open explains the wait, still closes and acts only on a new press.
      const lockedDialog = async (open, action, close, picture) => {
        await open()
        await until(() => evaluate(`!!document.querySelector('dialog[open]')`), picture)
        await passLimit()
        await until(() => evaluate(`document.querySelector('dialog[open]')?.innerText.includes(${JSON.stringify(passed)})`), picture + ' explains the wait')
        assert.equal(await disabled(action, dialog), true, picture)
        await capture(picture)
        await click(close, dialog)
        await noDialog()
        assert.equal(await has('1/3'), true, picture + ' changed nothing')
        answer(240)
        await sees(near)
      }
      await lockedDialog(() => click('2세트 이번 반복 횟수'), '확인', '닫기', '15-wheel-passed')
      await lockedDialog(() => click('종목 보기/변경', frame), '변경하기', '목록 닫기', '16-list-passed')
      await lockedDialog(() => click('중량 변경', frame), '확인', '취소', '16-weight-passed')
      await lockedDialog(() => click('운동 취소', frame), '운동 취소', '계속 운동', '17-cancel-passed')
      await click('운동 취소', frame)
      await passLimit()
      await until(async () => await disabled('운동 취소', dialog) === true, 'the cancellation waits')
      answer(240)
      await until(async () => await disabled('운동 취소', dialog) === false, 'the same dialog can be used again')
      assert.equal(await has('체험 운동을 취소했어요.'), false, 'nothing runs by itself')
      await click('운동 취소', dialog)
      await sees('체험 운동을 취소했어요.')
      await startTrial()
      await click('준비운동 완료')
      await sees('0/3')
      await passLimit()
      await sees(passed)
      sessionStatus = 401
      await until(() => evaluate('document.querySelector(\'[aria-label="OVERLOAD 시작"]\')?.checkVisibility()'), 'expired DEMO welcome')
      assert.match(await evaluate(`document.body.innerText.replace(/\\s+/g, ' ')`), /데모 이용 시간이 종료됐어요\. 진행 중이던 체험 운동은 저장되지 않아요\./)
      assert.equal(await evaluate('!!document.querySelector("dialog[open]")'), false)
      await capture('12-expired')
      return
    }
    if (timeZoneReview) {
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      const header = `document.querySelector('button[aria-label^="디로딩 상세"]')`
      const detail = `document.querySelector('[data-deload-entry]')`
      const waitText = (element, copy) => until(() => evaluate(`${element}?.innerText.includes(${JSON.stringify(copy)})`), copy)
      const open = async () => {
        await until(() => evaluate(`(() => { const button = ${header}; if (!button?.checkVisibility() || button.disabled) return false; button.click(); return true })()`), 'open deload detail')
        await until(() => evaluate(`!!${detail}`), 'deload detail visible')
      }
      const reloadHome = async () => {
        await evaluate(`${detail}?.querySelector('[aria-label="홈으로"]')?.click()`)
        await until(() => evaluate(`${header}?.checkVisibility()`), 'home visible')
        const previous = (await snapshot()).origin
        await browserReload()
        await afterNavigation(previous)
        await ready()
      }
      const unset = () => {
        scheduleZone = null
        deloadAnalysis = analysisFixture({ timeZone: null, calculationStatus: 'AWAITING_TIME_ZONE' })
        deloadEligibility.eligibility = unsetEligibility
      }
      const expected = { dataGeneration: scope.dataGeneration, expectedVersion: '0', enabled: true, timeZone: 'America/Los_Angeles' }
      const releaseWrite = hold('PUT ' + analysisPath + '/settings')
      await nav()
      await ready()
      const writes = () => requests.filter(row => row.method === 'PUT' && row.path === analysisPath + '/settings').length
      await until(() => writes() === 1, 'automatic write')
      await evaluate(`document.dispatchEvent(new Event('visibilitychange'))`)
      await open()
      await waitText(detail, '운동 날짜를 확인하고 있어요.')
      assert.doesNotMatch(await evaluate(`${detail}.innerText`), /시간대 미확정|현재 기기 시간으로 설정|확인하지 못했어요/)
      assert.equal(writes(), 1)
      releaseWrite()
      await waitText(detail, '0 / 8주')
      await waitText(detail, '유효 훈련 주수가 자동으로 집계돼요.')
      await capture('after-deload-detail')
      assert.deepEqual(deloadSettings, [expected])
      await evaluate(`${detail}.querySelector('[aria-label="홈으로"]').click()`)
      await waitText(header, '누적 0주')
      await capture('after-home')

      await send('Emulation.setTimezoneOverride', { timezoneId: 'Europe/Paris' })
      deloadAnalysis = { ...deloadAnalysis, calculationStatus: 'CONFIRMED', confirmedWeeks: { numerator: '19', denominator: '4' } }
      await reloadHome()
      await waitText(header, '4.7/8주')
      assert.equal(writes(), 1)
      assert.equal(deloadAnalysis.timeZone, 'America/Los_Angeles')

      unset()
      scheduleZone = 'America/New_York'
      deloadAnalysis = { ...deloadAnalysis, enabled: false, calculationStatus: 'DISABLED', version: '5' }
      await reloadHome()
      await until(() => deloadSettings.length === 2, 'existing OFF account without a time zone')
      assert.deepEqual(deloadSettings.at(-1), { ...expected, expectedVersion: '5', enabled: false, timeZone: 'America/New_York' })
      assert.equal(deloadAnalysis.enabled, false)
      await open()
      await waitText(detail, '분석이 꺼져 있어요.')

      unset()
      timeZoneFault = 'lost-ack'
      await reloadHome()
      await waitText(header, '누적 0주')
      assert.equal(writes(), 3, JSON.stringify(deloadSettings))
      assert.equal(deloadAnalysis.timeZone, 'Europe/Paris')

      unset()
      timeZoneFault = 'unavailable'
      await reloadHome()
      await open()
      await waitText(detail, '운동 날짜를 확인하지 못했어요.')
      assert.equal(writes(), 4)
      await evaluate(`window.dispatchEvent(new Event('online'))`)
      await waitText(detail, '0 / 8주')
      assert.equal(writes(), 5)

      unset()
      const releaseConflict = hold('PUT ' + analysisPath + '/settings')
      await reloadHome()
      await until(() => writes() === 6, 'contending time zone request')
      timeZoneFault = 'version'
      deloadAnalysis = analysisFixture({ timeZone: 'America/Toronto', enabled: false, calculationStatus: 'DISABLED', version: '2' })
      deloadEligibility.eligibility = { ...noRecentEligibility, timeZone: deloadAnalysis.timeZone }
      releaseConflict()
      await open()
      await waitText(detail, '분석이 꺼져 있어요.')
      assert.equal(writes(), 6)
      assert.equal(deloadAnalysis.timeZone, 'America/Toronto')

      unset()
      serverGeneration = (BigInt(scope.dataGeneration) + 1n).toString()
      deloadAnalysis.dataGeneration = serverGeneration
      await reloadHome()
      await waitText(header, '누적 0주')
      assert.deepEqual(deloadSettings.at(-1), { ...expected, dataGeneration: serverGeneration, timeZone: 'Europe/Paris' })
      assert.equal(writes(), 7)

      unset()
      deloadAnalysis.displayWeeks = { numerator: '6', denominator: '1' }
      timeZoneReviewSession = demoSession(OTHER)
      await reloadHome()
      await waitText(header, '6/8주')
      await evaluate(`window.dispatchEvent(new Event('online'))`)
      await open()
      await waitText(detail, '6 / 8주')
      assert.equal(writes(), 7)
      return
    }

    if (mode === 'deload-detail') {
      await nav()
      await ready()
      const openFromHome = (requireGauge = true) => until(() => evaluate(`(() => {
        const trigger = [...document.querySelectorAll('button[aria-label^="디로딩 상세"]')].find(button => button.checkVisibility())
        const gauge = trigger?.querySelector('[data-deload-gauge] i')
        if ((!gauge && ${requireGauge}) || !trigger || trigger.disabled || !trigger.checkVisibility()) return false
        const color = gauge ? getComputedStyle(gauge).backgroundColor : true
        trigger.click()
        return color
      })()`), 'open deload detail from the home gauge')
      const entry = `document.querySelector('[data-deload-entry]')`
      const navBar = `document.querySelector('nav[aria-label="기본 탐색"]')`
      const plan = `[...${entry}.querySelectorAll('button')].find(button => button.textContent.trim() === '디로딩 시작 계획')`
      const backHome = async () => {
        await evaluate(`${entry}.querySelector('button[aria-label="홈으로"]').click()`)
        await until(() => evaluate(`document.querySelector('section[aria-label="홈"]')?.checkVisibility()`), 'return to home')
      }
      const entryRead = () => evaluate(`(() => {
        const page = ${entry};
        if (!page) return null;
        const gauge = page.querySelector('[data-deload-gauge] i');
        const value = gauge?.parentElement.previousElementSibling;
        const badge = page.querySelector('[role=status] [data-kind]');
        const tokenColor = token => {
          const swatch = document.createElement('span');
          swatch.style.color = 'var(' + token + ')';
          page.append(swatch);
          const color = getComputedStyle(swatch).color;
          swatch.remove();
          return color;
        };
        return { badge: badge?.textContent, badgeColor: badge && getComputedStyle(badge).color, text: page.innerText, disabled: (${plan}).disabled,
          checked: page.querySelector('[role=switch]')?.getAttribute('aria-checked'), fill: gauge?.style.width ?? null,
          gaugeColor: gauge && getComputedStyle(gauge).backgroundColor, accumulatedColor: value && getComputedStyle(value.firstElementChild).color,
          tokenColors: ['--status-done', '--status-danger-text', '--text-muted'].map(tokenColor),
          iconColors: [...page.querySelectorAll('[data-check-state] svg')].map(icon => getComputedStyle(icon).color),
          checks: [...page.querySelectorAll('[data-check-state]')].map(item => item.dataset.checkState) };
      })()`)
      const loaded = badge => until(async () => {
        const current = await entryRead()
        return current?.badge === badge && current
      }, badge)
      const captureDetail = async (name, width) => {
        if (!evidence) return
        const { cssContentSize } = await send('Page.getLayoutMetrics')
        const image = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
          clip: { x: 0, y: 0, width, height: cssContentSize.height, scale: 1 } })
        await writeFile(join(evidence, `${name}.png`), Buffer.from(image.data, 'base64'))
      }
      const reloadDetail = async () => {
        const previous = (await snapshot()).origin
        await browserReload()
        await afterNavigation(previous)
        await ready()
      }
      const initialHomeColor = await openFromHome()
      let result = await loaded('시작 가능')
      assert.equal(await evaluate("document.querySelector('.app-shell').dataset.theme"), 'normal')
      // The API also returns afterPreviousCompletion=true for an account with no previous completion.
      const eligibleChecks = ['met', 'neutral', 'met', 'met']
      assert.deepEqual(result.checks, eligibleChecks)
      assert.match(result.text, /이전 디로딩 완료 이력이 없다면 적용되지 않아요\./)
      assert.equal(requests.some(row => row.path === deloadPath + '/history'), false)
      assert.equal(result.disabled, false)
      assert.equal(result.checked, 'true')
      assert.equal(result.fill, '0%')
      assert.equal(result.gaugeColor, initialHomeColor)
      assert.equal(result.accumulatedColor, initialHomeColor)
      assert.equal(result.badgeColor, result.tokenColors[0])
      assert.deepEqual(result.iconColors, eligibleChecks.map(state => result.tokenColors[state === 'met' ? 0 : 2]))
      assert.match(result.text, /0 \/ 8주/)
      assert.doesNotMatch(result.text, /초기 누적|자격 다시 확인|계획 미리보기/)

      deloadAnalysis = analysisFixture({ calculationStatus: 'CONFIRMED', confirmedWeeks: { numerator: '41', denominator: '8' } })
      const release = hold(deloadPath + '/eligibility')
      // The browser announces the page after its last image, which can be later than the first answers.
      const lateImage = api + 'late-image'
      const showPage = hold(lateImage)
      const slowPage = await send('Page.addScriptToEvaluateOnNewDocument', { source: `new Image().src = '${lateImage}'` })
      try {
        await reloadDetail()
        assert.equal((await loaded('확인 중')).disabled, true)
      } finally { release() }
      assert.equal((await snapshot()).startup, false)
      result = await loaded('시작 가능')
      await send('Page.removeScriptToEvaluateOnNewDocument', slowPage)
      showPage()
      await until(() => evaluate("performance.getEntriesByType('navigation')[0].loadEventEnd > 0"), 'page announced')
      await evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')
      assert.equal(result.fill, '64.06%')
      assert.match(result.text, /5\.1 \/ 8주/)
      assert.doesNotMatch(result.text, /누적 확정/)
      for (const path of ['/current', '/eligibility'])
        assert.equal(requests.filter(row => row.document === documents && row.path === deloadPath + path).length, 1, path)
      await backHome()
      const confirmedHomeColor = await openFromHome()
      result = await loaded('시작 가능')
      assert.equal(result.gaugeColor, confirmedHomeColor)
      assert.equal(result.accumulatedColor, confirmedHomeColor)

      for (const width of [320, 375, 393, 430, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 640, deviceScaleFactor: 1, mobile: width <= 430 })
        await evaluate('window.scrollTo(0, 0)')
        const layout = await evaluate(`(() => {
          const page = ${entry};
          const box = node => node.getBoundingClientRect();
          const header = page.querySelector('header');
          const badge = page.querySelector('[role=status]');
          const heading = badge.previousElementSibling;
          const button = ${plan};
          const cards = [...page.querySelectorAll(':scope > section')];
          const [analysis, recovery] = cards;
          const toggle = analysis.querySelector('[role=switch]');
          const metrics = [...recovery.querySelector('dl').children].map(box);
          const descriptions = [...recovery.querySelectorAll('li')];
          const sameRow = (left, right) => Math.abs((box(left).top + box(left).bottom) / 2 - (box(right).top + box(right).bottom) / 2) <= 1;
          return { viewport: innerWidth, documentWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth,
            header: header.innerText.trim(), headerAligned: sameRow(header.querySelector('button'), header.querySelector('h1')),
            headerDivider: getComputedStyle(header).borderBottomWidth,
            badgeAligned: sameRow(heading, badge) && box(heading).right <= box(badge).left,
            iconsCentered: [...page.querySelectorAll('[data-check-state]')].every(row => sameRow(row.firstElementChild, row.lastElementChild)
              && box(row.firstElementChild).width === 16 && box(row.firstElementChild).height === 16),
            paddingTop: box(analysis.firstElementChild).top - box(analysis).top,
            paddingBottom: box(analysis).bottom - box(analysis.lastElementChild).bottom,
            toggleHeight: box(toggle).height,
            equalMetrics: metrics.length === 2 && metrics[0].top === metrics[1].top
              && metrics[0].width === metrics[1].width && metrics[0].height === metrics[1].height,
            descriptions: descriptions.filter(item => item.querySelector('svg')).map(item => item.innerText),
            tabsVisible: ${navBar}?.checkVisibility() ?? false,
            gap: box(cards[1]).top - box(cards[0]).bottom, padding: box(cards[0].querySelector('h2')).left - box(cards[0]).left,
            buttonHeight: box(button).height, buttonWidth: box(button).width, pageWidth: box(page).width,
            scrollHeight: document.scrollingElement.scrollHeight, viewportHeight: document.documentElement.clientHeight };
        })()`)
        assert.equal(layout.viewport, width)
        assert.equal(layout.documentWidth, layout.clientWidth)
        assert.equal(layout.header, '디로딩 상세')
        assert.equal(layout.headerAligned, true)
        assert.equal(layout.headerDivider, '0px')
        assert.equal(layout.badgeAligned, true)
        assert.equal(layout.iconsCentered, true)
        assert.equal(layout.paddingTop, layout.paddingBottom)
        assert.ok(layout.toggleHeight >= 44)
        assert.equal(layout.equalMetrics, true)
        assert.deepEqual(layout.descriptions, ['운동량을 줄이거나 완전히 쉴 수 있어요.', '계획된 운동을 반드시 완료할 필요는 없어요.'])
        assert.equal(layout.tabsVisible, false)
        assert.ok(layout.gap >= 8 && layout.padding >= 12)
        assert.ok(layout.buttonHeight >= 48)
        assert.equal(layout.buttonWidth, layout.pageWidth)
        assert.ok(layout.scrollHeight > layout.viewportHeight)
        await evaluate(`(${plan}).scrollIntoView({ block: 'end', behavior: 'instant' })`)
        assert.ok(await evaluate(`scrollY > 0 && (${plan}).getBoundingClientRect().bottom <= innerHeight + 1`))
        await captureDetail(`deload-on-${width}`, width)
      }

      const homeColors = new Set([initialHomeColor, confirmedHomeColor])
      for (const weeks of ['7', '8']) {
        deloadAnalysis = analysisFixture({ calculationStatus: 'CONFIRMED', confirmedWeeks: { numerator: weeks, denominator: '1' } })
        await reloadDetail()
        await loaded('시작 가능')
        await backHome()
        const homeColor = await openFromHome()
        result = await loaded('시작 가능')
        assert.equal(result.gaugeColor, homeColor)
        assert.equal(result.accumulatedColor, homeColor)
        assert.match(result.text, new RegExp(weeks + ' / 8주'))
        homeColors.add(homeColor)
      }
      assert.equal(homeColors.size, 4)

      const blocked = [
        ['recentActual', 'RECENT_GENERAL_ACTIVITY_REQUIRED', '최근 7일에 실제 일반 운동 기록이 필요해요.'],
        ['afterPreviousCompletion', 'POST_COMPLETION_ACTIVITY_REQUIRED', '완료된 뒤 새 일반 운동을 수행해야 해요.'],
        ['todayClear', 'TODAY_GENERAL_ACTIVITY', '오늘은 이미 일반 운동을 수행했어요.'],
        ['activeSessionClear', 'ACTIVE_GENERAL_SESSION', '진행 중인 일반 운동을 먼저 종료해 주세요.'],
      ]
      for (const [index, [field, reason, copy]] of blocked.entries()) {
        deloadEligibility.eligibility = eligibilityFixture(deloadToday, { eligible: false, [field]: false, reasons: [reason] })
        await reloadDetail()
        result = await loaded('시작 불가')
        assert.equal(result.disabled, true)
        assert.equal(result.badgeColor, result.tokenColors[1])
        assert.deepEqual(result.checks, eligibleChecks.map((state, i) => i === index ? 'unmet' : state))
        assert.ok(result.text.includes(copy))
      }
      deloadEligibility = { ...deloadEligibility, activePeriod: true, eligibility: eligibilityFixture(deloadToday) }
      await reloadDetail()
      result = await loaded('시작 불가')
      assert.equal(result.disabled, true)
      assert.deepEqual(result.checks, eligibleChecks)
      assert.match(result.text, /현재 디로딩 기간이 적용되어 있어요/)

      deloadEligibility = { ...deloadEligibility, activePeriod: false, eligibility: eligibilityFixture(deloadToday) }
      deloadAnalysis = analysisFixture({ calculationStatus: 'PENDING' })
      await reloadDetail()
      result = await loaded('시작 가능')
      assert.equal(result.fill, null)
      assert.doesNotMatch(result.text, /\d+ \/ 8주/)
      assert.match(result.text, /집계 대기/)

      deloadEligibility.eligibility = eligibilityFixture(deloadToday, { recentActual: false, afterPreviousCompletion: false })
      deloadAnalysis = analysisFixture({ displayWeeks: { numerator: '6', denominator: '1' }, calculationStatus: 'PAUSED' })
      await reloadDetail()
      result = await loaded('시작 가능')
      assert.equal(result.fill, '75%')
      assert.match(result.text, /6 \/ 8주/)
      assert.doesNotMatch(result.text, /누적 일시 정지/)
      assert.deepEqual(result.checks, ['neutral', 'neutral', 'met', 'met'])
      assert.equal(result.disabled, false)
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 900, deviceScaleFactor: 1, mobile: true })
      await captureDetail('deload-6-weeks-393', 393)

      deloadEligibility.eligibility = eligibilityFixture(null, {
        eligible: false, timeZone: null, recentActual: false, afterPreviousCompletion: false, todayClear: false,
        activeSessionClear: false, reasons: ['AWAITING_TIME_ZONE'], revision: 'UNAVAILABLE',
      })
      deloadAnalysis = analysisFixture({ timeZone: null, calculationStatus: 'AWAITING_TIME_ZONE' })
      await reloadDetail()
      result = await loaded('시작 가능')
      assert.doesNotMatch(result.text, /시간대 미확정|현재 기기 시간으로 설정/)
      assert.equal(result.checked, 'true')
      assert.deepEqual(deloadSettings, [{ dataGeneration: scope.dataGeneration, expectedVersion: '0', enabled: true, timeZone: 'Asia/Seoul' }])
      const eligibilityReads = requests.filter(row => row.document === documents && row.path === deloadPath + '/eligibility').length
      await evaluate(`${entry}.querySelector('[role=switch]').click()`)
      await until(async () => (await entryRead())?.checked === 'false', 'analysis switch remains independent')
      result = await loaded('시작 가능')
      assert.equal(result.checked, 'false')
      assert.equal(requests.filter(row => row.document === documents && row.path === deloadPath + '/eligibility').length, eligibilityReads)
      assert.deepEqual(deloadSettings.at(-1), { dataGeneration: scope.dataGeneration, expectedVersion: '1', enabled: false, timeZone: 'Asia/Seoul' })
      assert.equal(result.fill, null)
      assert.doesNotMatch(result.text, /훈련 주기 현황|유효 주/)
      assert.match(result.text, /분석이 꺼져 있어요/)
      assert.equal(result.badge, '시작 가능')
      assert.equal(result.disabled, false)
      await captureDetail('deload-off-393', 393)
      await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 640, deviceScaleFactor: 1, mobile: true })
      await evaluate(`(${plan}).scrollIntoView({ block: 'end', behavior: 'instant' })`)
      assert.ok(await evaluate('scrollY > 0'))
      await evaluate(`(${plan}).click()`)
      await until(() => evaluate(`!![...document.querySelectorAll('main h1')]
        .find(h => h.textContent === '디로딩 방식 선택' && h.checkVisibility())`), 'OFF proceeds to method selection')
      assert.equal(await evaluate('scrollY'), 0)
      assert.equal(await evaluate(`!!${navBar}`), false)
      assert.deepEqual(await evaluate(`(() => {
        const presets = document.querySelector('[aria-label="주간 루틴 일정 선택"]');
        const methods = document.querySelector('fieldset[aria-label="디로딩 운동 방식"]');
        return { presets: [...presets.querySelectorAll('button[data-dropdown-label]')].map(button => button.textContent.trim()),
          methods: [...methods.querySelectorAll('input[type=radio]')].map(input => ({
            label: input.parentElement.textContent.trim(), checked: input.checked, disabled: input.disabled,
          })), grid: !!methods.querySelector('[data-week-grid]') };
      })()`), {
        presets: ['1. 검수 일정'],
        methods: [
          { label: '기존 운동일 유지', checked: false, disabled: true },
          { label: '주 3일 운동', checked: false, disabled: true },
          { label: '주 2일 운동', checked: false, disabled: true },
          { label: '자율 구성', checked: false, disabled: false },
          { label: '완전 휴식', checked: true, disabled: false },
        ], grid: false,
      })
      assert.equal(requests.filter(row => row.path === deloadPath + '/options').length, 1)
      assert.equal(requests.some(row => row.method === 'POST' && row.path === deloadPath), false)
      const dropdown = `document.querySelector('button[data-dropdown-label="주간 루틴 일정 선택"]')`
      const methods = `document.querySelector('fieldset[aria-label="디로딩 운동 방식"]')`
      const segments = `${methods}.querySelector('[role=group][aria-label="운동 분할 방식"]')`
      const cta = `[...document.querySelectorAll('button')].find(button => button.textContent.trim() === '이 일정으로 미리보기')`
      const select = label => evaluate(`(() => {
        const radio = [...${methods}.querySelectorAll('input[type=radio]')].find(input => input.parentElement.textContent.trim() === ${JSON.stringify(label)});
        radio.click(); return radio.checked;
      })()`)
      const split = label => evaluate(`[...${segments}.querySelectorAll('button')].find(button => button.textContent.trim() === ${JSON.stringify(label)}).click()`)
      const grid = `${methods}.querySelector('[data-week-grid]')`
      const showWeekly = `[...document.querySelectorAll('button')].find(button => button.textContent.trim() === '상세보기')`
      const browse = `document.querySelector('[data-deload-routine-browse]')`
      const tabsAbsent = () => evaluate(`!${navBar}`)
      const clickBack = label => evaluate(`document.querySelector('button[aria-label="${label}"]').click()`)
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
      assert.equal(await evaluate(`(() => {
        const selectedDescription = ${methods}.querySelector('[data-selected] p');
        const unselectedDescription = ${methods}.querySelector('section:not([data-selected]) p');
        return getComputedStyle(selectedDescription).color !== getComputedStyle(unselectedDescription).color;
      })()`), true)
      const actionStyle = button => evaluate(`(() => {
        const control = ${button};
        const surface = control.querySelector('[data-compact-surface]');
        const label = surface.querySelector('[data-compact-label]');
        const measure = (element, properties) => properties.map(property => getComputedStyle(element).getPropertyValue(property));
        return {
          control: measure(control, ['height', 'background-color', 'border-top-width']),
          surface: measure(surface, ['height', 'padding-inline-start', 'padding-inline-end', 'border-top-width', 'border-top-color', 'border-top-left-radius', 'background-color']),
          label: measure(label, ['font-family', 'font-size', 'font-weight', 'line-height', 'color']),
        };
      })()`)
      const detailsStyle = await actionStyle(showWeekly)
      assert.equal(await evaluate(`(() => {
        const button = ${showWeekly};
        const title = button.previousElementSibling.getBoundingClientRect();
        const box = button.getBoundingClientRect();
        const surface = button.querySelector('[data-compact-surface]');
        const label = surface.querySelector('[data-compact-label]');
        return box.left >= title.right && box.bottom > title.top && box.top < title.bottom
          && Math.abs(surface.getBoundingClientRect().width - label.getBoundingClientRect().width - 26) < 1;
      })()`), true)

      await evaluate(`(${showWeekly}).click()`)
      await until(() => evaluate(`!!${browse}`), 'empty selected schedule detail')
      assert.equal(await tabsAbsent(), true)
      assert.match(await evaluate(`${browse}.innerText`), /이 일정에 배정된 루틴이 없어요/)
      assert.equal(await evaluate(`${browse}.querySelectorAll('[data-routine-detail]').length`), 0)
      await clickBack('디로딩 방식 선택으로')
      await until(() => evaluate(`!!${dropdown}`), 'back to first weekly plan')
      await evaluate(`${dropdown}.click()`)
      assert.equal(await evaluate(`${dropdown}.getAttribute('aria-expanded')`), 'true')
      assert.deepEqual(await evaluate(`[...document.querySelectorAll('[role=listbox][aria-label="주간 루틴 일정 선택"] [role=option]')]
        .map(option => [option.innerText.trim(), option.getAttribute('aria-selected')])`), [['1. 검수 일정', 'true'], ['2. 운동 배정 일정', 'false']])
      const releaseOptions = hold(deloadPath + '/options')
      try {
        await evaluate(`document.querySelector('[role=option][data-value="${planningPreset}"]').click()`)
        await until(() => evaluate(`${dropdown}.disabled`), 'weekly plan selection pending')
        assert.equal(await evaluate(`${dropdown}.textContent.trim()`), '1. 검수 일정')
        assert.equal(await evaluate(`(${showWeekly}).disabled`), true)
      } finally { releaseOptions() }
      await until(() => evaluate(`${dropdown}.dataset.value === '${planningPreset}' && !${dropdown}.disabled`), 'selected weekly plan applied')
      assert.equal(await evaluate(`document.querySelector('section[aria-label="주간 루틴 일정 선택"] p') === null`), true)
      await evaluate(`(${showWeekly}).click()`)
      await until(() => evaluate(`!!${browse}`), 'second selected schedule detail')
      assert.equal(await tabsAbsent(), true)
      assert.match(await evaluate(`${browse}.innerText`), /상세보기.*주간 루틴 일정.*보기.*운동 배정 일정/s)
      assert.doesNotMatch(await evaluate(`${browse}.innerText`), /나의 루틴|진행중|검수 일정|미배정 루틴|주간 일정 편집|자동 순환/)
      assert.deepEqual(await evaluate(`[...${browse}.querySelectorAll('[data-routine-detail]')].map(button => button.ariaLabel)`), ['실제 계정 루틴 Ω 상세'])
      await captureDetail('deload-weekly-browse-320', 320)
      const routineReads = requests.filter(row => row.path === routinesPath + '/' + routine.id).length
      const releaseRoutine = hold(routinesPath + '/' + routine.id)
      try {
        await evaluate(`${browse}.querySelector('[data-routine-detail]').click()`)
        await until(() => evaluate(`${browse}.querySelector('[data-routine-detail]').disabled`), 'assigned routine is being fetched')
        assert.equal(await evaluate(`!!${browse}.querySelector('section[aria-label="루틴 상세"]')`), false)
      } finally { releaseRoutine() }
      await until(() => evaluate(`!!${browse}?.querySelector('section[aria-label="루틴 상세"]')`), 'read-only routine detail')
      assert.equal(requests.filter(row => row.path === routinesPath + '/' + routine.id).length, routineReads + 1)
      assert.equal(requests.some(row => row.path === routinesPath + '/' + extraRoutine.id), false)
      assert.equal(await tabsAbsent(), true)
      assert.match(await evaluate(`${browse}.innerText`), /벤치프레스.*999\.999999/s)
      assert.doesNotMatch(await evaluate(`${browse}.innerText`), /편집|루틴 삭제/)
      await clickBack('주간 루틴 상세보기로')
      await until(() => evaluate(`${browse}?.querySelector('[data-routine-detail]')?.checkVisibility()`), 'back to selected weekly schedule')
      assert.equal(await tabsAbsent(), true)
      await clickBack('디로딩 방식 선택으로')
      await until(() => evaluate(`${dropdown}?.dataset.value === '${planningPreset}'`), 'restore selected preset')
      assert.equal(await tabsAbsent(), true)
      assert.equal(await select('주 3일 운동'), true)
      assert.equal(await evaluate(`(() => {
        const cards = [...${methods}.children];
        const headings = cards.map(card => card.firstElementChild);
        const titleColor = heading => getComputedStyle(heading.querySelector('strong')).color;
        return headings.every(heading => parseFloat(getComputedStyle(heading).paddingTop) > 0
          && getComputedStyle(heading).paddingTop === getComputedStyle(heading).paddingBottom)
          && titleColor(headings[1]) !== titleColor(headings[2]);
      })()`), true)
      assert.deepEqual(await evaluate(`[...${segments}.querySelectorAll('button')].map(button => button.textContent.trim())`), ['PPL 분배', '균등 분배'])
      assert.equal(await evaluate(`${methods}.innerText.includes('운동 분할 방식')`), false)
      assert.deepEqual(await evaluate(`[...${grid}.querySelectorAll('button')].map(button => [button.dataset.weekDay,
        button.querySelector('time').textContent, button.querySelector('strong svg')?.dataset.glyph ?? button.querySelector('strong').textContent, button.children.length])`),
      deloadDates.map((date, index) => [date, date.slice(8), [0, 2, 4].includes(index) ? 'check' : ['수', '목', '금', '토', '일', '월', '화'][index], 2]))
      await evaluate(`${grid}.querySelector('button[aria-pressed=true]').click()`)
      assert.equal(await evaluate(`(${cta}).disabled`), true)
      await split('균등 분배')
      assert.equal(await evaluate(`(${cta}).disabled`), true)
      await evaluate(`${grid}.querySelector('button').click()`)
      assert.equal(await evaluate(`(${cta}).disabled`), false)
      await captureDetail('deload-planning-three-320', 320)

      assert.equal(await select('주 2일 운동'), true)
      assert.deepEqual(await evaluate(`[...${segments}.querySelectorAll('button')].map(button => button.textContent.trim())`), ['전면·후면', '균등 분배', '상체·하체'])
      await split('전면·후면')
      assert.equal(await evaluate(`(${cta}).disabled && !${grid}`), true)
      assert.match(await evaluate(`${methods}.querySelector('[role=status]').innerText`), /분할/)
      await split('상체·하체')
      assert.equal(await evaluate(`${segments}.querySelector('[aria-pressed=true]').textContent`), '상체·하체')
      assert.match(await evaluate(`${methods}.querySelector('[role=status]').innerText`), /분할/)
      assert.equal(await evaluate(`(${cta}).disabled && !${grid}`), true)
      await evaluate(`(${cta}).click()`)
      assert.equal(requests.some(row => row.path === deloadPath + '/preview'), false)
      await captureDetail('deload-planning-unavailable-320', 320)
      await split('균등 분배')
      assert.equal(await evaluate(`!(${cta}).disabled && !!${grid}`), true)
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 1, mobile: width <= 430 })
        assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true)

      }
      await evaluate(`(${cta}).click()`)
      await until(() => evaluate(`[...document.querySelectorAll('h1')].some(node => node.innerText === '디로딩 일정 미리보기')`), 'deload preview')
      assert.equal(await tabsAbsent(), true)
      assert.equal(await evaluate("document.querySelector('.app-shell').dataset.theme"), 'normal')
      await clickBack('방식·요일 선택으로')
      await until(() => evaluate(`!!${dropdown}`), 'back to method selection')
      assert.equal(await tabsAbsent(), true)
      await evaluate(`document.querySelector('button[aria-label="디로딩 상세로"]').click()`)
      await loaded('시작 가능')
      assert.equal(await evaluate(`${navBar}?.checkVisibility() ?? false`), false)

      await backHome()
      assert.equal(await evaluate(`${navBar}?.checkVisibility()`), true)
      await evaluate('history.forward()')
      await loaded('시작 가능')
      assert.equal(await evaluate(`${navBar}?.checkVisibility() ?? false`), false)
      await backHome()
      await evaluate(`${navBar}.querySelector('button[data-tab=settings]').click()`)
      await until(() => evaluate(`!!${navBar}?.querySelector('button[data-tab=settings][aria-current=page]')`), 'settings tab')
      await evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent.startsWith('세트 사이 휴식')).click()`)
      const restEdit = `[...document.querySelectorAll('section[aria-label="세트 사이 휴식"] button')]
        .find(button => button.checkVisibility() && button.textContent.trim() === '편집')`
      await until(() => evaluate(`!!(${restEdit})`), 'rest settings edit button')
      assert.deepEqual(detailsStyle, await actionStyle(restEdit))
      assert.equal(await evaluate(`!!${navBar}`), false, 'the bottom menu belongs to the main screens')
      await clickBack('설정으로')
      await until(() => evaluate(`${navBar}?.checkVisibility()`), 'settings tab restored')
      await evaluate(`${navBar}.querySelector('button[data-tab=routines]').click()`)
      await until(() => evaluate(`document.querySelector('[data-routine-detail][aria-label="${routine.name} 상세"]')?.checkVisibility()`), 'general routine list')
      await evaluate(`document.querySelector('[data-routine-detail][aria-label="${routine.name} 상세"]').click()`)
      await until(() => evaluate(`[...document.querySelectorAll('section[aria-label="루틴 상세"] button')]
        .some(button => button.checkVisibility() && button.textContent.trim() === '편집' && !button.disabled)`), 'general routine edit remains available')
      assert.match(await evaluate(`document.querySelector('section[aria-label="루틴 상세"] [aria-label="주간 일정 배정"]').innerText`), /운동 배정 일정/)
      await clickBack('루틴 목록으로')
      await until(() => evaluate(`${navBar}?.checkVisibility()`), 'routine tab navigation restored')
      await evaluate(`${navBar}.querySelector('button[data-tab=home]').click()`)
      await until(() => evaluate(`!!${navBar}?.querySelector('button[data-tab=home][aria-current=page]')`), 'general home tab')
      const liveDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date())
      const startOn = day => new Date(Date.parse(liveDate) - (day - 1) * 86400000).toISOString().slice(0, 10)
      const clickLabel = label => until(() => evaluate(`(() => {
        const button = [...document.querySelectorAll('button')].find(button => button.checkVisibility() && !button.disabled
          && [button.textContent.trim(), button.ariaLabel, button.querySelector('strong')?.textContent].includes(${JSON.stringify(label)}));
        if (!button) return false;
        button.click();
        return true;
      })()`), label)
      const tab = async value => {
        await evaluate(`${navBar}.querySelector('button[data-tab=${value}]').click()`)
        await until(() => evaluate(`!!${navBar}?.querySelector('button[data-tab=${value}][aria-current=page]')`), value)
      }
      const scheduleEditor = 'form[aria-label="주간 일정 편집"]'
      await tab('routines')
      await clickLabel('주간 일정 편집')
      assert.equal(await evaluate(`!!document.querySelector('${scheduleEditor} fieldset[aria-label="루틴 후보 필터"]')`), true)
      await evaluate(`document.querySelector('${scheduleEditor} button[data-dropdown-label="월요일 루틴"]').click()`)
      await evaluate(`document.querySelector('[role=option][data-value="${routine.id}"]').click()`)
      await clickLabel('일정 저장')
      await until(() => evaluate("document.querySelector('dialog[open]')?.innerText.includes('주간 일정 변경 확인')"), 'general schedule stages a change')
      await clickLabel('취소')
      await clickLabel('루틴으로')
      await clickLabel('버리기')
      await until(() => evaluate(`${navBar}?.checkVisibility() && !document.querySelector('${scheduleEditor}')`), 'general schedule safely discards changes')
      await tab('home')
      const progressCard = 'section[aria-label="디로딩 진행 현황"]'
      const managementCard = 'section[aria-label="디로딩 관리"]'
      const lifecycle = (day, message, kind) => evaluate(`(() => {
        const top = document.querySelector('${progressCard}');
        const gauge = top?.querySelector('[role=img][aria-label^="10일 중"]');
        if (!gauge) return false;
        return gauge.getAttribute('aria-label') === '10일 중 ${day}일'
          && gauge.querySelectorAll('[data-filled]').length === ${day}
          && gauge.querySelectorAll('[data-extension][data-filled]').length === ${Math.max(0, day - 7)}
          && top.querySelector('[data-kind="${kind}"]') && top.innerText.includes(${JSON.stringify(message)});
      })()`)
      const homeWeek = '[aria-label="디로딩 홈"] [aria-label="이번 주 일정"] button[aria-pressed]'
      const routineSchedule = '[aria-label="디로딩 루틴"] [aria-label="루틴 주간 일정"]'
      const routineWeek = routineSchedule + ' button[data-week-day]'
      const readRoutineWeek = () => evaluate(`[...document.querySelectorAll('${routineWeek}')].map(button => {
        const info = button.querySelector('[data-week-info]');
        return { date: button.dataset.weekDay, name: info.title, coffee: !!button.querySelector('[data-rest-icon]'),
          color: getComputedStyle(info.previousElementSibling).color, outline: getComputedStyle(button, '::after').borderColor,
          dot: !!button.querySelector('[data-week-dot]') };
      })`)
      const verifyDeloadWeek = async (expectedDates, todayDate, plan) => {
        const homeLabels = await until(() => evaluate(`(() => {
          const labels = [...document.querySelectorAll('${homeWeek}')].map(button => button.ariaLabel);
          return labels.length && labels;
        })()`), 'deload home schedule')
        assert.deepEqual(homeLabels.map(label => label.slice(0, 10)), expectedDates)
        const planLabel = homeLabels.find(label => label.startsWith(plan.plannedDate))
        assert.ok(planLabel.includes(plan.current.label) && planLabel.endsWith(plan.plannedDate < todayDate ? '확인 불가' : '예정'))
        await tab('routines')
        await until(() => evaluate(`!!document.querySelector('${routineWeek}')?.checkVisibility()`), 'deload routine schedule')
        const viewToggle = await evaluate(`document.querySelector('${routineSchedule} button[aria-label$="일정 보기"]').ariaLabel`)
        if (viewToggle === '가로 일정 보기') await clickLabel(viewToggle)
        const accent = 'rgb(120, 184, 154)', muted = 'rgb(169, 173, 183)', primary = 'rgb(240, 241, 244)'
        const horizontal = await readRoutineWeek()
        assert.deepEqual(horizontal.map(row => row.date), expectedDates)
        const today = horizontal.find(row => row.date === todayDate)
        assert.ok(today.dot && today.color === accent && today.outline === 'rgb(53, 57, 65)')
        assert.ok(horizontal.filter(row => row.date !== todayDate).every(row => !row.dot && row.color === muted))
        await clickLabel('세로 일정 보기')
        const vertical = await readRoutineWeek()
        assert.deepEqual(vertical.map(row => row.date), expectedDates)
        assert.ok(vertical.filter(row => row.date !== todayDate).every(row => row.color === primary))
        assert.equal(vertical.find(row => row.date === todayDate).color, accent)
        assert.ok(vertical.some(row => row.name === '휴식' && row.coffee))
        assert.equal(vertical.find(row => row.date === plan.plannedDate).name, plan.current.label)
        const otherDate = expectedDates.find(date => date !== todayDate && date !== plan.plannedDate)
        const choose = date => evaluate(`document.querySelector('${routineWeek}[data-week-day="${date}"]').click()`)
        await choose(otherDate)
        assert.equal((await readRoutineWeek()).find(row => row.date === todayDate).color, muted)
        await choose(plan.plannedDate)
        const selected = await readRoutineWeek()
        assert.equal(selected.find(row => row.date === otherDate).color, muted)
        assert.equal(selected.find(row => row.date === plan.plannedDate).outline, accent)
        assert.equal(selected.find(row => row.date === todayDate).outline, today.outline)
        await clickLabel('가로 일정 보기')
        const movedDot = (await readRoutineWeek()).find(row => row.dot)
        assert.deepEqual([movedDot.date, movedDot.color], [plan.plannedDate, accent])
        assert.ok(await evaluate(`document.querySelector('[aria-label="요일 필터 해제"]').parentElement.innerText.includes(${JSON.stringify(plan.current.label)})`))
        await clickLabel('요일 필터 해제')
        await tab('home')
      }
      for (const [day, copy] of [
        [3, '권장 기간까지 4일 남았어요.'], [7, '오늘은 권장 기간의 마지막 날이에요.'],
        [8, '권장 기간이 지났어요. 디로딩을 계속할 수 있어요.'], [9, '최대 기간까지 1일 남았어요.'],
        [10, '오늘은 최대 기간의 마지막 날이에요. 오늘 종료 후 자동 완료돼요.'],
      ]) {
        deloadPeriod = periodFixture(startOn(day), { hasActivity: day === 3 })
        await reloadDetail()
        await openFromHome(false)
        await until(() => lifecycle(day, copy, day > 7 ? 'warning' : 'success'), 'day check')
        assert.equal(await tabsAbsent(), true)
        assert.equal(await evaluate(`document.querySelectorAll('section[aria-label="디로딩 상세"] > section').length`), 2)
        if (day === 3) {
          assert.equal(await evaluate(`[...document.querySelector('${managementCard}').querySelectorAll('button')].map(b=>b.disabled).join(',')`), 'false,true,false')
        }
        await clickBack('홈으로')
        await until(() => evaluate(`${navBar}?.checkVisibility()`), 'active home')
        if (day === 3) {
          await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
          await verifyDeloadWeek(datesFrom(deloadPeriod.startDate), liveDate, deloadPeriod.plans[0])
        }
      }
      // Exercise the same UI when the extension begins in December and ends in January.
      const extension = ['2026-12-31', '2027-01-01', '2027-01-02']
      const clock = await send('Page.addScriptToEvaluateOnNewDocument', { source: `{
        const RealDate = Date;
        window.deloadClockTime = '2026-12-30T14:59:00Z';
        window.Date = class extends RealDate {
          constructor(...args) { super(...(args.length ? args : [window.deloadClockTime])); }
        };
      }` })
      deloadPeriod = periodFixture('2026-12-24')
      deloadPeriod.plans[1].plannedDate = extension[1]
      await reloadDetail()
      await tab('routines')
      await clickLabel('주간 일정 편집')
      const editorRows = `${scheduleEditor} button[data-dropdown-label$="요일 루틴"]`
      const pickWednesday = `${scheduleEditor} button[data-dropdown-label="수요일 루틴"]`
      assert.equal(await evaluate(`document.querySelectorAll('${editorRows}').length`), 7)
      await evaluate(`document.querySelector('${pickWednesday}').click()`)
      const draftRoutine = deloadPeriod.plans[0].routineId
      await evaluate(`document.querySelector('${scheduleEditor} [role=option][data-value="${draftRoutine}"]').click()`)
      await evaluate(`window.deloadClockTime = '2026-12-30T15:01:00Z'; window.dispatchEvent(new Event('pageshow'))`)
      await until(() => evaluate("document.body.innerText.includes('편집할 기간이 바뀌었어요.')"), 'midnight protects the open draft')
      assert.equal(await evaluate(`document.querySelector('${pickWednesday}').dataset.value`), draftRoutine)
      assert.equal(await evaluate(`document.querySelector('${scheduleEditor} button[type=submit]').disabled`), true)
      await clickLabel('루틴으로')
      await until(() => evaluate("document.querySelector('dialog[open]')?.innerText.includes('일정 배정 변경을 버릴까요?')"), 'midnight draft discard guard')
      await clickLabel('버리기')
      await clickLabel('주간 일정 편집')
      assert.equal(await evaluate(`document.querySelectorAll('${editorRows}').length`), 3)
      await clickLabel('루틴으로')
      await tab('home')
      await verifyDeloadWeek(extension, extension[0], deloadPeriod.plans[1])
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: clock.identifier })
      deloadPeriod = periodFixture(startOn(2))
      const [pastPlan, movingPlan] = deloadPeriod.plans
      const [, nextDate, openDate, frozenDate] = datesFrom(liveDate)
      const swapPlan = { ...movingPlan, id: '81000000-1111-4222-8333-000000000004', plannedDate: nextDate,
        position: 2, routineId: crypto.randomUUID(), current: { ...movingPlan.current, label: '교환 대상' } }
      const frozenPlan = { ...movingPlan, id: '81000000-1111-4222-8333-000000000005', plannedDate: frozenDate,
        position: 3, routineId: crypto.randomUUID(), current: { ...movingPlan.current, label: '수행 연결' } }
      deloadPeriod.plans.push(swapPlan, frozenPlan)
      deloadPeriod.routines.push(...[swapPlan, frozenPlan].map(plan => ({
        id: plan.routineId, content: plan.current, retained: false, version: '0',
      })))
      deloadPeriod.performedDates = [frozenDate]
      periodSessions = [deloadSession({ deloadPeriodId: deloadPeriod.id, deloadPlanId: frozenPlan.id,
        startedAt: frozenDate + 'T03:00:00Z', workoutDate: frozenDate })]
      await reloadDetail()
      assert.equal(await evaluate(`!document.body.innerText.includes('루틴 보기')`), true)
      await tab('routines')
      const temporaryList = 'section[aria-label="디로딩 루틴"]'
      await until(() => evaluate(`document.querySelector('${temporaryList}')?.checkVisibility()`), 'temporary routines remain accessible')
      await clickBack('임시 하체 상세')
      const scheduleDetail = 'section[aria-label="루틴 상세"] [aria-label="주간 일정 배정"]'
      const dateLabel = date => date.slice(5).replace('-', '.')
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 1, mobile: width <= 430 })
        await captureDetail('deload-temporary-routine-' + width, width)
        assert.deepEqual(await evaluate(`(() => {
          const schedule = document.querySelector('${scheduleDetail}');
          const detail = schedule.closest('section[aria-label="루틴 상세"]');
          const row = schedule.querySelector('ol > li');
          const [number, label, days] = [...row.children].map(element => element.getBoundingClientRect());
          return {
            title: schedule.querySelector('h2').textContent, count: schedule.querySelector('h2 + span')?.textContent,
            fields: [...row.children].map(element => element.textContent.trim()),
            canDelete: detail.innerText.includes('루틴 삭제'), oldMove: detail.innerText.includes('날짜 변경'),
            theme: detail.closest('.app-shell').dataset.theme, aligned: number.right <= label.left && label.right <= days.left,
            fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          };
        })()`), {
          title: 'WEEKLY SCHEDULE', count: '총 1개 일정',
          fields: ['01', `${dateLabel(deloadPeriod.startDate)} ~ ${dateLabel(deloadPeriod.maximumEndDate)}`,
            new Intl.DateTimeFormat('ko-KR', { weekday: 'short', timeZone: 'UTC' }).format(new Date(liveDate))],
          canDelete: true, oldMove: false, theme: 'deload', aligned: true, fits: true,
        }, 'temporary detail layout at ' + width)
      }
      await clickBack('이전으로')
      const weekday = date => new Intl.DateTimeFormat('ko-KR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(date))
      const slotTrigger = date => `${scheduleEditor} button[data-dropdown-label="${weekday(date)} 루틴"]`
      const submitAssignment = async (date, selected) => {
        await clickLabel('주간 일정 편집')
        for (const locked of [pastPlan.plannedDate, frozenDate]) {
          assert.equal(await evaluate(`document.querySelector('${slotTrigger(locked)}').disabled`), true)
        }
        await evaluate(`document.querySelector('${slotTrigger(date)}').click()`)
        await evaluate(`document.querySelector('[role=option][data-value="${selected}"]').click()`)
        await clickLabel('일정 저장')
        await clickLabel('저장')
        await until(() => evaluate(`document.querySelector('${temporaryList}')?.checkVisibility() && !document.querySelector('${scheduleEditor}')`), 'saved assignment returns to temporary routines')
      }
      await submitAssignment(openDate, movingPlan.routineId)
      await submitAssignment(nextDate, movingPlan.routineId)
      assert.deepEqual(scheduleWrites, [
        [{ date: openDate, routineId: movingPlan.routineId }],
        [{ date: nextDate, routineId: movingPlan.routineId }],
      ])
      assert.equal(deloadPeriod.plans.filter(row => row.routineId === movingPlan.routineId).length, 3)
      assert.ok(deloadPeriod.routines.some(row => row.id === swapPlan.routineId))
      await tab('home')
      deloadPeriod = periodFixture(liveDate)
      deloadPeriod.routines[0].content = { ...deloadPeriod.routines[0].content, tag: 'UPPER' }
      periodSessions = []
      await reloadDetail()
      await tab('history')
      await tab('settings')
      const themeIcons = selector => evaluate(`(() => {
        const parent = document.querySelector(${JSON.stringify(selector)});
        const icons = [...parent.querySelectorAll('span[class*="iconBox"], span[class*="icon"]')].filter(element => element.querySelector(':scope > svg'));
        const swatch = document.createElement('span');
        swatch.style.color = 'var(--accent-icon)';
        parent.append(swatch);
        const color = getComputedStyle(swatch).color;
        swatch.remove();
        return [document.querySelector('.app-shell').dataset.theme, icons.length > 0 && icons.every(icon => getComputedStyle(icon).color === color)];
      })()`)
      assert.deepEqual(await themeIcons('[aria-label="앱 관리"]'), ['deload', true])
      await clickLabel('내 계정')
      await until(() => evaluate(`document.querySelector('[aria-label="계정 설정"]')?.checkVisibility()`), 'deload account settings')
      assert.deepEqual(await themeIcons('[aria-label="계정 설정"]'), ['deload', true])
      assert.equal(await evaluate(`!!${navBar}`), false, 'account settings hide the bottom menu')
      await clickBack('설정으로')
      await tab('home')
      const activeHome = 'section[aria-label="디로딩 홈"]'
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 1, mobile: width <= 430 })
        assert.equal(await evaluate(`(() => {
          const card = document.querySelector('${activeHome} [aria-label="오늘의 루틴"]');
          const [title, tag, date] = card.firstElementChild.children;
          const rect = node => node.getBoundingClientRect();
          return title.textContent === "TODAY'S ROUTINE" && tag.textContent === 'UPPER' &&
            rect(title).right <= rect(tag).left && rect(tag).right <= rect(date).left &&
            rect(date).right <= rect(card).right && rect(card.querySelector('h2')).top >= rect(tag).bottom;
        })()`), true, 'today routine tag and date fit at ' + width)
      }
      const alignments = () => evaluate(`(() => {
        const week = document.querySelector('${activeHome} section[aria-label="이번 주 일정"]');
        const box = [...week.children].at(-1);
        const all = [...document.querySelectorAll('${activeHome} section[aria-label="최근 운동"] button')].find(b => b.textContent.trim() === '전체 보기');
        const rect = el => el.getBoundingClientRect();
        const center = el => rect(el).top + rect(el).height / 2;
        const style = getComputedStyle(box);
        return { appearance: ['backgroundColor','border','borderRadius','fontSize','fontWeight','padding','textAlign'].map(key => style[key]).concat(rect(box).height),
          chevron: !!box.querySelector('svg'), centered: Math.abs(center(all) - center(all.querySelector('svg'))) < 1
            && (!box.querySelector('svg') || Math.abs(center(box) - center(box.querySelector('svg'))) < 1) };
      })()`)
      const workoutDay = await alignments()
      await evaluate(`document.querySelector('${activeHome} section[aria-label="이번 주 일정"] button[aria-label^="${datesFrom(liveDate)[2]}"]').click()`)
      const restDay = await alignments()
      assert.deepEqual(restDay.appearance, workoutDay.appearance)
      assert.deepEqual([workoutDay.chevron, restDay.chevron, workoutDay.centered, restDay.centered], [true, false, true, true])
      const shellTheme = () => evaluate("document.querySelector('.app-shell').dataset.theme")
      const homeActions = () => evaluate(`(() => {
        const toggle = [...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.trim() === '보기 전환');
        const header = toggle.closest('header');
        const dot = toggle.querySelector('[data-status-dot]');
        const all = [...document.querySelectorAll('section[aria-label="최근 운동"] button')]
          .find(b => b.checkVisibility() && b.textContent.trim() === '전체 보기');
        const label = all.querySelector('[data-compact-label]');
        const text = document.createRange();
        text.selectNode(label.firstChild);
        const toggleText = document.createRange();
        toggleText.selectNode(dot.nextSibling);
        const svg = label.querySelector('svg');
        const surface = all.querySelector('[data-compact-surface]');
        const coordinates = item => { const r = item.getBoundingClientRect(); return [r.left, r.top + scrollY, r.width, r.height]; };
        const center = rect => rect.top + rect.height / 2;
        const surfaceRect = surface.getBoundingClientRect();
        const labelRect = label.getBoundingClientRect();
        const dotStyle = getComputedStyle(dot);
        const token = getComputedStyle(toggle).getPropertyValue(toggle.ariaPressed === 'true' ? '--deload-accent' : '--text-muted');
        const swatch = document.createElement('span');
        swatch.style.color = token;
        toggle.append(swatch);
        const tokenColor = getComputedStyle(swatch).color;
        swatch.remove();
        return {
          positions: [header.querySelector('img'), header.querySelector('button[aria-label^="디로딩 상세"]'), toggle, dot, toggleText].map(coordinates),
          dot: [dot.dataset.statusDot, dotStyle.backgroundColor === tokenColor, dotStyle.width, dotStyle.height,
            Math.abs(center(dot.getBoundingClientRect()) - center(dot.parentElement.getBoundingClientRect())) < 1],
          all: [all.classList.contains('outline'), surfaceRect.height, getComputedStyle(label).fontSize, getComputedStyle(label).lineHeight,
            svg.getAttribute('viewBox'), svg.getBoundingClientRect().width, getComputedStyle(label).gap,
            Math.abs(center(text.getBoundingClientRect()) - center(svg.getBoundingClientRect())) <= 1,
            Math.abs((labelRect.left - surfaceRect.left) - (surfaceRect.right - labelRect.right)) <= 1],
          fits: document.documentElement.scrollWidth <= document.documentElement.clientWidth
            && header.querySelector('img').getBoundingClientRect().right <= header.querySelector('button[aria-label^="디로딩 상세"]').getBoundingClientRect().left
            && toggle.querySelector('[data-compact-surface]').getBoundingClientRect().right <= header.getBoundingClientRect().right + 1,
        };
      })()`)
      const notice = 'section[aria-label="일반 보기 안내"]'
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 1, mobile: width <= 430 })
        const deload = await homeActions()
        assert.deepEqual(deload.dot, ['neutral', true, '8px', '8px', true], 'deload view indicator at ' + width)
        assert.deepEqual([deload.all[0], deload.all[1], ...deload.all.slice(4)], [true, 30, '7 0 10 24', 5, '5px', true, true], 'recent workouts alignment at ' + width)
        assert.equal(deload.fits, true)
        await clickLabel('보기 전환')
        await until(() => evaluate(`document.querySelector('${notice}')?.checkVisibility()`), 'read-only home notice')
        const general = await homeActions()
        assert.equal(await shellTheme(), 'normal')
        assert.deepEqual(general.positions, deload.positions)
        assert.deepEqual(general.dot, ['deload', true, '8px', '8px', true], 'general view indicator at ' + width)
        assert.deepEqual(general.all, deload.all)
        assert.equal(general.fits, true)
        await captureDetail('deload-home-general-' + width, width)
        await clickLabel('보기 전환')
        await until(() => evaluate(`document.querySelector('${activeHome}')?.checkVisibility()`), 'deload home restored')
      }
      await clickLabel('보기 전환')
      await until(() => evaluate(`document.querySelector('${notice}')?.checkVisibility()`), 'read-only home notice')
      await tab('routines')
      await until(() => evaluate(`[...document.querySelectorAll('${notice}')].some(el => el.checkVisibility())`), 'read-only routine notice')
      await evaluate(`document.querySelector('[data-routine-detail][aria-label="${routine.name} 상세"]').click()`)
      await until(() => evaluate(`document.querySelector('section[aria-label="루틴 상세"] header')?.innerText.includes('보기 전용')`), 'read-only routine header')
      assert.equal(await shellTheme(), 'normal')
      assert.equal(await evaluate(`[...document.querySelectorAll('${notice}')].some(el => el.checkVisibility())`), false)
      assert.doesNotMatch(await evaluate(`document.querySelector('section[aria-label="루틴 상세"]').innerText`), /편집|루틴 삭제/)
      await clickBack('루틴 목록으로')
      await until(() => evaluate(`${navBar}?.checkVisibility()`), 'read-only routine root')
      await tab('history')
      await until(() => evaluate(`[...document.querySelectorAll('${notice}')].some(el => el.checkVisibility())`), 'read-only record notice')
      await clickBack('운동 현황')
      await until(() => evaluate("document.querySelector('.activity-trend-canvas svg')?.checkVisibility()"), 'general activity uses the common graph')
      assert.equal(await shellTheme(), 'normal')
      assert.equal(await evaluate(`!!${navBar}`), false, 'record sub screens hide the bottom menu')
      assert.equal(await evaluate(`(() => {
        const screen = document.querySelector('section[aria-label="운동 기록·분석"]');
        return !screen.querySelector('[data-deload-band], [aria-label="운동량 추이의 디로딩 기간"]')
          && screen.querySelector('header')?.innerText.includes('보기 전용');
      })()`), true)
      await clickBack('기록으로')
      await until(() => evaluate(`${navBar}?.checkVisibility()`), 'read-only record root')
      await tab('home')
      await openFromHome(false)
      await until(() => lifecycle(1, '권장 기간까지 6일 남았어요.', 'success'), 'first day')
      assert.equal(await shellTheme(), 'deload')
      for (const width of [320, 393, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 1, mobile: width <= 430 })
        assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'), true)
        assert.equal(await evaluate(`(() => {
          const top = document.querySelector('${progressCard}');
          const heading = top.querySelector('h2').parentElement;
          const tag = heading.querySelector('[data-kind]');
          const row = document.querySelector('${managementCard} button');
          return Math.abs(heading.getBoundingClientRect().right - tag.getBoundingClientRect().right) < 1
            && row.children[0].getBoundingClientRect().right < row.children[1].getBoundingClientRect().left
            && row.children[1].getBoundingClientRect().right < row.lastElementChild.getBoundingClientRect().left;
        })()`), true)
        await captureDetail('deload-progress-' + width, width)
      }
      await clickLabel('운동 방식 다시 선택')
      await until(() => evaluate(`!!${methods}`), 'method re-selection options')
      assert.equal(await shellTheme(), 'deload')
      assert.equal(await select('주 2일 운동'), true)
      await clickLabel('이 일정으로 미리보기')
      await until(() => evaluate(`document.body.innerText.includes('디로딩 일정 미리보기')`), 'method preview')
      assert.equal(await tabsAbsent(), true)
      assert.equal(await evaluate(`(() => {
        const draft = document.querySelector('section[aria-label="디로딩 상세"]');
        const selectedDay = draft.querySelector('[data-week-grid] [aria-pressed=true]');
        const row = draft.querySelector('[data-order-row][data-expanded]');
        const marker = selectedDay.querySelector('[data-week-info]');
        const date = row.querySelector('time');
        const arrow = row.querySelector('h4').parentElement.nextElementSibling.querySelector('svg');
        return draft.closest('.app-shell').dataset.theme === 'deload' && selectedDay.dataset.weekDay === date.dateTime
          && getComputedStyle(marker).color === getComputedStyle(draft).getPropertyValue('--status-done').trim().replace(/^#(.{2})(.{2})(.{2})$/, (_, r, g, b) => 'rgb(' + [r,g,b].map(value => Number.parseInt(value, 16)).join(', ') + ')')
          && getComputedStyle(arrow).color === getComputedStyle(date).color
          && getComputedStyle(row).borderTopColor === getComputedStyle(date).color;
      })()`), true)
      await clickBack('방식·요일 선택으로')
      await until(() => evaluate(`!!${methods}`), 'back from method preview')
      await clickBack('디로딩 상세로')
      assert.equal(deloadPeriod.version, '0')
      await clickBack('홈으로')
      await until(() => evaluate(`document.querySelector('${notice}')?.checkVisibility()`), 'general view restored from deload detail')
      assert.equal(await shellTheme(), 'normal')
      assert.equal((await homeActions()).dot[0], 'deload')
      await clickLabel('보기 전환')
      await openFromHome(false)
      await until(() => lifecycle(1, '권장 기간까지 6일 남았어요.', 'success'), 'deload view opens the same active detail')
      assert.equal(await shellTheme(), 'deload')
      await clickLabel('운동 방식 다시 선택')
      await clickLabel('이 일정으로 미리보기')
      await clickLabel('변경 적용')
      await until(() => lifecycle(1, '권장 기간까지 6일 남았어요.', 'success'), 'method applied, original period retained')
      assert.equal(deloadPeriod.currentMethod, 'REST')
      await clickLabel('디로딩 취소')
      await until(() => evaluate(`document.querySelector('dialog[open]')?.innerText.includes('디로딩을 취소하시겠어요?')`), 'cancel confirmation')
      await clickLabel('돌아가기')
      await until(() => evaluate(`!document.querySelector('dialog[open]')`), 'cancel dismissed')
      await clickLabel('디로딩 완료')
      await until(() => evaluate(`document.querySelector('dialog[open]')?.innerText.includes('디로딩을 완료하시겠어요?')`), 'complete confirmation')
      await clickLabel('완료')
      await until(() => lifecycle(1, '디로딩이 완료되었어요.', 'success'), 'same detail converted to completed')
      assert.equal(await tabsAbsent(), true)
      assert.equal(await shellTheme(), 'deload')
      await captureDetail('deload-completed-1280', 1280)
      await clickBack('홈으로')
      await until(() => evaluate(`${navBar}?.checkVisibility() && document.body.innerText.includes('오늘은 쉬어가는 날')`), 'completed home')
      assert.equal(await evaluate(`[...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.trim() === '일반 복귀')?.querySelector('[data-status-dot]') === null`), true)
      await clickLabel('디로딩 상세 · 디로딩 완료')
      await until(() => lifecycle(1, '디로딩이 완료되었어요.', 'success'), 'completed detail reopened')
      assert.equal(await shellTheme(), 'deload')
      await clickLabel('일반 모드로 복귀')
      await until(() => evaluate(`document.querySelector('.app-shell').dataset.theme === 'normal' &&
        ${navBar}?.checkVisibility() && !document.querySelector('[aria-label="디로딩 관리"]') &&
        document.body.innerText.includes('오늘은 쉬어가는 날')`), 'manual return opens general home directly')
      await evaluate('history.back()')
      await until(() => evaluate(`${navBar}?.checkVisibility() && !document.querySelector('[aria-label="디로딩 관리"]')`), 'browser back stays clear of the completed detail')
      await openFromHome(false)
      for (const [account, width] of [['일반', 320], ['developer', 393], ['demo', 1280]]) {
        const ordinary = account === '일반'
        deloadEligibility.eligibility = eligibilityFixture(deloadToday, {
          eligible: false, recentActual: false, afterPreviousCompletion: false,
          reasons: ordinary ? ['RECENT_GENERAL_ACTIVITY_REQUIRED', 'POST_COMPLETION_ACTIVITY_REQUIRED', 'DELOAD_COMPLETED_TODAY']
            : ['DELOAD_COMPLETED_TODAY'],
        })
        deloadAnalysis = analysisFixture(ordinary ? undefined : { displayWeeks: { numerator: '6', denominator: '1' } })
        await send('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 1, mobile: width <= 430 })
        await reloadDetail()
        const returned = await loaded('시작 불가')
        assert.match(returned.text, ordinary ? /0 \/ 8주/ : /6 \/ 8주/)
        await checkCompletedEligibility(evaluate, width)
        await captureDetail('deload-completed-eligibility-' + width, width)
      }
      await clickBack('홈으로')
      await until(() => evaluate(`document.querySelector('.app-shell').dataset.theme === 'normal' && document.body.innerText.includes('오늘은 쉬어가는 날')`), 'manual return keeps the rest card')
      assert.equal(await evaluate("!!document.querySelector('dialog[open]')"), false)
      await reloadDetail()
      await until(() => evaluate(`document.body.innerText.includes('오늘은 쉬어가는 날')`), 'server-backed rest card restored')
      assert.equal(await evaluate(`document.body.innerText.includes('오늘만 다른 루틴 선택')`), true)
      await clickLabel('오늘만 다른 루틴 선택')
      await evaluate(`document.querySelector('[aria-label="루틴 일정 필터"] button').click()`)
      await clickLabel(routine.name)
      await until(() => evaluate(`document.querySelector('[aria-label="오늘의 루틴"] h2')?.textContent === ${JSON.stringify(routine.name)} &&
        !!document.querySelector('[aria-label="오늘의 루틴"] ol') &&
        !!document.querySelector('button[data-click-action=start]:enabled')`), 'explicit routine selection shows its plan and offers START')
      assert.match(await evaluate(`document.querySelector('button[aria-current=date]')?.ariaLabel`), /휴식/)
      await tab('routines')
      await clickLabel(routine.name + ' 상세')
      await until(() => evaluate(`[...document.querySelectorAll('section[aria-label="루틴 상세"] button')]
        .some(button => button.checkVisibility() && button.textContent.trim() === '편집' && !button.disabled)`), 'routine editing opens after manual return')
      await clickBack('루틴 목록으로')
      await tab('home')
      deloadPeriod = null
      await reloadDetail()
      await until(() => evaluate(`document.querySelector('.app-shell')?.dataset.theme === 'normal' &&
        !document.body.innerText.includes('오늘까지 휴식을 권장해요.')`), 'next-day current response restores ordinary home')
      await tab('settings')
      assert.deepEqual(await themeIcons('[aria-label="앱 관리"]'), ['normal', true])
      await clickLabel('내 계정')
      await until(() => evaluate(`document.querySelector('[aria-label="계정 설정"]')?.checkVisibility()`), 'general account settings')
      assert.deepEqual(await themeIcons('[aria-label="계정 설정"]'), ['normal', true])

      return
    }

    if (mode === 'modal-frames') {
      const click = label => until(() => evaluate(`(() => {
        const trigger = [...document.querySelectorAll('button')].find(b => b.checkVisibility() && !b.disabled &&
          [b.textContent.trim(), b.ariaLabel, b.querySelector('strong')?.textContent].includes(${JSON.stringify(label)}));
        if (!trigger) return false;
        trigger.focus();
        window.f76Trigger = trigger;
        window.f76Scroll = scrollY;
        trigger.click();
        return true;
      })()`), label)
      const closedWithFocus = async (target = 'window.f76Trigger') => {
        await until(() => evaluate("!document.querySelector('dialog[open]') && !history.state.overloadNavigation.values.__dialog"), 'modal closed and dialog history cleared')
        assert.ok(await evaluate('Math.abs(scrollY - window.f76Scroll) <= 1'), 'closing the dialog preserves scroll')
        await until(() => evaluate(`document.activeElement === ${target}`), 'modal trigger focus restored')
      }
      const close = async (useBack, target) => {
        await until(() => evaluate('!!history.state.overloadNavigation.values.__dialog'), 'modal history')
        if (useBack) await evaluate('history.back()')
        else {
          await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
          await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 })
        }
        await closedWithFocus(target)
      }
      const samples = () => until(() => evaluate('window.f76Frames?.length >= 5 && window.f76Frames'), 'five opening samples')
      const sampleSource = `(() => {
        const show = HTMLDialogElement.prototype.showModal;
        window.f76Opens = 0;
        HTMLDialogElement.prototype.showModal = function() {
          const result = show.call(this);
          window.f76Opens++;
          const frames = window.f76Frames = [];
          const box = el => { if (!el) return null; const { x, y, width, height } = el.getBoundingClientRect(); return [x,y,width,height] };
          const capture = phase => {
            const list = this.querySelector('[role=group]'), selection = this.querySelector('[data-wheel-selection]');
            const option = list?.querySelector('[aria-pressed=true]');
            const backdrop = getComputedStyle(this, '::backdrop');
            const middle = el => el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2;
            frames.push({ phase, visible: this.open, active: this.contains(document.activeElement), y: scrollY,
              outer: box(this), title: box(this.querySelector('h2')), buttons: [...this.querySelectorAll('button')].filter(b => !list?.contains(b)).map(box),
              description: [...this.querySelectorAll('p')].map(p => [p.textContent, box(p)]), backdrop: [backdrop.backgroundColor, backdrop.backdropFilter],
              opacity: getComputedStyle(this).opacity, animation: getComputedStyle(this).animationName,
              wheelOffset: option && selection ? Math.round(middle(option) - middle(selection)) : null });
          };
          capture('open');
          const frame = () => {
            capture('frame');
            if (frames.length < 5) requestAnimationFrame(frame);
          };
          requestAnimationFrame(frame);
          return result;
        };
      })()`
      const readGate = `(() => {
        const get = IDBObjectStore.prototype.get;
        window.f76Release = null;
        IDBObjectStore.prototype.get = function(...args) {
          const req = get.apply(this, args);
          if (this.name === 'startAttempts') req.addEventListener('success', event => {
            event.stopImmediatePropagation();
            window.f76Release = () => {
              IDBObjectStore.prototype.get = get;
              req.dispatchEvent(new Event('success'));
            };
          }, { capture: true, once: true });
          return req;
        };
      })()`
      await nav()
      await ready()
      await openSettings()
      await evaluate(sampleSource)
      const observations = []
      for (const width of [320, 375, 393, 430, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 1, mobile: width < 500 })
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: width === 375 ? 'reduce' : 'no-preference' }] })
        await evaluate(readGate)
        const beforeLogout = await evaluate('window.f76Opens')
        await evaluate('window.f76Frames = []')
        await click('로그아웃')
        await until(() => evaluate('!!window.f76Release'), 'logout storage check in progress')
        const openedDuringRead = await evaluate('window.f76Opens !== ' + beforeLogout)
        if (openedDuringRead) await samples()
        await evaluate('window.f76Release()')
        await until(() => evaluate(`!![...document.querySelectorAll('dialog[open] button')].find(b => b.textContent.trim() === '로그아웃')`), 'ready logout confirmation')
        const logout = await samples()
        observations.push({ width, type: 'logout', openedDuringRead, opens: await evaluate('window.f76Opens') - beforeLogout, frames: logout })
        await close(width === 375)
        await click('세트 사이 휴식')
        await click('편집')
        const beforeWheel = await evaluate('window.f76Opens')
        await evaluate('window.f76Frames = []')
        await click('1~5회 휴식 (초)')
        const wheel = await samples()
        observations.push({ width, type: 'wheel', opens: await evaluate('window.f76Opens') - beforeWheel, frames: wheel })
        await close(false)
        await click('설정으로')
        await openSettings()
      }
      await evaluate(readGate)
      await click('로그아웃')
      await until(() => evaluate('!!window.f76Release'), 'logout storage gate before changing screens')
      const beforeLeaving = await evaluate('window.f76Opens')
      await click('세트 사이 휴식')
      await until(() => evaluate(`!!document.querySelector('section[aria-label="세트 사이 휴식"]:not([hidden])')`), 'left logout origin')
      await evaluate('window.f76Release()')
      await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))')
      assert.equal(await evaluate('window.f76Opens'), beforeLeaving, 'a late storage response cannot open a modal on the next screen')
      await click('설정으로')
      await openSettings()

      await idbRequest('startAttempts', 'put', { ...scope, request: start, requestJson: JSON.stringify(start) })
      const beforeProtected = await evaluate('window.f76Opens')
      await evaluate('window.f76Frames = []')
      await click('로그아웃')
      const protectedLogout = await samples()
      assert.equal(protectedLogout[1].buttons.length, 4, 'pending workout options are ready at the first frame')
      observations.push({ width: 1280, type: 'protected-logout', opens: await evaluate('window.f76Opens') - beforeProtected, frames: protectedLogout })
      await close(false)
      await idbRequest('startAttempts', 'delete', key)
      await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 530, deviceScaleFactor: 1, mobile: false })
      await click('전체 운동 데이터 초기화')
      const resetPage = 'section[aria-label="전체 운동 데이터 초기화"]:not([hidden])'
      await until(() => evaluate(`!!document.querySelector('${resetPage}')`), 'reset detail')
      await evaluate("window.scrollTo({top: document.scrollingElement.scrollHeight, behavior: 'instant'})")
      await until(() => evaluate('scrollY > 0'), 'reset page scrolled to its action')
      const settingsRead = api + 'workout-settings'
      const openResetConfirmation = async (focusElsewhere = false) => {
        await evaluate('window.f76Frames = []')
        const from = requests.length
        const releaseRead = hold('GET ' + settingsRead)
        try {
          await click('전체 운동 데이터 초기화')
          await until(() => requests.slice(from).some(r => r.path === settingsRead && r.method === 'GET'), 'reset settings request')
          await until(() => evaluate('window.f76Trigger.disabled && !document.querySelector("dialog[open]")'), 'reset trigger locked while settings are read')
          if (focusElsewhere) assert.ok(await evaluate(`(() => {
            const heading = document.querySelector('${resetPage} h1');
            heading.focus({ preventScroll: true });
            return document.activeElement === heading;
          })()`), 'focus can move elsewhere before confirmation is shown')
        } finally { releaseRead() }
        const frames = await samples()
        assert.ok(await evaluate('window.f76Trigger.isConnected && window.f76Trigger.disabled'), 'confirmation keeps its original trigger locked')
        return frames
      }
      const beforeConfirm = await evaluate('window.f76Opens')
      observations.push({ width: 1280, type: 'action-confirm', frames: await openResetConfirmation(), opens: await evaluate('window.f76Opens') - beforeConfirm })
      assert.ok(await evaluate('window.f76Scroll > 0'), 'restoration is tested away from the top')
      for (const { width, type, openedDuringRead, frames, opens } of observations) {
        t.diagnostic(JSON.stringify({ width, type, opens, openedDuringRead,
          outer: frames.map(f => f.outer), wheel: frames.map(f => f.wheelOffset), buttons: frames.map(f => f.buttons.length) }))
      }
      for (const { width, type, openedDuringRead, frames, opens } of observations) {
        assert.ok(!openedDuringRead, `logout content is ready before showing at ${width}px`)
        assert.equal(opens, 1, `${type} opens once at ${width}px`)
        const first = frames[1]
        assert.equal(first.opacity, '1')
        assert.equal(first.animation, 'none')
        for (const frame of frames.slice(2)) {
          assert.deepEqual({ ...frame, phase: first.phase }, first, `${type} initial geometry at ${width}px`)
        }
        if (type === 'wheel') assert.ok(Math.abs(first.wheelOffset) <= 1, `seed centered before the first wheel frame at ${width}px`)
      }
      try {
        await close(true)
        assert.ok(await evaluate('!window.f76Trigger.disabled'), 'restored trigger is actionable')
        await openResetConfirmation()
        await until(() => evaluate('!!history.state.overloadNavigation.values.__dialog'), 'reset dialog history')
        await evaluate(`Array.from(document.querySelectorAll('dialog[open] button')).find(button => button.textContent === '취소').click()`)
        await closedWithFocus()
        await openResetConfirmation(true)
        await close(false, `document.querySelector('${resetPage} h1')`)
      }
      finally {
        const actions = [api + 'account/workout-reset', api + 'auth/logout']
        assert.deepEqual(requests.filter(r => r.method === 'POST' && actions.includes(r.path)), [], 'closing confirmations submits neither action')
      }
      return
    }

    if (mode === 'data-removal') {
      const cases = [
        { title: '전체 운동 데이터 초기화', intro: '운동 데이터 초기화', description: '가입 초기 운동 상태로 돌아가요.',
          question: '전체 운동 데이터를 초기화할까요?', proofPath: api + 'auth/reauth/email/contact',
          items: ['루틴 및 주간 일정', '전체 운동 기록과 진행 중인 운동', '승인 중량과 성장 기록', '기구 세팅 메모', '아직 저장하지 않은 운동과 그 밖의 데이터'],
          warning: '삭제된 운동 기록은 복구할 수 없어요.' },
        { title: '회원 탈퇴', intro: 'Overload 회원 탈퇴', description: '계정과 운동 데이터가 모두 삭제돼요.',
          question: '회원 탈퇴할까요?', proofPath: api + 'workout-settings',
          items: ['Overload 계정과 로그인 정보', '전체 루틴과 주간 일정', '전체 운동 기록과 진행 중인 운동', '승인 중량과 성장 기록', '기구 세팅 메모와 개인 운동 설정', '아직 저장하지 않은 운동'],
          warning: '모든 기기에서 로그아웃되며 삭제된 계정과 운동 기록은 복구할 수 없어요.' },
      ]
      const click = (label, root = 'main') => until(() => evaluate(`(() => {
        const b = [...document.querySelectorAll(${JSON.stringify(root + ' button')})].find(el => el.checkVisibility() && !el.disabled &&
          [el.textContent.trim(), el.ariaLabel, el.querySelector('strong')?.textContent].includes(${JSON.stringify(label)}))
        if (!b) return false
        b.click()
        return true
      })()`), label)
      const backupStyles = new Map()
      await nav()
      await ready()
      await openSettings()
      for (const { title, intro, description, items, warning, question, proofPath } of cases) {
        await click(title)
        const page = `section[aria-label="${title}"]:not([hidden])`
        await until(() => evaluate(`!!document.querySelector('${page}')`), title)
        for (const width of [320, 375, 393, 430, 1280]) {
          await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: width < 500 })
          const layout = await evaluate(`(() => {
            const page = document.querySelector('${page}'), list = page.querySelector('ul[aria-label="삭제되는 데이터"]');
            const rows = [...list.children], icons = rows.map(row => row.querySelector('svg'));
            const scope = list.closest('.app-card'), warning = scope.lastElementChild, backup = page.querySelector('[aria-label="루틴 보관"]');
            const listHeading = list.previousElementSibling, warningIcon = warning.querySelector('svg');
            const cards = [...page.querySelectorAll(':scope > .app-card')];
            const link = backup.querySelector('button'), action = page.querySelector(':scope > button.destructive-action');
            const css = (node, names) => names.map(name => getComputedStyle(node)[name]);
            const style = getComputedStyle(warning), bounds = action.getBoundingClientRect();
            const copy = cards.flatMap(card => [...card.querySelectorAll('h2, h3, p, li')]);
            const splitWords = copy.flatMap(el => {
              const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), broken = [];
              for (let node = walker.nextNode(); node; node = walker.nextNode()) {
                for (const word of node.textContent.matchAll(/\\S+/gu)) {
                  if (!/[가-힣]/u.test(word[0])) continue;
                  const range = document.createRange();
                  range.setStart(node, word.index);
                  range.setEnd(node, word.index + word[0].length);
                  if (new Set([...range.getClientRects()].map(rect => rect.top)).size > 1) broken.push(word[0]);
                }
              }
              return broken;
            });
            return { items: rows.map(row => row.textContent), warning: warning.textContent,
              intro: scope.querySelector('h2').textContent, description: scope.querySelector('p').textContent,
              dividers: [getComputedStyle(list.parentElement).borderTopWidth, style.borderTopWidth],
              dangerColors: [listHeading, listHeading.querySelector('svg'), warningIcon].map(node => getComputedStyle(node).color),
              itemColors: rows.map(row => getComputedStyle(row.querySelector('span')).color),
              warningIcon: warningIcon.querySelector('path').getAttribute('d'),
              cards: cards.map(card => [...card.querySelectorAll('h2')].map(node => node.textContent)),
              padding: cards.every(card => getComputedStyle(card).paddingTop === getComputedStyle(card).paddingBottom),
              rowsUndivided: rows.every(row => getComputedStyle(row).borderTopWidth === '0px'),
              tabs: !!document.querySelector('nav[aria-label="기본 탐색"]'),
              icons: icons.map(svg => [svg.getBoundingClientRect().width, svg.getBoundingClientRect().height, svg.ariaHidden]),
              distinctIcons: new Set(icons.map(svg => svg.innerHTML)).size, aligned: icons.every(svg => svg.getBoundingClientRect().x === icons[0].getBoundingClientRect().x),
              notice: style.color === style.getPropertyValue('--status-danger-text').trim() || style.color === 'rgb(240, 183, 191)',
              transparent: style.backgroundColor === 'rgba(0, 0, 0, 0)',
              copy: backup.innerText,
              exportIcons: [backup.querySelector('h2 path'), link.querySelector('path')].map(path => path.getAttribute('d')),
              splitWords, wrapStyles: copy.every(el => getComputedStyle(el).wordBreak === 'keep-all' && getComputedStyle(el).overflowWrap === 'break-word'),
              backup: [css(backup, ['backgroundColor', 'borderColor', 'borderRadius', 'padding', 'rowGap']),
                css(backup.querySelector('h2'), ['fontSize', 'fontWeight', 'textAlign']), css(backup.querySelector('p'), ['fontSize', 'lineHeight']),
                css(link, ['height', 'backgroundColor', 'borderRadius', 'color'])],
              action: [action.textContent, getComputedStyle(action).position, bounds.top >= backup.getBoundingClientRect().bottom, bounds.height,
                getComputedStyle(action).backgroundColor, getComputedStyle(action).borderTopColor],
              fits: document.documentElement.scrollWidth <= innerWidth && copy.every(el => el.scrollWidth <= el.clientWidth),
            }
          })()`)
          assert.deepEqual(layout.items, items)
          assert.equal(layout.warning, warning)
          // The bottom tabs belong to the first screen of each tab only.
          assert.deepEqual([layout.intro, layout.description, layout.tabs], [intro, description, false])
          assert.deepEqual(layout.dividers, ['1px', '1px'])
          assert.equal(layout.distinctIcons, items.length)
          assert.ok(layout.dangerColors.every(color => color === 'rgb(240, 100, 115)'))
          assert.ok(layout.itemColors.every(color => color === 'rgb(240, 241, 244)'))
          assert.match(layout.warningIcon, /^M22 12a10/)
          for (const icon of layout.exportIcons) assert.match(icon, /^M12 15V3/)
          assert.deepEqual(layout.splitWords, [], `${title} Korean word breaks at ${width}px`)
          assert.ok(layout.icons.every(icon => icon.join(',') === '16,16,true') && layout.aligned && layout.notice && layout.transparent
            && layout.wrapStyles && layout.rowsUndivided && layout.padding && layout.fits, `${title} at ${width}px`)
          assert.deepEqual(layout.action, [title, 'static', true, 48, 'rgb(168, 49, 67)', 'rgb(168, 49, 67)'])
          if (title === cases[0].title) {
            assert.deepEqual(layout.cards, [[intro], ['기본값으로 돌아가는 설정', '유지되는 정보'], ['루틴 보관']])
            assert.match(layout.copy, /선택한 기구 세팅 메모/)
            backupStyles.set(width, layout.backup)
          } else {
            assert.deepEqual(layout.cards, [[intro], ['루틴 보관']])
            assert.match(layout.copy, /Google로 다시 가입해도 새 계정[\s\S]*루틴만 가져올 수 있으며[\s\S]*기구 세팅 메모는 가져올 수 없어요/)
            assert.deepEqual(layout.backup, backupStyles.get(width))
          }
        }
        await click('루틴 내보내기', page)
        await until(() => evaluate(`!!document.querySelector('section[aria-label="루틴 내보내기"]:not([hidden]) footer')`), 'F-74 export screen')
        await click('설정으로', 'section[aria-label="루틴 내보내기"]:not([hidden])')
        await until(() => evaluate(`!!document.querySelector('${page}')`), 'return to the original details')
        const shell = `document.querySelector('${page}')`
        const action = `${shell}.querySelector(':scope > button.destructive-action')`
        const point = await evaluate(`(() => {
          const button = ${action};
          button.scrollIntoView({ block: 'center', behavior: 'instant' });
          const {x, y, width, height} = button.getBoundingClientRect();
          return {x: x + width / 2, y: y + height / 2};
        })()`)
        await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
        await until(() => evaluate(`${action}.matches(':hover') && getComputedStyle(${action}).backgroundColor === 'rgb(180, 55, 74)'`), 'hovered danger action')
        const controls = () => evaluate(`[${action}, ${shell}.querySelector('[aria-label="루틴 보관"] button'), ${shell}.querySelector('header button')].map(button => {
          const {color, backgroundColor, borderColor, opacity, filter} = getComputedStyle(button);
          const {x, y, width, height} = button.getBoundingClientRect();
          return {value:[color, backgroundColor, borderColor, opacity, filter, x, y, width, height], locked:button.disabled, spinner:!!button.querySelector('[data-button-spinner]')};
        })`)
        const before = (await controls()).map(button => button.value)
        const requestsBefore = requests.filter(request => request.path === proofPath).length
        const releaseProof = hold('GET ' + proofPath)
        try {
          await evaluate(`(() => { const b = ${action}; b.click(); b.click() })()`)
          await until(() => requests.filter(request => request.path === proofPath).length === requestsBefore + 1, 'one preparation read')
          const early = await controls()
          assert.ok(early.every(button => button.locked && !button.spinner))
          await until(async () => (await controls())[0].spinner, 'delayed progress on the originating action')
          const waiting = await controls()
          assert.deepEqual(waiting.map(button => button.value), before)
          assert.deepEqual(waiting.map(button => button.spinner), [true, false, false])
          assert.equal(await evaluate("!!document.querySelector('dialog[open]')"), false)
          assert.equal(requests.filter(request => request.path === proofPath).length, requestsBefore + 1)
        } finally {
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 })
          releaseProof()
        }
        await until(() => evaluate(`document.querySelector('dialog[open]')?.textContent.includes(${JSON.stringify(question)})`), question)
        await click('취소', 'dialog[open]')
        await until(() => evaluate(`!document.querySelector('dialog[open]') && !!document.querySelector('${page}')`), 'cancel leaves the details open')
        assert.equal(requests.some(r => r.method !== 'GET' && [api + 'account/workout-reset', api + 'account'].includes(r.path)), false)
        await click('설정으로', page)
        await openSettings()
      }
      return
    }

    if (mode === 'routine-files') {
      const mixedName = '가져올 혼합 루틴'
      const file = '\n' + JSON.stringify({ format: 'overload-routines', version: 1, routines: [{
        name: mixedName, tag: 'MIXED', weightPlacements: [{
          standardExerciseId: bootstrap.exercises[0].id, manufacturerId: null, loadType: null,
          setCount: 3, minReps: 6, maxReps: 10, startingWeightKg: '62.123456',
        }], cardioPlacements: [{ plan: { kind: 'BIKE', name: '실내 사이클', targetSeconds: 600, targetDistanceKm: null, intensity: null, inclinePercent: null, resistance: null } }],
      }], equipmentMemos: [{ standardExerciseId: bootstrap.exercises[0].id, manufacturerId: null, loadType: null, text: '시트 3' }] }, null, 2) + '\n'
      const summary = bootstrap.routines[0].scheduleSummary
      routineFiles = { file, copyId: crypto.randomUUID(), exports: [], imports: [], routines: [
        ...Array.from({ length: 14 }, (_, n) => ({
          ...bootstrap.routines[0], id: crypto.randomUUID(), name: `긴 루틴 이름과 표시 범위를 확인하는 운동 계획 ${n + 1}`,
          tag: n < 3 ? null : 'PUSH', firstCardioExerciseName: n === 1 ? '실내 사이클' : null,
          scheduleSummary: n === 1 ? { ...summary, weightExerciseCount: 0, cardioExerciseCount: 1, plannedWeightSets: '0', representativeExerciseNames: ['실내 사이클'] }
            : n === 2 ? { ...summary, weightExerciseCount: 0, plannedWeightSets: '0', representativeExerciseNames: [] } : summary,
        })),
        { ...bootstrap.routines[0], tag: 'MIXED', firstCardioExerciseName: '실내 사이클',
          scheduleSummary: { ...summary, cardioExerciseCount: 1, representativeExerciseNames: ['벤치프레스', '실내 사이클'] } },
      ] }
      const exp = 'section[aria-label="루틴 내보내기"]:not([hidden])'
      const imp = 'section[aria-label="루틴 가져오기"]:not([hidden])'
      const button = text => `[...document.querySelectorAll('button')].find(b => b.checkVisibility() &&
        [b.textContent.trim(), b.ariaLabel, b.querySelector('strong')?.textContent].includes(${JSON.stringify(text)}))`
      const click = text => until(() => evaluate(`(() => { const b = ${button(text)}; if (!b || b.disabled) return false; b.click(); return true })()`), text)
      const selected = () => evaluate(`document.querySelectorAll('${exp} input:checked').length`)
      const memo = `document.querySelector('${exp} [role=switch]')`
      const icon = expression => evaluate(`(${expression}).querySelector('svg path')?.getAttribute('d')`)
      const visuals = expression => evaluate(`(() => {
        const e = ${expression}, css = getComputedStyle(e), { x, y, width, height } = e.getBoundingClientRect();
        return [css.color, css.backgroundColor, css.borderColor, css.opacity, x, y, width, height];
      })()`)
      const spinner = expression => evaluate(`!!(${expression})?.querySelector('[data-button-spinner]')`)
      const lockFileRead = () => evaluate(`(() => {
        const read = File.prototype.arrayBuffer;
        File.prototype.arrayBuffer = function() {
          File.prototype.arrayBuffer = read;
          return new Promise(done => { window.releaseFile = () => done(read.call(this)) });
        };
      })()`)
      const download = /^M12 3v12/
      const upload = /^M12 15V3/
      const rowInfo = section => evaluate(`[...document.querySelectorAll('${section} li')].map(row => ({
        tag: row.querySelector('strong').previousElementSibling?.textContent ?? null,
        counts: [...row.querySelectorAll('.sr-only')].map(value => value.textContent),
        icons: row.querySelectorAll('img').length,
      }))`)
      const viewport = width => send('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 1, mobile: width <= 430 })
      const pick = async path => {
        const { root } = await send('DOM.getDocument')
        const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: `${imp} input[type=file]` })
        await send('DOM.setFileInputFiles', { nodeId, files: [path] })
      }
      try {
        await viewport(393)
        await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: temp })
        await nav()
        await ready()
        await openSettings()
        assert.deepEqual(await evaluate(`[...document.querySelectorAll('[aria-label="루틴 관리"] button strong')].map(e => e.textContent)`),
          ['루틴 가져오기', '루틴 내보내기'])
        assert.match(await icon(button('루틴 가져오기')), download)
        assert.match(await icon(button('루틴 내보내기')), upload)
        await click('루틴 내보내기')
        await until(() => evaluate(`document.querySelectorAll('${exp} li').length === 15`), 'export list')
        assert.equal(await evaluate(`${button('루틴 0개 내보내기')}.disabled`), true)
        assert.match(await icon(button('루틴 0개 내보내기')), upload)
        assert.equal(await evaluate(`getComputedStyle(${button('전체 선택')}).color`), 'rgb(108, 147, 198)')
        assert.equal(await evaluate(`${memo}.ariaChecked`), 'false')
        const rows = await rowInfo(exp)
        assert.deepEqual([rows[0], rows[1], rows[2], rows.at(-1)], [
          { tag: null, counts: ['웨이트 1종목'], icons: 1 },
          { tag: null, counts: ['유산소 1종목'], icons: 1 },
          { tag: null, counts: [], icons: 0 },
          { tag: 'MIXED', counts: ['웨이트 1종목', '유산소 1종목'], icons: 2 },
        ])
        for (const width of [320, 375, 393, 430, 1280]) {
          await viewport(width)
          const layout = await evaluate(`(() => {
            const page = document.querySelector('${exp}'), bar = page.querySelector('footer'), list = page.querySelector('ul');
            const rect = element => element.getBoundingClientRect();
            const center = box => (box.top + box.bottom) / 2;
            const [heading, count, selectAll] = page.querySelector('#routine-export-selection').parentElement.children;
            const toggle = page.querySelector('[role=switch]'), memoCard = toggle.closest('section.app-card');
            const memoTitle = rect(page.querySelector('#routine-export-memos'));
            const hint = rect(page.querySelector('#routine-export-memo-hint'));
            const memo = rect(memoCard), memoStyle = getComputedStyle(memoCard);
            const rows = [...list.children];
            const dividers = rows.map(row => getComputedStyle(row, '::before'));
            const groups = row => [...row.querySelectorAll('img')].map(icon => rect(icon.parentElement));
            const cardioGaps = [rows[1], rows.at(-1)].map(row => {
              const path = row.querySelector('button svg path');
              const left = new DOMPoint(path.getBBox().x, 0).matrixTransform(path.getScreenCTM()).x;
              return left - groups(row).at(-1).right;
            });
            return {
              memoInsets: [memoTitle.top - memo.top - memoCard.clientTop, memo.bottom - hint.bottom - memoCard.clientTop],
              memoPadding: [memoStyle.paddingTop, memoStyle.paddingBottom],
              memoFits: rect(toggle).height >= 44 && rect(toggle).top >= memo.top && rect(toggle).right <= memo.right &&
                Math.abs(center(memoTitle) - center(rect(toggle.firstElementChild))) < 1 && hint.bottom < rect(list).top,
              headingFits: getComputedStyle(heading.parentElement).alignItems === 'baseline' &&
                rect(heading).right <= rect(count).left && rect(count).right <= rect(selectAll).left &&
                rect(count).top >= rect(selectAll).top && rect(count).bottom <= rect(selectAll).bottom,
              rowsFit: rows.every(row => {
                const choice = row.querySelector('label'), detail = rect(row.querySelector('button')), title = rect(row.querySelector('strong'));
                const tag = row.querySelector('strong').previousElementSibling, check = rect(choice.querySelector('span'));
                return rect(choice).right <= detail.left && detail.width >= 44 && detail.height >= 44 &&
                  title.right <= (groups(row)[0]?.left ?? detail.left) &&
                  Math.abs(center(check) - center(title)) < 1 &&
                  title.top - rect(row).top >= 16 && rect(row).bottom - title.bottom >= 16 &&
                  (tag ? rect(tag).right < title.left && getComputedStyle(tag.parentElement).alignItems === 'baseline' &&
                      rect(tag).bottom <= title.top + parseFloat(getComputedStyle(row.querySelector('strong')).lineHeight) + 1
                    : title.left - check.right < 12);
              }),
              groupsFit: groups(rows.at(-1))[1].left - groups(rows.at(-1))[0].right === 12,
              cardioGaps,
              dividersFit: dividers[0].content === 'none' && dividers.slice(1).every(style => style.content === '""' &&
                style.left === '12px' && style.right === '12px' && style.borderTop === getComputedStyle(list).borderTop) &&
                rows.every(row => getComputedStyle(row).borderTopWidth === '0px') && !list.querySelector('li section'),
              chromeFits: !document.querySelector('nav[aria-label="기본 탐색"]') && document.documentElement.scrollWidth <= innerWidth &&
                getComputedStyle(bar).position === 'fixed' && Math.abs(rect(bar).bottom - innerHeight) < 1,
            };
          })()`)
          assert.deepEqual(layout.memoInsets, [12, 12], `memo content at ${width}px`)
          assert.deepEqual(layout.memoPadding, ['12px', '12px'], `memo padding at ${width}px`)
          for (const check of ['memoFits', 'headingFits', 'rowsFit', 'groupsFit', 'dividersFit', 'chromeFits']) {
            assert.equal(layout[check], true, `${check} at ${width}px`)
          }
          assert.ok(layout.cardioGaps.every(gap => gap >= 8 && gap <= 10), `cardio gap at ${width}px: ${layout.cardioGaps}`)
        }
        await viewport(393)
        await evaluate(`document.querySelector('${exp} li label').click()`)
        assert.equal(await selected(), 1)
        assert.equal(await evaluate(`${button('전체 선택')}.ariaPressed`), 'mixed')
        assert.equal(await evaluate(`getComputedStyle(${button('전체 선택')}).color`), 'rgb(108, 147, 198)')
        await evaluate(`document.querySelectorAll('${exp} li label')[1].click()`)
        assert.equal(await selected(), 2)
        assert.equal(await evaluate(`${button('루틴 2개 내보내기')}.disabled`), false)
        assert.equal(await evaluate(`document.querySelector('${exp} [role=status]').textContent`), '2 / 15개 선택')
        await evaluate(`document.querySelectorAll('${exp} li label')[1].click()`)
        assert.equal(await selected(), 1)
        await click('전체 선택')
        assert.equal(await selected(), 15)
        assert.deepEqual(await evaluate(`(() => {
          const button = ${button('전체 해제')}, style = getComputedStyle(button);
          return [style.color, style.opacity, button.disabled];
        })()`), ['rgb(169, 173, 183)', '1', false])
        await click('전체 해제')
        assert.equal(await selected(), 0)
        assert.equal(await evaluate(`getComputedStyle(${button('전체 선택')}).color`), 'rgb(108, 147, 198)')
        await evaluate(`document.querySelector('${exp} li label').click()`)
        for (const checked of ['true', 'false', 'true']) {
          await evaluate(`${memo}.click()`)
          assert.equal(await evaluate(`${memo}.ariaChecked`), checked)
        }
        assert.equal(await selected(), 1)
        const detail = routine.name + ' 상세 미리보기'
        await evaluate('scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })')
        assert.ok(await evaluate(`document.querySelector('${exp} [role=switch]').getBoundingClientRect().bottom <
          document.querySelector('${exp} footer').getBoundingClientRect().top`))
        const scroll = await evaluate(`(() => { const b = ${button(detail)}; b.scrollIntoView({ block: 'center', behavior: 'instant' }); return scrollY })()`)
        assert.ok(scroll > 0)
        const detailPath = routinesPath + '/' + routine.id
        const detailRequests = () => requests.filter(request => request.path === detailPath).length
        const releaseDetail = hold(detailPath), releaseMemo = hold(memoPath)
        const detailBefore = await visuals(button(detail))
        await evaluate(`(() => {
          window.routineFrames = [];
          window.routineNodes = new Set();
          const track = () => {
            const list = document.querySelector('${exp}');
            const detail = document.querySelector('section[aria-label="루틴 상세"]');
            if (detail) window.routineNodes.add(detail);
            const visible = detail?.checkVisibility() && detail.querySelector('[aria-label="WEIGHT"]');
            window.routineFrames.push(list?.checkVisibility() ? 'list' : visible
              && detail.textContent.includes('첫 화면 메모') ? 'prepared' : 'intermediate');
            window.routineFrame = requestAnimationFrame(track);
          };
          window.routineFrame = requestAnimationFrame(track);
        })()`)
        await evaluate(`(() => { const trigger = ${button(detail)}; trigger.click(); trigger.click() })()`)
        await until(() => detailRequests() === 1, 'detail GET held')
        await until(() => evaluate('window.routineFrames.length > 0'), 'pending detail frame painted')
        assert.equal(await visuals(button(detail)).then(v => JSON.stringify(v)), JSON.stringify(detailBefore))
        assert.equal(await evaluate(`${button(detail)}.disabled`), true)
        assert.equal(await evaluate(`document.querySelector('${exp} li input').disabled`), true)
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('${exp} li label')).opacity`), '1')
        assert.deepEqual(await evaluate('[...new Set(window.routineFrames)]'), ['list'])
        releaseDetail()
        await until(() => requests.some(request => request.path === memoPath), 'memo GET held')
        assert.deepEqual(await evaluate('[...new Set(window.routineFrames)]'), ['list'])
        releaseMemo()
        await until(() => evaluate(`document.querySelector('[aria-label="루틴 상세"] [aria-label="WEIGHT"]')?.textContent.includes('벤치프레스')`), 'read-only routine detail')
        await until(() => evaluate(`window.routineFrames.includes('prepared')`), 'prepared detail paint')
        assert.deepEqual(await evaluate(`(() => { cancelAnimationFrame(window.routineFrame);
          return { frames: [...new Set(window.routineFrames)], mounted: window.routineNodes.size };
        })()`), { frames: ['list', 'prepared'], mounted: 1 })
        assert.deepEqual(await evaluate(`[...document.querySelector('[aria-label="루틴 상세"]').querySelectorAll('button')].map(button => button.getAttribute('aria-label'))`),
          ['내보내기 목록으로', '벤치프레스 상세보기'])
        assert.equal(await evaluate('scrollY'), 0)
        await click('내보내기 목록으로')
        await until(() => evaluate(`!!document.querySelector('${exp}') && Math.abs(scrollY - ${scroll}) <= 1`), 'export scroll restored')
        assert.equal(await selected(), 1)
        assert.equal(await evaluate(`${memo}.ariaChecked`), 'true')
        await click(detail)
        await until(() => evaluate(`!!document.querySelector('[aria-label="루틴 상세"]')`), 'routine detail before browser back')
        assert.equal(detailRequests(), 1, 'valid detail cache skips another GET')
        await evaluate('history.back()')
        await until(() => evaluate(`!!document.querySelector('${exp}') && Math.abs(scrollY - ${scroll}) <= 1`), 'browser back restores list')
        const missing = routineFiles.routines[0].name + ' 상세 미리보기'
        await click(missing)
        await until(() => evaluate(`!!document.querySelector('${exp}') &&
          [...document.querySelectorAll('[data-tone="error"]')].some(node => node.textContent.includes('항목을 찾을 수 없어요.'))`),
        'failed detail leaves the list open and reports the error')
        assert.equal(await selected(), 1)
        const exportButton = button('루틴 1개 내보내기')
        const exportBefore = await visuals(exportButton), memoBefore = await visuals(memo)
        const releaseExport = hold('POST ' + routinesPath + '/export')
        await evaluate(`(() => { const b = ${exportButton}; b.click(); b.click() })()`)
        await until(() => evaluate(`${exportButton}.disabled && ${memo}.disabled`), 'export actions locked')
        assert.equal(await spinner(exportButton), false)
        await until(() => spinner(exportButton), 'delayed export spinner')
        assert.deepEqual(await visuals(exportButton), exportBefore)
        assert.deepEqual(await visuals(memo), memoBefore)
        assert.equal(await spinner(memo), false)
        releaseExport()
        await until(async () => await readFile(join(temp, 'overload-routines.json'), 'utf8').catch(() => false), 'native download')
        assert.equal(await readFile(join(temp, 'overload-routines.json'), 'utf8'), file)
        assert.deepEqual(routineFiles.exports, [{ dataGeneration: scope.dataGeneration, routineIds: [routineFiles.routines[0].id], includeEquipmentMemos: true }])
        await click('설정으로')
        await click('루틴 가져오기')
        assert.equal(await evaluate(`${button('루틴 가져오기')}.disabled`), true)
        assert.equal(await evaluate(`document.querySelector('${imp} h2').textContent`), '루틴 파일 선택')
        assert.match(await icon(button('루틴 가져오기')), download)
        assert.match(await icon(button('파일 선택')), /^M3 7/)
        const valid = join(temp, 'mixed.json'), invalid = join(temp, 'invalid.json'), alternate = join(temp, 'single-kind.json')
        await writeFile(valid, file)
        await writeFile(invalid, '[]')
        const original = JSON.parse(file)
        const mix = original.routines[0]
        await writeFile(alternate, JSON.stringify({ ...original, routines: [
          { ...mix, name: '웨이트만', tag: null, cardioPlacements: [] },
          { ...mix, name: '유산소만', tag: 'CARDIO', weightPlacements: [] },
        ] }))
        await pick(invalid)
        await until(() => evaluate(`!!document.querySelector('${imp} [role="alert"]')`), 'invalid file')
        await pick(valid)
        await until(() => evaluate(`document.querySelector('${imp}').innerText.includes('기구 세팅 메모 1개')`), 'file preview')
        assert.deepEqual(await rowInfo(imp), [{ tag: 'MIXED', counts: ['웨이트 1종목', '유산소 1종목'], icons: 2 }])
        assert.match(await icon(button('다른 파일 선택')), /^M3 7/)
        const changeFile = button('다른 파일 선택'), fileBefore = await visuals(changeFile)
        await lockFileRead()
        await pick(alternate)
        await until(() => evaluate('!!window.releaseFile'), 'file read blocked')
        assert.equal(await spinner(changeFile), false)
        await until(() => spinner(changeFile), 'delayed file chooser spinner')
        assert.deepEqual(await visuals(changeFile), fileBefore)
        assert.equal(await spinner(button('루틴 1개 가져오기')), false)
        await evaluate('window.releaseFile()')
        await until(() => evaluate(`document.querySelector('${imp}').innerText.includes('single-kind.json')`), 'changed file preview')
        assert.deepEqual(await rowInfo(imp), [
          { tag: null, counts: ['웨이트 1종목'], icons: 1 },
          { tag: 'CARDIO', counts: ['유산소 1종목'], icons: 1 },
        ])
        await click('선택 해제')
        assert.equal(await evaluate(`${button('루틴 가져오기')}.disabled`), true)
        await pick(valid)
        await until(() => evaluate(`document.querySelector('${imp}').innerText.includes('mixed.json')`), 'restored file preview')
        for (const width of [320, 375, 393, 430, 1280]) {
          await viewport(width)
          assert.equal(await evaluate(`(() => {
            const footer = document.querySelector('${imp} footer');
            return document.documentElement.scrollWidth <= innerWidth && getComputedStyle(footer).position === 'fixed'
              && Math.abs(footer.getBoundingClientRect().bottom - innerHeight) < 1 && !document.querySelector('nav[aria-label="기본 탐색"]');
          })()`), true, `import at ${width}px`)
        }
        const beforeCancel = await evaluate(`document.querySelector('${imp}').innerText`)
        await evaluate(`void document.querySelector('${imp} input[type=file]').dispatchEvent(new Event('cancel'))`)
        assert.equal(await evaluate(`document.querySelector('${imp}').innerText`), beforeCancel)
        assert.match(beforeCancel, /mixed\.json[\s\S]*가져올 수 있는 파일[\s\S]*총 1개/)
        assert.equal(routineFiles.imports.length, 0)
        const release = hold('POST ' + routinesPath + '/import')
        const importButton = button('루틴 1개 가져오기')
        const importBefore = await visuals(importButton)
        await evaluate(`(() => { const b = ${button('루틴 1개 가져오기')}; b.click(); b.click() })()`)
        await until(() => evaluate(`${button('루틴 1개 가져오기')}?.disabled`), 'import is locked while pending')
        assert.equal(await spinner(importButton), false)
        await until(() => spinner(importButton), 'delayed import spinner')
        assert.deepEqual(await visuals(importButton), importBefore)
        release()
        await until(() => evaluate(`!!document.querySelector('${imp} [role="alert"]')`), 'import failure')
        assert.equal(routineFiles.imports.length, 1)
        await click('루틴 1개 가져오기')
        await until(() => evaluate(`document.querySelector('${imp}')?.innerText.includes('메모를 복원할 수 없어 루틴만 가져왔어요')`), 'successful import with unverified memo')
        assert.deepEqual(routineFiles.imports, [routineFiles.imports[0], routineFiles.imports[0]])
        assert.ok(routineFiles.imports[0].endsWith('"file":' + file + '}'))
        await click('확인')
        await click('루틴 내보내기')
        await until(() => evaluate(`document.querySelector('${exp}')?.innerText.includes('가져온 루틴')`), 'refreshed list contains the imported routine')
        assert.equal(await evaluate(`document.querySelectorAll('${exp} li').length`), 16)
      } finally {
        routineFiles = undefined
        await send('Emulation.clearDeviceMetricsOverride')
      }
      return
    }

    await nav()

    await t.test('T01 · initial launch keeps the brand splash and its two-second minimum', async () => {
      const first = await until(async () => {
        const current = await snapshot()
        return current.startup && current.locked && current
      }, 'first startup splash')
      assert.equal(first.reload, false)
      assert.equal(first.locked, true)
      assert.equal(first.navigation, 'navigate')
      await capture('after-first-launch')
      await ready()
      const elapsed = await evaluate(`performance.now() - (performance.getEntriesByName('first-contentful-paint')[0] ??
        performance.getEntriesByName('startup-splash-frame')[0]).startTime`)
      assert.ok(elapsed >= 2000)
      await openSettings()
      await capture('after-settings')
    })

    await t.test('T02–T04 · one navigation, matching frames, auth and data readiness, repeat clicks', async () => {
      const before = await snapshot()
      const count = documents
      // Hold the final old-document guard long enough to capture its painted frame.
      await evaluate(`{
        const transaction = IDBDatabase.prototype.transaction
        IDBDatabase.prototype.transaction = function(stores, ...args) {
          const tx = transaction.call(this, stores, ...args)
          if (stores.includes('localWorkouts') && stores.includes('meta')) {
            const add = set => { const q = tx.objectStore('meta').get('a06'); q.onsuccess = () => { if (!window.a06Release) set(set) } }
            add(add)
          }
          return tx
        }
      }`)
      const releaseApp = hold('app')
      const releaseAuth = hold(sessionPath)
      const releaseDevices = hold(devicesPath)
      const releaseWorkspace = hold(routinesPath)
      await clickReload(5)
      const old = await until(async () => {
        const value = await snapshot()
        return value.reload && value
      }, 'old document reload overlay')
      assert.equal(old.origin, before.origin)
      assert.equal(old.locked, true)
      assert.equal(old.contentHidden, false)
      assert.equal(old.tab, 'settings')
      assert.equal(old.icon.animation, 'sync-turn')
      assert.equal(old.icon.duration, '1.25s')
      assert.ok(Math.abs(old.icon.width - 18) < 0.01)
      assert.equal(old.icon.background, 'rgba(8, 9, 12, 0.91)')
      assert.equal(old.icon.color, 'rgb(240, 241, 244)')
      await capture('after-old-document-overlay')
      await evaluate('window.a06Release = true')
      await afterNavigation(before.origin)
      const early = await until(async () => {
        const value = await snapshot()
        return value.reload && value.locked && !value.ready && value
      }, 'pre-React reload overlay')
      assert.equal(early.startup, false)
      assert.equal(early.contentHidden, true)
      assert.equal(early.navigation, 'reload')
      assert.equal(await readMarker(), null)
      assert.equal(early.icon.animation, old.icon.animation)
      assert.equal(early.icon.path, old.icon.path)
      assert.ok(Math.abs(early.icon.x - old.icon.x) < 0.01, `reload icon x: ${old.icon.x} → ${early.icon.x}`)
      assert.ok(Math.abs(early.icon.y - old.icon.y) < 0.01, `reload icon y: ${old.icon.y} → ${early.icon.y}`)
      await capture('after-pre-react-overlay')
      releaseApp()
      await until(() => requests.some(row => row.document === documents && row.path === sessionPath), 'auth pending')
      assert.equal((await snapshot()).locked, true)
      releaseAuth()
      await until(() => requests.some(row => row.document === documents && row.path === devicesPath), 'account data pending')
      assert.equal((await snapshot()).reload, true)
      await capture('after-auth-and-data-pending')
      releaseDevices()
      await until(() => evaluate("document.getElementById('root').textContent.includes('f•••@e•••.test')"), 'account data returned')
      const stillPreparing = await snapshot()
      assert.equal(stillPreparing.locked, true)
      assert.equal(stillPreparing.contentHidden, true)
      const start = await evaluate('performance.now()')
      releaseWorkspace()
      await ready()
      const revealDelay = await evaluate('performance.now()') - start
      assert.ok(revealDelay < 1800, 'readiness adds no two-second minimum')
      const done = await snapshot()
      assert.equal(done.reload, false)
      assert.equal(done.contentHidden, false)
      assert.equal(done.tab, before.tab)
      assert.equal(documents - count, 1)
      assert.equal(frames.some(frame => frame.origin === done.origin && frame.startup), false)
      assert.ok(frames.some(frame => frame.origin === old.origin && frame.reload && frame.locked))
      await capture('after-settings-revealed')
      t.diagnostic('document reloads: 1; readiness-to-visible: ' + Math.round(revealDelay) + ' ms')
    })

    await t.test('T05–T06 · existing IDB writes, START, failure and a write during paint block reload', async () => {
      const startAttempt = { ...scope, request: start, requestJson: JSON.stringify(start) }
      const local = createLocalWorkout(session())
      const localKey = [...key, local.sessionId, local.editorDeviceId, local.writerEpoch]
      const request = { dataGeneration: local.dataGeneration, editorDeviceId: local.editorDeviceId,
        writerEpoch: local.writerEpoch, localRevision: '1', snapshot: local.snapshot }
      const finishRequest = { ...request, endedAt: '2026-10-31T12:30:00.000Z' }
      for (const [name, value] of [
        ['unsent', { ...local, localRevision: '1', syncState: 'UNSENT' }],
        ['snapshot', { ...local, pendingSnapshot: { request, requestJson: JSON.stringify(request), localOnlyIds: [] } }],
        ['finish', { ...local, finish: { endedAt: finishRequest.endedAt, snapshot: local.snapshot,
          request: finishRequest, requestJson: JSON.stringify(finishRequest) } }],
      ]) {
        assert.ok(localWorkout(value), name + ' fixture is valid')
        await idbRequest('localWorkouts', 'put', value)
        await blocked()
        assert.deepEqual(await idbRequest('localWorkouts', 'get', localKey), value)
        await idbRequest('localWorkouts', 'delete', localKey)
      }
      await idbRequest('startAttempts', 'put', startAttempt)
      await blocked()
      assert.deepEqual(await idbRequest('startAttempts', 'get', key), startAttempt)
      await idbRequest('startAttempts', 'delete', key)
      await evaluate(`{
        window.a06Transaction = IDBDatabase.prototype.transaction
        IDBDatabase.prototype.transaction = function(stores, ...args) {
          if (stores.includes('startAttempts')) throw new DOMException('fixture unavailable', 'SecurityError')
          return window.a06Transaction.call(this, stores, ...args)
        }
      }`)
      await blocked()
      await evaluate('IDBDatabase.prototype.transaction = window.a06Transaction')
      // Start the IDB write from the first paint callback, before the final protection read.
      await evaluate(`{
        window.a06Frame = window.requestAnimationFrame
        window.requestAnimationFrame = callback => window.a06Frame(time => {
          if (!window.a06Inserting && document.querySelector('${overlay}[data-pending]')) {
            window.a06Inserting = true
            const request = indexedDB.open('${idb}')
            request.onsuccess = () => {
              const tx = request.result.transaction('startAttempts', 'readwrite')
              tx.objectStore('startAttempts').put(${JSON.stringify(startAttempt)})
              tx.oncomplete = () => { request.result.close(); callback(time) }
            }
          } else callback(time)
        })
      }`)
      await blocked()
      await evaluate('window.requestAnimationFrame = window.a06Frame')
      assert.deepEqual(await idbRequest('startAttempts', 'get', key), startAttempt)
      await idbRequest('startAttempts', 'delete', key)
      await capture('after-reload-blocked')
    })

    await t.test('T05 · visible ACTIVE and an editing or saving rest draft preserve the document', async () => {
      const textButton = value => `[...document.querySelectorAll('button')].find(b => b.checkVisibility() && b.textContent.trim() === '${value}')`
      const rest = 'section[aria-label="세트 사이 휴식"]'
      const settings = api + 'workout-settings'
      const accountReadCount = () => requests.filter(row => row.path === devicesPath).length
      const beforeRest = accountReadCount()
      await evaluate(`[...document.querySelectorAll('button')].find(button => button.textContent.startsWith('세트 사이 휴식')).click()`)
      await until(() => evaluate('document.querySelector(' + JSON.stringify(rest) + ')?.checkVisibility()'), 'rest read-only screen')
      await evaluate(`document.querySelector('${rest} button[aria-label="설정으로"]').click()`)
      await openSettings()
      assert.equal(accountReadCount(), beforeRest, 'return from a settings subpage reuses the account summary')
      await evaluate(`[...document.querySelectorAll('button')].find(b => b.textContent.startsWith('세트 사이 휴식')).click()`)
      await until(() => evaluate(`!!(${textButton('편집')}) && !(${textButton('편집')}).disabled`), 'rest editor')
      await evaluate(`(${textButton('편집')}).click()`)
      const field = 'button[aria-label="6~10회 휴식 (초)"]'
      await until(() => evaluate(`!!document.querySelector(${JSON.stringify(field)})`), 'rest draft')
      await evaluate(`document.querySelector(${JSON.stringify(field)}).click()`)
      await until(() => evaluate(`!!(${textButton('직접 입력')})`), 'direct entry button')
      await evaluate(`(${textButton('직접 입력')}).click()`)
      await until(() => evaluate('!!document.querySelector("dialog[open] input")'), 'direct rest input')
      await evaluate(`{
        const input = document.querySelector('dialog[open] input')
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '123')
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }`)
      await evaluate(`(${textButton('확인')}).click()`)
      await until(() => evaluate(`document.querySelector(${JSON.stringify(field)})?.textContent === '123'`), 'confirmed rest draft')
      // Fault injection invokes the mounted settings row while the rest editor owns the visible screen.
      const before = documents
      await clickReload()
      assert.equal(await evaluate(`document.querySelector(${JSON.stringify(field)}).textContent`), '123')
      assert.equal((await snapshot()).locked, false)
      const releaseSave = hold('PATCH ' + settings)
      await evaluate(`document.querySelector('${rest} form').requestSubmit()`)
      await until(() => requests.some(r => r.path === settings && r.method === 'PATCH'), 'in-flight settings save')
      await clickReload()
      assert.equal(documents, before)
      assert.equal((await snapshot()).locked, false)
      assert.equal(await readMarker(), null)
      assert.equal(await evaluate(`document.querySelector(${JSON.stringify(field)}).textContent`), '123')
      releaseSave()
      await until(() => evaluate(`document.querySelector('${rest} form')?.ariaBusy === 'false'`), 'saving settled')
      await evaluate(`document.querySelector('${rest} button[aria-label="설정으로"]').click()`)
      await until(() => evaluate(`!!(${textButton('버리기')})`), 'discard confirmation')
      await evaluate(`(${textButton('버리기')}).click()`)
      await openSettings()

      active = session({ editorDeviceId: DEVICE })
      const origin = (await snapshot()).origin
      await browserReload()
      await afterNavigation(origin)
      await ready()
      await openSettings()
      const copyKey = [...key, active.id, active.editorDeviceId, active.writerEpoch]
      await until(async () => !!await idbRequest('sessionCopies', 'get', copyKey), 'the ACTIVE copy was verified')
      await blocked()
      assert.deepEqual((await idbRequest('sessionCopies', 'get', copyKey)).server, active)
      // Leave the disposable profile idle for subsequent navigation scenarios.
      await idbRequest('sessionCopies', 'delete', copyKey)
      active = null
    })

    await t.test('T07–T08 · expiry, invalid and unavailable storage, ordinary navigation and a canceled reload', async () => {
      for (const value of ["'invalid'", 'String(Date.now() - 11000)', "'Infinity'", 'String(Date.now() + 60000)']) {
        const before = await snapshot()
        await setMarker(value)
        await browserReload()
        await afterNavigation(before.origin)
        await until(async () => (await snapshot()).startup, 'ordinary reload shows brand splash')
        assert.equal(await readMarker(), null)
        await ready()
      }
      await setMarker('String(Date.now())')
      await nav()
      await until(async () => (await snapshot()).startup, 'ordinary navigation ignores marker')
      assert.equal(await readMarker(), null)
      await ready()
      await openSettings()
      const count = documents
      const reject = await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        const a06GetItem = Storage.prototype.getItem
        Storage.prototype.getItem = function(key) {
          if (key === '${marker}') throw new DOMException('storage blocked', 'SecurityError')
          return a06GetItem.call(this, key)
        }
      ` })
      // Apply the same failure to the existing document, which issues the reload.
      await evaluate(`Storage.prototype.setItem = new Proxy(Storage.prototype.setItem, {apply(fn, store, args) {
        if (args[0] === '${marker}') throw new DOMException('storage blocked', 'SecurityError')
        return Reflect.apply(fn, store, args)
      }})`)
      await clickReload()
      await until(async () => documents > count && (await snapshot()).startup, 'storage failure falls back to startup')
      assert.equal(documents - count, 1)
      await ready()
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: reject.identifier })
      await evaluate('Storage.prototype.getItem = a06GetItem')
      await openSettings()
      const canceled = documents
      const previousDialogs = canceledDialogs
      await evaluate(`window.a06Cancel = event => { event.preventDefault(); event.returnValue = ' '; };
        window.addEventListener('beforeunload', window.a06Cancel)`)
      // Get a real activation so Chromium presents the beforeunload dialog.
      const box = await evaluate(`(() => { const b = ${reloadButton}; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`)
      const [x, y] = box
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 })
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 })
      await until(() => canceledDialogs > previousDialogs, 'canceled native reload')
      await until(async () => !(await snapshot()).locked && await evaluate(`!(${reloadButton}).disabled`), 'cancellation releases the app')
      assert.equal(documents, canceled)
      assert.equal(await readMarker(), null)
      await evaluate("window.removeEventListener('beforeunload', window.a06Cancel)")
      await browserReload()
      await until(async () => documents > canceled && (await snapshot()).startup, 'next browser reload retains startup splash')
      assert.equal((await snapshot()).reload, false)
      await capture('after-browser-reload')
      await ready()
    })

    await t.test('T09 · a same-version waiting worker leaves the settings reload marker unchanged', async () => {
      const previous = (await snapshot()).origin
      await send('Network.setBypassServiceWorker', { bypass: false })
      // The query keeps the server's selected build while allowing the active worker to control the client.
      await send('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + '/?a06-worker' })
      await afterNavigation(previous)
      await ready()
      await openSettings()
      await until(() => evaluate('!!navigator.serviceWorker.controller'), 'controlled document')
      workerRevision++
      await evaluate('navigator.serviceWorker.getRegistration().then(registration => registration.update()).then(() => true)')
      await until(() => evaluate('navigator.serviceWorker.getRegistration().then(registration => !!registration?.waiting)'), 'waiting Service Worker')
      const count = documents
      assert.equal(await evaluate("!!document.querySelector('dialog[open]')"), false)
      assert.equal(documents, count)
      assert.equal((await snapshot()).reload, false)
      assert.equal(await readMarker(), null)
      await send('Network.setBypassServiceWorker', { bypass: true })
    })

    await t.test('T10–T11 · reduced motion and expired authentication reveal login safely', async () => {
      await openSettings()
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
      const before = await snapshot()
      const count = documents
      sessionStatus = 401
      const release = hold(sessionPath)
      await clickReload()
      await afterNavigation(before.origin)
      const loading = await until(async () => {
        const value = await snapshot()
        return value.reload && value
      }, 'reload under reduced motion')
      assert.equal(loading.icon.animation, 'none')
      assert.equal(loading.locked, true)
      release()
      await ready()
      assert.equal(await evaluate('!!document.getElementById("auth-email")'), true)
      assert.equal(await evaluate("document.getElementById('root').textContent.includes('f•••@e•••.test')"), false)
      assert.equal((await snapshot()).reload, false)
      assert.equal(documents - count, 1)
      await capture('after-auth-expired')
    })
  } finally {
    for (const gate of gates.values()) gate.resolve()
    if (evidence) await writeFile(join(evidence, 'frames.json'), JSON.stringify(frames, null, 2))
    socket?.close()
    if (browser) { browser.kill(); await closed }
    server.closeAllConnections()
    if (server.listening) await new Promise(done => server.close(done))
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}
