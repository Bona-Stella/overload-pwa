import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launchV22Browser, waitFor } from './v22-browser.mjs'

const [run, port = '3000'] = process.argv.slice(2)
const browser = await launchV22Browser(run, '.', { frontendPort: Number(port), shortProfile: true, captureEvidence: false })
const root = '/api/v1/statistics/growth/exercises'
const longName = '전신 근력 운동 · 긴 루틴 이름의 말줄임과 승인 사건의 출처를 확인하는 두 번째 루틴'
const find = css => browser.evaluate('!!document.querySelector(' + JSON.stringify(css) + ')')
const has = text => browser.evaluate('document.body.innerText.includes(' + JSON.stringify(text) + ')')
const at = days => new Date(Date.now() - days * 86400000).toISOString().replace(/\.\d+Z$/, 'Z')

async function call(method, path, status, input) {
  const result = await browser.api(method, path, input)
  assert.equal(result.status, status, method + ' ' + path + ': ' + JSON.stringify(result.body))
  return result.body
}

try {
  await browser.send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true })
  await browser.send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Seoul' })
  await waitFor(() => find('#auth-email'), 'normal login')
  await browser.input('#auth-email', 'growth-' + crypto.randomUUID() + '@example.invalid')
  await browser.click('이메일로 계속하기')
  await waitFor(() => browser.requests.some(r => r.path.endsWith('/email-otp/request') && r.status === 202), 'OTP issued')
  const challenge = await browser.responseForLast('/api/v1/auth/email-otp/request')
  await browser.input('#auth-code', (await browser.control('otp', { issuanceId: challenge.challengeId })).code)
  await browser.click('인증하기')
  await waitFor(() => find('.workout-online'), 'authenticated application')

  const standardExerciseId = browser.evidence.catalog.weightExerciseId
  const dataGeneration = (await call('GET', '/api/v1/routines', 200)).dataGeneration
  async function create(name, approvals) {
    const id = crypto.randomUUID(), placementId = crypto.randomUUID()
    const equipment = { manufacturerId: null, loadType: 'PLATE', setCount: 3, minReps: 6, maxReps: 10 }
    let routine = await call('POST', '/api/v1/routines', 201, { id, name, dataGeneration, cardioPlacements: [],
      weightPlacements: [{ id: placementId, standardExerciseId, initialWeightKg: '70', ...equipment }] })
    for (const [occurredAt, nextApprovedWeightKg] of approvals) {
      routine = await call('PUT', '/api/v1/routines/' + id, 200, { name, dataGeneration, expectedVersion: routine.version,
        cardioPlacements: [], weightPlacements: [{ mode: 'EXISTING', id: placementId, ...equipment }],
        weightApprovals: [{ placementId, occurredAt, nextApprovedWeightKg }] })
    }
    return routine
  }

  const latest = at(1)
  await create('전신 근력 A', [[at(45), '74'], [at(9), '80'], [latest, '85']])
  const second = await create(longName, [[at(20), '90'], [latest, '85']])
  await create('단일 승인 운동', [[at(14), '77.5']])
  await call('DELETE', '/api/v1/routines/' + second.id, 204, { dataGeneration, expectedVersion: second.version })
  const path = root + '/' + standardExerciseId + '?period=3&timeZone=Asia%2FSeoul'
  const { points } = await call('GET', path, 200)
  assert.equal(points.length, 6)
  assert.equal(new Set(points.map(point => point.placementId)).size, 3)
  assert.deepEqual(points.slice(0, 2).map(point => point.approvedWeightKg), ['85', '85'])
  assert.equal(points[0].occurredAt, points[1].occurredAt)
  assert.ok(points.some(point => point.routineName === longName && point.previousWeightKg === '90'))

  await browser.click('기록')
  await browser.click('성장 추적')
  await browser.click('검색 목록 열기', '.growth-screen')
  await waitFor(() => has('V22 synthetic weight'), 'real candidate')
  await browser.evaluate('[...document.querySelectorAll(".growth-screen button")].find(b=>b.innerText.includes("V22 synthetic weight")).click()')
  const chart = '.growth-screen .growth-graph'
  const detail = '[aria-label="선택한 승인 기록"]'
  async function pointCount(expected) {
    await waitFor(() => browser.evaluate('document.querySelectorAll(' + JSON.stringify(chart + ' [data-chart-point]') + ').length===' + expected), 'loaded approval dots ' + expected)
  }
  await pointCount(6)
  const count = selector => browser.evaluate('document.querySelectorAll(' + JSON.stringify(selector) + ').length')
  assert.equal(await count(chart + ' .recharts-line-curve[stroke="var(--chart-primary)"]'), 2)
  assert.match(await browser.text('.growth-latest'), /85\s*kg/)
  assert.equal(await count('.growth-event'), 6)
  const dot = chart + ' [data-chart-point="' + points[0].id + '"]'
  const coords = await browser.evaluate('(()=>{const e=document.querySelector(' + JSON.stringify(dot) + ');e.scrollIntoView({block:"center"});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()')
  await browser.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [coords] })
  await browser.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await waitFor(() => find(detail), 'point detail after mobile tap')
  const firstSelected = await browser.text(detail)
  assert.match(firstSelected, /1\/2/)
  await browser.click('다음 승인점', detail)
  const secondSelected = await browser.text(detail)
  assert.match(secondSelected, /2\/2/)
  assert.notEqual(firstSelected.replace('1/2',''), secondSelected.replace('2/2',''))
  assert.ok([firstSelected, secondSelected].some(text => text.includes(longName) && text.includes('90kg') && text.includes('−5kg')))
  if (!secondSelected.includes(longName)) await browser.click('이전 승인점', detail)

  for (const width of [320, 375, 393, 430]) {
    await browser.send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 2, mobile: true })
    assert.equal(await browser.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true)
  }
  await browser.send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true })
  assert.equal(await browser.evaluate('(()=>{const e=[...document.querySelectorAll(".growth-event span")].find(e=>e.textContent===' + JSON.stringify(longName) + ');return !!e && e.scrollWidth>e.clientWidth && getComputedStyle(e).textOverflow==="ellipsis"})()'), true)
  await browser.evaluate('document.querySelector(".growth-screen").scrollIntoView({block:"start"})')
  const screenshot = await browser.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  await writeFile(join(browser.directory, 'c02-mobile-growth.png'), Buffer.from(screenshot.data, 'base64'))
  await browser.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false })
  await pointCount(6)
  await browser.evaluate('document.querySelector(' + JSON.stringify(dot) + ').focus()')
  await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter' })
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter' })
  assert.equal(await browser.evaluate('document.querySelector(' + JSON.stringify(dot) + ').getAttribute("aria-pressed")'), 'true')

  const oldestDot = chart + ' [data-chart-point="' + points.at(-1).id + '"]'
  await browser.evaluate('document.querySelector(' + JSON.stringify(oldestDot) + ').focus()')
  await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter' })
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter' })
  assert.equal(await browser.evaluate('document.querySelector(' + JSON.stringify(oldestDot) + ').getAttribute("aria-pressed")'), 'true')

  await browser.evaluate(`(() => {
    const original = window.fetch
    window.fetch = async (request, options) => {
      const response = await original(request, options)
      const url = new URL(typeof request === 'string' ? request : request.url, location.href)
      if (url.pathname === ${JSON.stringify(root + '/' + standardExerciseId)} && url.searchParams.get('period') === '6')
        return new Promise(resolve => { window.releaseGrowthResponse = () => resolve(response) })
      return response
    }
  })()`)
  const activePeriod = () => browser.evaluate(`document.querySelector('[aria-label="성장 추적 기간"] [aria-pressed="true"]').textContent`)
  const publishedPeriod = await activePeriod()
  await browser.click('6개월', '.growth-screen')
  await waitFor(() => browser.evaluate('typeof window.releaseGrowthResponse === "function"'), 'hold a genuine prior-period response')
  assert.equal(await count(chart + ' [data-chart-point]'), 6, 'the published chart remains while the next period loads')
  assert.equal(await activePeriod(), publishedPeriod)
  assert.equal(await find(detail), true)
  await browser.click('1개월', '.growth-screen')
  await pointCount(5)
  await browser.evaluate('window.releaseGrowthResponse()')
  await browser.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
  assert.equal(await count(chart + ' [data-chart-point]'), 5)
  assert.equal(await activePeriod(), '1개월', 'the late six-month response cannot replace the published period')
  assert.equal(await find(oldestDot), false)
  assert.equal(await find(detail), false, 'the selected event is outside the published one-month period')
  await browser.click('선택 해제', '.growth-screen')
  assert.equal(await find(chart), false)
  await browser.click('검색 목록 열기', '.growth-screen')
  const searchInput = '.growth-screen input[type=search]'
  await browser.input(searchInput, 'candidate-without-approval')
  await waitFor(() => has('선택 기간에 첫 운동이나 승인 기록이 있는 운동이 없어요'), 'no obsolete candidate after query change')
  assert.equal(await has('V22 synthetic weight'), false)
  console.log(JSON.stringify({ points: points.length, placements: 3, latest: points[0].occurredAt,
    deltasAtSameLocation: points.slice(0, 2).map(p => Number(p.approvedWeightKg) - Number(p.previousWeightKg)),
    screenshot: join(browser.directory, 'c02-mobile-growth.png') }))
} finally {
  await browser.close()
}
