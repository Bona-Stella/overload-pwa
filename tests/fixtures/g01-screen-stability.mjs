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
    startButton, settings, overview, trend, growth, exercise, reauth, emailLink, unlink, auth, setEmailLinked,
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
    await pause(220)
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
    await click('검색 목록 열기')
    ;(await until(() => visible('.growth-screen [aria-label="검색 결과"] button'), 'growth search result')).click()
    const chart = await until(() => visible('.growth-graph'), 'growth chart')
    const header = visible('.growth-latest')
    const group = visible('[aria-label="성장 추적 기간"]')
    const history = [...document.querySelectorAll('.growth-screen .app-card')].find(card => card.innerText.includes('승인 중량 변경 이력'))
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
      return account && named('대표 이메일 로그인 연결', account) && account
    }, 'account page and verified login methods')
    const proof = named('이메일로 재인증', page), addEmail = named('대표 이메일 로그인 연결', page),
      google = named('Google 로그인 추가 연결', page), device = named('로그인된 기기 관리', page)
    const proofCard = page.querySelector('#account-email-proof')
    const pauseRequest = async (trigger, path, method, peers) => {
      const held = hold(path, method)
      const observed = track(peers)
      const visual = visuals(trigger)
      try {
        trigger.click()
        await until(() => held.length, 'account request ' + path)
        const early = [spinner(trigger), visuals(trigger)]
        trigger.click()
        await pause(350)
        check('F-42 only the operated button shows delayed progress for ' + path, [
          early, spinner(trigger), visuals(trigger), observed.stable(), peers.some(spinner), held.length,
        ], [[false, visual], true, visual, true, false, 1])
      } finally { observed.stop() }
      return held
    }
    try {
      const identityList = '/api/v1/auth/identities'
      const rejected = hold(emailLink, 'POST')
      addEmail.click()
      await until(() => rejected.length, 'email change pending before reauth rejection')
      release(emailLink, 'POST', failure('EMAIL_OWNERSHIP_PROOF_REQUIRED', 409))
      await until(() => auth.getSnapshot().pending === null && page.querySelector('#account-email-proof'), 'email proof error recovery')
      check('F-42 server reauth rejection unlocks the existing controls and leaves the proof card available',
        [page.contains(addEmail), !addEmail.disabled, page.contains(proofCard), page.contains(device), auth.getSnapshot().issue?.code,
          !!page.querySelector('a[href="#account-email-proof"]')], [true, true, true, true, 'EMAIL_OWNERSHIP_PROOF_REQUIRED', false])
      await pauseRequest(addEmail, emailLink, 'POST', [proof, google, device])
      setEmailLinked(true)
      release(emailLink, 'POST')
      const link = await until(() => named('연결 상태 확인', page), 'email link check finished')
      await until(() => !link.disabled, 'read-only email action available')
      const writes = count(emailLink, 'POST')
      await pauseRequest(link, identityList, 'GET', [proof, google, device])
      release(identityList)
      await until(() => !link.disabled, 'read-only email action finished')
      check('F-41 checking an existing representative email link never writes', count(emailLink, 'POST'), writes)
      await pauseRequest(google, identityList, 'GET', [proof, link, device])
      release(identityList)
      await click('Google 연결 준비 취소')
      await pauseRequest(proof, reauth + '/request', 'POST', [link, named('Google 로그인 추가 연결', page), device])
      release(reauth + '/request', 'POST')
      const code = await until(() => visible('#account-code'), 'proof code field')
      type(code, '123456')
      await click('코드 확인')
      try {
        await until(() => auth.getSnapshot().account.contact?.emailProof?.validUntil != null, 'verified')
      } catch (error) {
        throw new Error(JSON.stringify({ issue: auth.getSnapshot().issue?.code,
          proof: auth.getSnapshot().account.contact?.emailProof,
          requests: requests.slice(-8).map(({ method, path }) => method + ' ' + path) }), { cause: error })
      }
      await click('Google 계정 연결 해제')
      const dialog = await until(() => visible('dialog[open]'), 'unlink confirmation')
      const yes = named('연결 해제', dialog), no = named('취소', dialog)
      await pauseRequest(yes, unlink, 'POST', [no, link, device])
      check('F-42 unlink keeps its modal and account cards visible during the write', [dialog.isConnected, dialog.open, page.contains(proofCard), page.contains(device)], [true, true, true, true])
      removeGoogle()
      release(unlink, 'POST')
      await until(() => auth.getSnapshot().pending === null, 'unlink completed')
      await flush()
      const last = [...page.querySelectorAll('button')].find(node => node.textContent.trim() === '연결 해제')
      check('F-42 real last-login protection stays disabled after confirmed unlink', [
        last?.disabled, !dialog.isConnected, page.contains(device), auth.getSnapshot().account.identities.length, auth.getSnapshot().issue?.code ?? null,
      ], [true, true, true, 1, null])
      await click('설정으로')
      await flush()
    } finally { release(unlink, 'POST') }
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
        watched.mounted(), notice.textContent.includes('40kg → 45kg'), notice.textContent.includes('이전 유효 기준 기록'), box.height,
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
