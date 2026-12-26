import assert from 'node:assert/strict'

const groups = {
  '네트워크·서버': [
    ['인터넷 연결 실패', '인터넷 연결을 확인해 주세요.'],
    ['서버 연결 실패', '홈을 불러오지 못했어요.'],
    ['요청 Timeout', '응답을 기다리는 시간이 길어졌어요.'],
    ['HTTP 500', '서비스가 요청을 처리하지 못했어요.'],
    ['HTTP 502', '서비스 응답을 받아오지 못했어요.'],
    ['HTTP 503', '서비스를 지금 이용하기 어려워요.'],
    ['HTTP 504', '서비스 응답이 늦어졌어요.'],
    ['HTTP 429', '지금은 더 요청할 수 없어요.'],
  ],
  '인증·권한': [
    ['로그인 만료', '로그인 상태를 다시 확인해 주세요.'],
    ['권한 부족', '이 기능을 사용할 권한이 없어요.'],
    ['편집권 충돌', '운동 편집 권한'],
    ['상태 충돌', '최신 상태를 확인해 주세요.'],
  ],
  '운동 저장·복구': [
    ['운동 시작 상태 미확인', '운동 시작 상태 확인'],
    ['SNAPSHOT 저장 결과 미확인', '저장 결과 확인'],
    ['FINISH 저장 결과 미확인', '운동 종료 상태 확인'],
    ['저장 성공 후 조회 실패', '운동 정보 다시 조회'],
    ['IndexedDB 저장 실패', '입력을 저장하지 못했어요'],
  ],
  '앱·PWA': [
    ['앱 초기화 실패', '앱 화면을 열지 못했어요'],
    ['React 렌더링 오류', '앱 화면을 열지 못했어요'],
    ['Service Worker 업데이트 실패', '업데이트를 완료하지 못했어요.'],
    ['업데이트 적용 보류', '업데이트를 잠시 미뤘어요.'],
  ],
  '오류 상세': [
    ['진단 수집 성공', '문의 정보 복사'],
    ['진단 수집 미확인', '문의 정보 복사'],
    ['요청 번호가 없는 오류', '문의 정보 복사'],
    ['문의 정보 복사', '문의 정보 복사'],
  ],
  '오류 제보': ['접수 성공', '전송 실패 후 재전송', '1분 제한', '하루 5건 제한', '처리 중 3건 제한', '계정 변경', '로그인 전·데모']
    .map(label => [label, '서비스를 지금 이용하기 어려워요.']),
}

export async function checkErrorUxPreview({ evaluate, send, waitFor, click, url }, reports = false) {
  await send('Page.enable')
  const script = await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    window.errorPreviewIO = []
    const track = operation => { top.errorPreviewIO.push(operation); throw new Error('Unexpected Preview IO: ' + operation) }
    IDBFactory.prototype.open = () => track('IndexedDB open')
    IDBFactory.prototype.deleteDatabase = () => track('IndexedDB delete')
    ServiceWorkerContainer.prototype.register = () => track('Worker register')
    Storage.prototype.setItem = () => track('persistent storage write')
    Storage.prototype.removeItem = () => track('persistent storage removal')
    Object.defineProperty(document, 'cookie', { get: () => track('cookie read'), set: () => track('cookie write') })
  ` })
  const frame = 'document.querySelector("iframe")'
  const inner = `${frame}?.contentDocument`
  const frameButton = (label, selector = 'button') => waitFor(() => evaluate(`(() => {
    const button = [...(${inner}?.querySelectorAll(${JSON.stringify(selector)}) ?? [])].find(b => !b.disabled && b.getClientRects().length && b.innerText.trim() === ${JSON.stringify(label)})
    if (!button) return false
    button.click()
    return true
  })()`), label)
  const contains = (text, scope = 'body') => waitFor(() => evaluate(`${inner}?.querySelector(${JSON.stringify(scope)})?.innerText.includes(${JSON.stringify(text)})`), text)
  async function choose(label, expected) {
    await click(label, '[aria-label="오류 유형"] button')
    await waitFor(() => evaluate(`${frame}?.title === ${JSON.stringify(label + ' 검수')}`), label + ' frame')
    await contains(expected)
    assert.equal(await evaluate('document.querySelectorAll(\'[aria-label="오류 유형"] button[aria-pressed="true"]\').length'), 1)
    assert.equal(await evaluate('document.querySelector(\'[aria-label="오류 유형"] button[aria-pressed="true"]\').textContent'), label)
  }
  try {
    await send('Page.navigate', { url: url + '?tier=PLUS' })
    await waitFor(() => evaluate(`(() => {
      const link = [...document.querySelectorAll('nav[aria-label="검수 기능"] a')].find(a => a.textContent === '오류 안내·복구')
      if (!link) return false
      link.click()
      return true
    })()`), 'existing preview link')
    await waitFor(() => evaluate('new URLSearchParams(location.search).get("tier") === "PLUS" && !!document.querySelector(\'[aria-label="오류 분류"]\')'), 'route and tier')
    assert.ok(await evaluate('Array.isArray(window.errorPreviewIO)'), 'Preview I/O instrumentation started before application scripts')

    if (reports) {
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      await click('오류 제보', '[aria-label="오류 분류"] button')
      const reporting = 'dialog[open] dialog[open]'
      const report = async index => {
        await choose(...groups['오류 제보'][index])
        await frameButton('오류 상세')
        await frameButton('문의하기', 'dialog[open] button')
        await contains('함께 보낼 오류 내용', reporting)
        await evaluate(`(() => {
          const area = ${inner}.querySelector('${reporting} textarea'), view = ${frame}.contentWindow
          Object.getOwnPropertyDescriptor(view.HTMLTextAreaElement.prototype, 'value').set.call(area, '홈이 열리지 않아요.')
          area.dispatchEvent(new view.Event('input', { bubbles: true }))
        })()`)
        await frameButton('보내기', `${reporting} button`)
      }
      const received = async () => {
        await contains('문의를 접수했어요. 답변이 필요한 경우 가입한 이메일로 보내드려요.', '[data-screen-fixed][data-tone="success"]')
        assert.equal(await evaluate(`${inner}.querySelectorAll('dialog[open]').length`), 1)
      }
      await report(0)
      await received()
      for (const [index, message] of [[1, '문의를 보내지 못했어요.'], [2, '문의는 1분에 한 번']]) {
        await report(index)
        await contains(message, reporting)
        await frameButton('보내기', `${reporting} button`)
        await received()
      }
      for (const [index, message] of [[3, '문의 5건을 모두 보냈어요.'], [4, '처리 중인 문의가 3건 있어요.'], [5, '로그인한 계정이 바뀌었어요.']]) {
        await report(index)
        await contains(message, reporting)
      }
      await choose(...groups['오류 제보'][6])
      await frameButton('오류 상세')
      await contains('문의 정보 복사', 'dialog[open]')
      assert.deepEqual(await evaluate('window.errorPreviewIO'), [])
      return
    }

    for (const width of [320, 393, 1280]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 500 })
      for (const [group, all] of Object.entries(groups)) {
        await click(group, '[aria-label="오류 분류"] button')
        const cases = width === 393 ? all : group === '운동 저장·복구' ? [all[2], all[4]] : all.slice(-1)
        for (const [label, expected] of cases) {
          await choose(label, expected)
          assert.equal(await evaluate(`(() => {
            const inner = ${inner}, win = ${frame}.contentWindow
            return inner.documentElement.scrollWidth <= win.innerWidth && document.documentElement.scrollWidth <= ${width}
          })()`), true, `${width}px ${label}`)
        }
      }
    }

    await click('운동 저장·복구', '[aria-label="오류 분류"] button')
    await choose(...groups['운동 저장·복구'][1])
    await contains('이 기기에 저장한 운동 기록은 유지돼요.', 'dialog[open]')
    await frameButton('오류 상세', 'dialog[open] button')
    await contains('문의 정보 복사', 'dialog[open]')
    await frameButton('닫기', 'dialog[open] dialog[open] [data-dialog-actions] button')
    await frameButton('저장 결과 확인', 'dialog[open] button')
    await contains('필요한 저장을 완료했습니다.', 'dialog[open]')
    await choose(...groups['운동 저장·복구'][3])
    await contains('저장된 기록은 유지돼요.', 'dialog[open]')
    await waitFor(() => evaluate(`${inner}.querySelector('[data-workout-save-status]')?.textContent === '저장 완료'`), 'confirmed save label after read failure')

    await click('오류 상세', '[aria-label="오류 분류"] button')
    await choose(...groups['오류 상세'][0])
    await contains('진단 번호', 'dialog[open]')
    await choose(...groups['오류 상세'][1])
    await contains('요청 번호', 'dialog[open]')
    assert.equal(await evaluate(`${inner}.querySelector('dialog[open]').textContent.includes('진단 번호')`), false)
    await choose(...groups['오류 상세'][2])
    assert.equal(await evaluate(`${inner}.querySelector('dialog[open]').textContent.includes('요청 번호')`), false)
    await choose(...groups['오류 상세'][3])
    await evaluate(`(() => {
      const target = ${frame}.contentWindow
      Object.defineProperty(target.navigator, 'clipboard', { value: { writeText: async text => {
        if (target.errorPreviewClipboardDenied) throw new Error('Clipboard blocked')
        target.errorPreviewCopy = text
      } } })
    })()`)
    await frameButton('문의 정보 복사')
    await contains('문의 정보를 복사했어요.', 'dialog[open]')
    const copied = await evaluate(`${frame}.contentWindow.errorPreviewCopy`)
    assert.equal(copied, await evaluate(`(() => {
      const dialog = ${inner}.querySelector('dialog[open]')
      return dialog.querySelector('[id=' + JSON.stringify(dialog.getAttribute('aria-describedby')) + ']').textContent + '\\n' + dialog.querySelector('pre').textContent
    })()`))
    assert.match(copied, /오류 코드: HTTP\n이벤트: client\.http\.failed/)
    assert.match(copied, /HTTP 상태: 502/)
    assert.match(copied, /발생 시각: /)
    assert.match(copied, /앱 버전: v\d+\.\d+\.\d+ · 브라우저/)
    assert.match(copied, /요청 번호: 10000000-1111-4222-8333-000000000101/)
    assert.match(copied, /진단 번호: 10000000-1111-4222-8333-000000000103/)
    assert.doesNotMatch(copied, /수집 Request ID|Stack|쿠키|이메일|\/api\//)
    await evaluate(`${frame}.contentWindow.errorPreviewClipboardDenied = true`)
    await frameButton('문의 정보 복사')
    await waitFor(() => evaluate(`${inner}.activeElement?.tagName === 'PRE' && ${frame}.contentWindow.getComputedStyle(${inner}.activeElement).userSelect === 'text'`), 'selectable manual copy fallback')

    const go = async scenario => {
      await send('Page.navigate', { url: url + '?updateFrame=' + scenario })
      await waitFor(() => evaluate(`new URLSearchParams(location.search).get('updateFrame') === ${JSON.stringify(scenario)} && !!document.querySelector('[aria-label="앱 관리"]')`), scenario)
    }
    for (const width of [320, 393, 1280]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 640, deviceScaleFactor: 1, mobile: width < 500 })
      await go('current')
      const height = await evaluate(`document.querySelector('[aria-label="앱 관리"]').offsetHeight`)
      await go('policy')
      assert.equal(await evaluate(`document.querySelector('[aria-label="앱 관리"]').offsetHeight`), height)
      await click('오류 상세', '[aria-label="앱 관리"] button')
      await waitFor(() => evaluate(`document.querySelector('dialog[open] pre')?.textContent.includes('오류 코드: POLICY')`), 'settings detail')
      await click('닫기', 'dialog[open] [data-dialog-actions] button')
      await waitFor(() => evaluate(`document.activeElement.textContent === '오류 상세'`), 'settings focus restored')
      await click('다시 확인', '[aria-label="앱 관리"] button')
      for (const scenario of ['download', 'required-download']) {
        await go(scenario)
        await click('오류 상세', 'dialog[open] .notice.error button')
        await waitFor(() => evaluate(`(() => {
          const dialog = [...document.querySelectorAll('dialog[open]')].at(-1), area = dialog.querySelector('pre')
          const buttons = [...dialog.querySelectorAll('[data-dialog-actions] button')]
          return area?.textContent.includes('오류 코드: DOWNLOAD') && area.scrollWidth <= area.clientWidth
            && buttons.length === 2 && buttons[0].offsetWidth === buttons[1].offsetWidth
        })()`), 'update detail fits viewport')
        await click('닫기', 'dialog[open] dialog[open] [data-dialog-actions] button')
        await waitFor(() => evaluate(`document.querySelectorAll('dialog[open]').length === 1 && document.activeElement.textContent === '오류 상세'`), 'update focus restored')
        await click('업데이트 다시 시도', 'dialog[open] button')
      }
    }

    await send('Page.navigate', { url: url + '?errors=1&error=copy&tier=PLUS' })
    await contains('문의 정보 복사')
    await click('초기화')
    assert.equal(await evaluate(`!!${frame}`), false)
    assert.equal(await evaluate('new URLSearchParams(location.search).has("error")'), false)
    assert.deepEqual(await evaluate('errorPreviewIO'), [])
    await send('Page.navigate', { url: url + '?errors=1&error=http-504&tier=TEST' })
    await contains('서비스 응답이 늦어졌어요.')
    assert.equal(await evaluate('document.querySelector(\'[aria-label="오류 유형"] button[aria-pressed="true"]\').textContent'), 'HTTP 504')
    assert.deepEqual(await evaluate('errorPreviewIO'), [])
  } finally {
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script.identifier })
  }
}
