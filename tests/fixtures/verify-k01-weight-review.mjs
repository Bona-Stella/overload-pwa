import assert from 'node:assert/strict'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { launchV22Browser, waitFor } from './v22-browser.mjs'

const [run, port = '3014'] = process.argv.slice(2)
const browser = await launchV22Browser(run, '.', { frontendPort: Number(port), shortProfile: true, captureEvidence: false })
const pending = '[aria-label="중량 검토 카드"]'
const history = '[aria-label="당시 중량 검토"]'
const frame = '[data-workout-frame]'
const sessionPath = '/api/v1/workout-sessions/'
const visible = selector => browser.evaluate(`!!document.querySelector(${JSON.stringify(selector)})?.getClientRects().length`)
const viewport = (width, height = 852) => browser.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true })
const writesSince = marker => browser.requests.slice(marker).filter(r => !['GET', 'HEAD', 'OPTIONS'].includes(r.method))
const rows = () => browser.evaluate(`[...document.querySelectorAll('${history} [data-weight-review]')].map(row => ({
  direction: row.dataset.weightReview, weight: row.querySelector('.approval-values strong')?.textContent,
  status: row.querySelector('[class*=reviewApprovalState]').textContent
}))`)

async function api(method, path, body) {
  const result = await browser.api(method, path, body)
  assert.equal(result.status, method === 'POST' ? 201 : 200, `${method} ${path}: ${JSON.stringify(result.body)}`)
  return result.body
}
async function capture(name) {
  const { data } = await browser.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
  await writeFile(join(browser.directory, `k01-${name}.png`), Buffer.from(data, 'base64'))
}
async function login() {
  await waitFor(() => visible('#auth-email'), 'login')
  await browser.input('#auth-email', 'k01-' + crypto.randomUUID() + '@example.invalid')
  await browser.click('이메일로 계속하기')
  await waitFor(() => browser.requests.some(r => r.path.endsWith('/email-otp/request') && r.status === 202), 'OTP challenge')
  const challenge = await browser.responseForLast('/api/v1/auth/email-otp/request')
  await browser.input('#auth-code', (await browser.control('otp', { issuanceId: challenge.challengeId })).code)
  await browser.click('인증하기')
  await waitFor(() => visible('[aria-label="오늘의 루틴"]'), 'authenticated home')
}

async function finishWorkout(name) {
  const { dataGeneration } = await api('GET', '/api/v1/routines')
  const { weightExerciseId, bodyweightExerciseId } = browser.evidence.catalog
  const routine = await api('POST', '/api/v1/routines', {
    id: crypto.randomUUID(), dataGeneration, name, cardioPlacements: [],
    weightPlacements: [weightExerciseId, bodyweightExerciseId].map((standardExerciseId, index) => ({
      id: crypto.randomUUID(), standardExerciseId, manufacturerId: null, loadType: index === 0 ? 'PLATE' : 'DUMBBELL',
      setCount: 1, minReps: 6, maxReps: 10, initialWeightKg: index === 0 ? '25' : '30',
    })),
  })
  await browser.send('Page.reload')
  await waitFor(() => visible('[aria-label="오늘의 루틴"]'), 'home after routine creation')
  await browser.click('오늘만 다른 루틴 선택', '[aria-label="홈"]')
  await browser.click('전체', '[aria-label="루틴 일정 필터"]')
  await waitFor(() => browser.evaluate(`(() => {
    const button = [...document.querySelectorAll('[aria-label="선택할 루틴"] button')]
      .find(item => item.querySelector('strong')?.textContent === ${JSON.stringify(name)} && !item.disabled);
    if (!button) return false;
    button.click();
    return true;
  })()`), 'new routine in home chooser')
  await browser.click('운동 시작', '[aria-label="홈"]')
  await browser.click('준비운동 완료', frame)
  await browser.click('운동 시작하기', frame)
  const { session } = await api('GET', sessionPath + 'active')
  for (const reps of [10, 5]) {
    await browser.click('1세트 이번 반복 횟수', '[data-swipe-current]')
    await browser.click('직접 입력', 'dialog[open]')
    await browser.input('dialog[open] input', String(reps))
    await browser.click('확인', 'dialog[open]')
    await browser.click('1세트 완료', '[data-swipe-current]')
    if (reps === 10) await browser.click('운동 시작하기', frame)
  }
  await browser.click('운동 종료 및 요약', frame)
  await waitFor(() => visible(pending), 'closed workout summary with frozen recommendations')
  return { sessionId: session.id, routineId: routine.id }
}

async function snapshot({ sessionId, routineId }) {
  const review = await api('GET', sessionPath + sessionId + '/weight-review')
  const record = await api('GET', sessionPath + sessionId)
  const routine = await api('GET', '/api/v1/routines/' + routineId)
  return { review, record, routine }
}

async function historyState(expected) {
  assert.deepEqual(await rows(), expected)
  assert.equal(await browser.evaluate(`document.querySelector('${history}').querySelectorAll('button,input').length`), 0)
}

async function defer(expected) {
  const marker = browser.requests.length
  await browser.evaluate(`(() => {
    window.scrollTo({top:40,behavior:'instant'});
    window.k01Before = { scroll: scrollY, nodes: [document.querySelector('[aria-label="운동 기록 요약"]').parentElement,
      document.querySelector('[aria-label="웨이트 수행"]'), document.querySelector('article > button:last-child')] };
  })()`)
  await browser.click('승인 보류', pending)
  assert.equal(await visible(pending), false)
  assert.equal(await visible('dialog[open]'), false)
  assert.deepEqual(await browser.evaluate(`(() => {
    const details = document.querySelector('${history}').closest('details');
    return [scrollY, k01Before.scroll, k01Before.nodes.every(node => node?.isConnected),
      details.open, document.activeElement === details.querySelector('summary')];
  })()`), [40, 40, true, true, true])
  await historyState(expected)
  await browser.evaluate(`document.querySelector('${history}').closest('details').querySelector('summary').click()`)
  assert.equal(await browser.evaluate(`document.querySelector('${history}').closest('details').open`), false)
  await browser.evaluate(`document.querySelector('${history}').closest('details').querySelector('summary').click()`)
  await historyState(expected)
  return { requests: browser.requests.slice(marker).map(({ method, path }) => ({ method, path })), writes: writesSince(marker) }
}

try {
  await viewport(393)
  await browser.send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Seoul' })
  await login()
  const results = []
  for (const mode of ['defer', 'partial', 'exit', 'all']) {
    const ids = await finishWorkout('K-01 ' + mode)
    const initial = await snapshot(ids)
    assert.deepEqual(initial.review.approvals, [])
    assert.deepEqual(initial.review.frozen.exercises.map(e => e.guidance.advice), ['INCREASE', 'DECREASE'])
    const approvalMarker = browser.requests.length
    if (mode === 'partial' || mode === 'all') {
      if (mode === 'partial') {
        await browser.evaluate(`document.querySelectorAll('${pending} input')[1].click()`)
        await browser.click('무게 수정', pending)
        await browser.click('−2.5', 'dialog[open]')
        await browser.click('확인', 'dialog[open]')
      }
      await browser.click(mode === 'partial' ? '선택 승인' : '전체 승인', pending)
      await browser.click('승인 확인', 'dialog[open]')
      await waitFor(() => browser.evaluate(`(() => {
        const card = document.querySelector('${pending}');
        return !document.querySelector('dialog[open]') && !!document.querySelector('${history}')
          && (card?.querySelectorAll('input:enabled').length ?? 0) === ${mode === 'all' ? 0 : 1};
      })()`), 'persisted explicit approval rendered')
      assert.deepEqual(writesSince(approvalMarker).map(r => r.path), [sessionPath + ids.sessionId + '/weight-review-approvals'])
    }
    const before = await snapshot(ids)
    assert.equal(before.review.approvals.length, { partial: 1, all: 2 }[mode] ?? 0)
    if (mode === 'partial') {
      assert.equal(before.review.approvals[0].nextWeightKg, '27.5')
      assert.equal(before.review.frozen.exercises[0].recommendedWeightKg, '30')
    }
    const expected = before.review.frozen.exercises.map((e, index) => {
      const approved = before.review.approvals.find(a => a.sessionExerciseId === e.sessionExerciseId)
      return { direction: index ? 'decrease' : 'increase', weight: `${approved?.nextWeightKg ?? e.recommendedWeightKg}kg`,
        status: approved ? (index ? '감량 완료' : '증량 완료') : '미승인' }
    })
    const layout = []
    if (mode === 'defer') {
      for (const width of [320, 393, 430]) {
        await viewport(width)
        const buttons = await browser.evaluate(`[...document.querySelectorAll('${pending} .approval-toolbar button')].map(b => {
          const rect = b.getBoundingClientRect(), css = getComputedStyle(b);
          return { label:b.textContent, x:rect.x, y:rect.y, dimensions:[rect.width,rect.height,css.borderRadius,css.fontSize,css.fontWeight,css.lineHeight], background:css.backgroundColor };
        })`)
        assert.deepEqual(buttons.map(b => b.label), ['승인 보류', '전체 승인'])
        assert.ok(buttons[0].x + buttons[0].dimensions[0] <= buttons[1].x)
        assert.equal(buttons[0].y, buttons[1].y)
        assert.deepEqual(buttons[0].dimensions, buttons[1].dimensions)
        assert.deepEqual(buttons.map(b => b.background), ['rgba(0, 0, 0, 0)', 'rgb(116, 166, 138)'])
        assert.equal(await browser.evaluate('document.documentElement.scrollWidth'), width)
        layout.push({ width, buttons })
      }
      await viewport(393)
      await capture('before')
    }
    if (mode === 'all') await historyState(expected)
    const marker = browser.requests.length
    let transition
    if (mode === 'defer' || mode === 'partial') {
      await viewport(393, 600)
      transition = await defer(expected)
      assert.deepEqual(transition.requests, [])
      await viewport(393)
      await browser.evaluate('window.scrollTo(0,0)')
      await capture(mode === 'defer' ? 'after' : 'partial-after')
    }
    await browser.click('홈으로 돌아가기')
    await browser.click('기록', 'nav')
    const card = `.recent-records .session-record-card[data-session-id="${ids.sessionId}"]`
    await waitFor(() => visible(card), 'persisted record in recent list')
    await browser.evaluate(`document.querySelector(${JSON.stringify(card)}).click()`)
    await waitFor(() => visible(history), 'read-only history in past record')
    await historyState(expected)
    const after = await snapshot(ids)
    assert.deepEqual(writesSince(marker), [])
    assert.deepEqual(after, before)
    assert.deepEqual(after.review.frozen, initial.review.frozen)
    results.push({ mode, layout, transition, writesAfterExplicitApproval: writesSince(marker).length,
      routineWeights: before.routine.weightPlacements.map(p => p.approvedWeightKg), events: before.review.approvals,
      sealedEvaluationUnchanged: true, sessionRoutineAndReviewUnchanged: true, history: expected })
    await browser.click('기록으로')
    await browser.click('홈', 'nav')
  }
  await writeFile(join(browser.directory, 'k01-evidence.json'), JSON.stringify(results, null, 2))
  console.log('PASS V58 defer, partial approval then defer, exit without approval, all approval and past record history')
} catch (error) {
  console.error(await browser.text('main'))
  throw error
} finally {
  await browser.close()
}
