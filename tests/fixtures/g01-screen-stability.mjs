import { settlePage } from './page-settled.mjs'

const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

function visuals(node) {
  const { color, backgroundColor, borderTopColor, borderTopWidth, opacity } = getComputedStyle(node)
  return [color, backgroundColor, borderTopColor, borderTopWidth, opacity]
}

function track(nodes) {
  const describe = node => {
    const { x, y, width, height } = node.getBoundingClientRect()
    return [node.isConnected, node.checkVisibility({ checkOpacity: true }), x, y, width, height, visuals(node)]
  }
  const before = nodes.map(describe)
  let removed = 0
  // Capture transient removals even when a component is present at both sample times.
  const observer = new MutationObserver(records => {
    for (const record of records) for (const node of record.removedNodes) {
      if (nodes.some(tracked => tracked === node || node.contains(tracked))) removed++
    }
  })
  observer.observe(document.body, { subtree: true, childList: true })
  return {
    stable: () => removed === 0 && JSON.stringify(nodes.map(describe)) === JSON.stringify(before),
    mounted: () => removed === 0 && nodes.every(node => node.isConnected && node.checkVisibility()),
    stop: () => observer.disconnect(),
  }
}

export function screenStability(env) {
  const { button, check, count, flush, hold, release, response, tap, until, visible, requests,
    startButton, settings, overview, trend, growth, exercise, reauth, unlink, auth,
    removeGoogle, saveSettings, benchmarkPath, setBenchmark } = env
  const named = (label, root = document) => [...root.querySelectorAll('button')].find(node =>
    node.checkVisibility() && (node.getAttribute('aria-label') === label || node.textContent.trim() === label))
  const click = async label => (await until(() => button(label), label)).click()
  const settingsLink = async text => (await until(() => [...document.querySelectorAll('button')].find(node =>
    node.checkVisibility() && !node.disabled && node.innerText.includes(text)), text)).click()
  const failure = (code, status) => response({ code }, status)
  const spinner = node => !!node.querySelector('[data-button-spinner]')
  // The layout viewport may include a classic vertical scrollbar that the content area excludes.
  const pageFits = () => document.documentElement.scrollWidth === document.documentElement.clientWidth
  const openTab = async name => {
    const selected = () => visible('nav button[data-tab="' + name + '"][aria-current="page"]')
    if (selected()) return
    const collapsed = visible('nav[data-collapsed="true"] [aria-current="page"]')
    if (collapsed) await tap(collapsed.dataset.tab)
    await tap(name)
    await until(selected, name + ' tab selected')
  }
  const type = (input, text) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }

  async function activity() {
    await openTab('history')
    await click('운동 현황')
    const chart = await until(() => visible('.activity-trend-canvas'), 'week chart')
    const summary = visible('[aria-label="운동량 요약"]')
    const achievement = visible('[aria-label="주간 루틴 달성 날짜"]')
    const marks = [...achievement.querySelectorAll('[data-week-info]')]
    check('F-44 activity uses the Home achievement sizes', marks.map(node => getComputedStyle(node).fontSize),
      marks.map(node => ['complete', 'missed'].includes(node.dataset.state) ? '17px' : '13px'))
    const volume = named('총중량')
    await click('총중량')
    await until(() => volume.getAttribute('aria-pressed') === 'true', 'volume metric')
    await settlePage()
    const watched = track([chart, summary, volume, achievement, achievement.nextElementSibling])
    try {
      const week = named('주간'), month = named('월간')
      const dates = summary.innerText
      const style = visuals(month)
      const reads = hold(overview), series = hold(trend)
      month.click()
      await until(() => reads.length && series.length, 'month parallel reads')
      month.click()
      const early = [spinner(month), watched.stable(), visuals(month)]
      release(overview)
      await pause(380)
      check('F-24 monthly overview cannot publish before the trend, while CSS and nodes stay stable', [
        innerWidth, pageFits(), early, watched.stable(), week.getAttribute('aria-pressed'), dates === summary.innerText,
        spinner(month), visuals(month), series.length, reads.length,
      ], [393, true, [false, true, style], true, 'true', true, true, style, 1, 1])
      release(trend)
      await until(() => month.getAttribute('aria-pressed') === 'true', 'atomic month')
      check('F-24 chart and metric DOM survive response with matching new period data', [
        watched.mounted(), dates !== summary.innerText, chart.querySelectorAll('[data-activity-point]').length < 7,
        volume.getAttribute('aria-pressed'),
      ], [true, true, true, 'true'])
      // A superseded calendar read can resolve after the current month is selected.
      const old = hold(trend)
      await click('이전 기간')
      await until(() => old.length, 'earlier trend')
      await click('주간')
      await until(() => week.getAttribute('aria-pressed') === 'true', 'return to cached week')
      check('F-24 switching back cancels the late previous-period trend', old[0].signal.aborted, true)
      release(trend)
      await flush()
      check('F-24 late response cannot replace the week chart', [chart.querySelectorAll('[data-activity-point]').length, week.getAttribute('aria-pressed')], [7, 'true'])

      const broken = hold(trend)
      await click('이전 기간')
      await until(() => broken.length, 'failing trend')
      release(trend, 'GET', failure('INTERNAL_SERVER_ERROR', 500))
      const retry = await until(() => visible('.record-screen [data-refresh]'), 'activity retry')
      check('F-24 trend HTTP 500 keeps the committed week visible', [watched.mounted(), dates === summary.innerText], [true, true])
      retry.click()
      await until(() => !visible('.record-screen [data-refresh]') && chart.querySelectorAll('[data-activity-point]').length === 7, 'successful trend retry')
      await click('기록으로')
    } finally { watched.stop() }
  }

  async function growthHistory() {
    await click('성장 추적')
    ;(await until(() => visible('.growth-screen [aria-label="검색 결과"] button'), 'growth search result')).click()
    const chart = await until(() => visible('.growth-graph'), 'growth chart')
    const header = visible('.growth-latest')
    const group = visible('[aria-label="성장 추적 기간"]')
    const history = [...document.querySelectorAll('.growth-screen .app-card')].find(card => card.innerText.includes('중량 변화 이력'))
    const untouched = named('전체', group), three = named('3개월', group), six = named('6개월', group), one = named('1개월', group)
    const watched = track([chart, header, history, untouched, group])
    const path = growth + '/' + exercise
    try {
      const reads = hold(path)
      six.click()
      await until(() => reads.length, 'six-month request')
      const early = [spinner(six), watched.stable()]
      await pause(340)
      six.click()
      check('F-24 growth preserves the old chart, labels, CSS, and history throughout the wait', [
        early, watched.stable(), spinner(six), three.getAttribute('aria-pressed'), header.innerText.includes('50'), reads.length,
      ], [[false, true], true, true, 'true', true, 1])
      one.click()
      await until(() => reads.length === 2, 'one-month superseding request')
      check('F-24 growth aborts the earlier period', reads[0].signal.aborted, true)
      reads[1].resolve(reads[1].reply)
      await until(() => header.innerText.includes('45'), 'one-month history committed')
      release(path)
      await flush()
      check('F-24 growth rejects late six-month data without replacing card or chart', [
        watched.mounted(), one.getAttribute('aria-pressed'), header.innerText.includes('45'),
      ], [true, 'true', true])
      const broken = hold(path)
      untouched.click()
      await until(() => broken.length, 'failed all-time history')
      release(path, 'GET', failure('INTERNAL_SERVER_ERROR', 500))
      const retry = await until(() => visible('.growth-screen [data-refresh]'), 'growth retry')
      check('F-24 growth HTTP 500 retains the committed period', [one.getAttribute('aria-pressed'), watched.mounted()], ['true', true])
      retry.click()
      await until(() => untouched.getAttribute('aria-pressed') === 'true' && header.innerText.includes('60'), 'retry commits all-time history')
      three.click()
      await until(() => three.getAttribute('aria-pressed') === 'true', 'fast growth switch')
      check('F-24 fast growth switch keeps cards and skips the spinner', [watched.mounted(), spinner(three)], [true, false])
      await click('기록으로')
      await until(() => visible('.record-screen[data-tab-overview]'), 'record root before another tab')
    } finally { watched.stop() }
  }

  async function restAlerts() {
    await openTab('settings')
    await settingsLink('휴식 타이머 알림')
    await until(() => visible('[aria-label="휴식 타이머 알림"]'), 'rest alerts panel')
    const target = named('상단 상태 영역')
    const bottom = named('하단 휴식 영역'), sample = named('효과음 미리듣기'), threshold = named('10초 전'), preview = named('알림 미리보기')
    const watched = track([bottom, sample, threshold, preview])
    try {
      const writes = hold(settings, 'PATCH')
      const from = requests.length
      target.click()
      await until(() => writes.length, 'rest alert delayed PATCH')
      target.click()
      bottom.click()
      await pause(360)
      check('F-28 alert peers keep CSS, layout, and DOM while saving is locked', [
        watched.stable(), target.getAttribute('aria-checked'), bottom.disabled, count(settings, 'PATCH', from),
      ], [true, 'false', true, 1])
      const saved = await writes[0].reply.clone().json()
      saveSettings(saved)
      release(settings, 'PATCH')
      await until(() => !target.disabled, 'alert saved')
      check('F-28 fast/slow saving preserves peer styling after completion', watched.stable(), true)

      const conflict = hold(settings, 'PATCH')
      target.click()
      await until(() => conflict.length, 'second PATCH')
      release(settings, 'PATCH', failure('WRITE_CONFLICT', 409))
      const recover = await until(() => button('최신 설정 확인'), 'conflict recovery')
      check('F-28 rejected version keeps the draft and peer controls', [target.getAttribute('aria-checked'), watched.mounted()], ['true', true])
      recover.click()
      await click('변경 사항 저장')
      await until(() => !target.disabled && !button('변경 사항 저장'), 'retry after latest version')
      const flash = named('화면 깜빡임')
      if (flash.getAttribute('aria-checked') !== 'true') {
        flash.click()
        await until(() => !flash.disabled && flash.getAttribute('aria-checked') === 'true', 'flash enabled')
      }
      flash.click()
      await until(() => !flash.disabled && flash.getAttribute('aria-checked') === 'false' &&
        document.querySelector('[aria-label="알림 표시 위치"]')?.closest('[data-settings-reveal]')?.inert,
      'dependent flash controls become inert when turned off')
      check('F-28 real dependent change preserves unrelated action', [sample.isConnected, sample.disabled], [true, false])
      await click('설정으로')
    } finally { watched.stop() }
  }

  async function account() {
    await openTab('settings')
    ;(await until(() => named('내 계정'), 'account entry')).click()
    const page = await until(() => {
      const account = visible('[aria-label="계정 설정"]')
      return account && named('이메일 변경', account) && account
    }, 'account page and verified login methods')
    const device = named('로그인된 기기 관리', page)
    const proof = hold(reauth + '/request', 'POST')
    try {
      await click('Google 계정 연결 해제')
      const issue = await until(() => named('인증코드 요청', page), 'inline proof request')
      issue.click()
      await until(() => proof.length, 'proof request')
      issue.click()
      await pause(350)
      check('F-42 only one request while awaiting proof', [proof.length, spinner(issue), device.isConnected], [1, true, true])
      release(reauth + '/request', 'POST')
      const code = await until(() => visible('#account-code'), 'proof code field')
      type(code, '123456')
      await click('확인')
      const yes = await until(() => named('연결 해제', page), 'inline unlink confirmation')
      check('F-42 proof alone cannot unlink Google', count(unlink, 'POST'), 0)
      const pending = hold(unlink, 'POST')
      yes.click()
      await until(() => pending.length, 'unlink pending')
      yes.click()
      check('F-42 keeps confirmation and devices stable during unlink', [pending.length, yes.isConnected, device.isConnected], [1, true, true])
      removeGoogle()
      release(unlink, 'POST')
      await until(() => auth.getSnapshot().pending === null && named('Google 계정 연결', page), 'unlink completed')
      check('F-42 only the required email remains', auth.getSnapshot().account.identities.map(i => i.provider), ['email'])
      // The address handling that closes this page lives in AuthProvider, which the fixture leaves out.
      auth.closeAccount()
      await flush()
    } finally {
      release(reauth + '/request', 'POST')
      release(unlink, 'POST')
    }
  }

  async function recommendation() {
    await openTab('home')
    ;(await until(startButton, 'workout start available')).click()
    await click('준비운동 완료')
    const notice = await until(() => visible('[data-direction="increase"]'), 'benchmark reminder')
    const footer = visible('[data-workout-frame] footer')
    const watched = track([notice, footer])
    const bannerHeight = notice.getBoundingClientRect().height
    const footerBottom = footer.getBoundingClientRect().bottom
    try {
      const path = benchmarkPath()
      const read = hold(path)
      await click('운동 시작하기')
      await click('1세트 완료')
      await until(() => read.length, 'snapshot version benchmark read')
      await pause(1100)
      const box = notice.getBoundingClientRect()
      check('F-39 previous benchmark survives elapsed time and an unsettled snapshot-version reread', [
        watched.mounted(), notice.textContent.includes('40kg → 45kg'), notice.textContent.includes('이전 기준 기록'), box.height,
        footer.getBoundingClientRect().bottom,
      ], [true, true, true, bannerHeight, footerBottom])
      release(path, 'GET', failure('INTERNAL_SERVER_ERROR', 500))
      await pause(150)
      check('F-39 transient error retains the same recommendation and footer', watched.mounted(), true)
      setBenchmark(false)
      window.dispatchEvent(new Event('online'))
      await until(() => !notice.isConnected, 'ineligible benchmark on confirmed read')
      setBenchmark(true)
      window.dispatchEvent(new Event('online'))
      const shown = await until(() => visible('[data-direction="increase"]'), 'valid benchmark restored')
      await click('중량 안내 숨기기')
      window.dispatchEvent(new Event('online'))
      await pause(330)
      check('F-39 an explicit X remains dismissed after a fresh valid response', [shown.isConnected, !!visible('[data-direction="increase"]')], [false, false])
    } finally { watched.stop() }
  }
  return [activity, growthHistory, restAlerts, account, recommendation]
}
