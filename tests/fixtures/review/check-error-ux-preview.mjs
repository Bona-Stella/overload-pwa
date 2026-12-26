import assert from 'node:assert/strict'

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
  const contains = (text, scope = 'body') => waitFor(() => evaluate(`document.querySelector(${JSON.stringify(scope)})?.innerText.includes(${JSON.stringify(text)})`), text)
  const open = async (id, expected) => {
    await send('Page.navigate', { url: url + '?errorFrame=' + id })
    await waitFor(() => evaluate(`new URLSearchParams(location.search).get('errorFrame') === ${JSON.stringify(id)}`), id)
    await contains(expected)
  }
  const noIO = async () => assert.deepEqual(await evaluate('window.errorPreviewIO'), [])
  try {
    await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
    if (reports) {
      const reporting = 'dialog[open] dialog[open]'
      const report = async id => {
        await open('report-' + id, '서비스를 지금 이용하기 어려워요.')
        await click('오류 상세')
        await click('문의하기', 'dialog[open] button')
        await contains('함께 보낼 오류 내용', reporting)
        await evaluate(`(() => {
          const area = document.querySelector('${reporting} textarea')
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(area, '홈이 열리지 않아요.')
          area.dispatchEvent(new Event('input', { bubbles: true }))
        })()`)
        await click('보내기', `${reporting} button`)
      }
      const received = async () => {
        await contains('문의를 접수했어요. 답변이 필요한 경우 가입한 이메일로 보내드려요.', '[data-screen-fixed][data-tone="success"]')
        assert.equal(await evaluate(`document.querySelectorAll('dialog[open]').length`), 1)
        await noIO()
      }
      await report('sent')
      await received()
      for (const [id, message] of [['retry', '문의를 보내지 못했어요.'], ['soon', '문의는 1분에 한 번']]) {
        await report(id)
        await contains(message, reporting)
        await click('보내기', `${reporting} button`)
        await received()
      }
      for (const [id, message] of [['daily', '문의 5건을 모두 보냈어요.'], ['open', '처리 중인 문의가 3건 있어요.'], ['account', '로그인한 계정이 바뀌었어요.']]) {
        await report(id)
        await contains(message, reporting)
        await noIO()
      }
      await open('report-guest', '서비스를 지금 이용하기 어려워요.')
      await click('오류 상세')
      await contains('문의 정보 복사', 'dialog[open]')
      await noIO()
      return
    }

    await open('snapshot', '서버 연결과 저장 결과를 자동으로 다시 확인하고 있어요.')
    await click('저장 결과 확인')
    await contains('서버 연결과 저장 결과를 자동으로 다시 확인하고 있어요.')
    await noIO()
    await open('readback', '저장된 기록은 유지돼요.')
    await waitFor(() => evaluate(`document.querySelector('[data-workout-save-status]')?.textContent === '저장 완료'`), 'confirmed save label after read failure')
    await open('unconfirmed', '요청 번호')
    assert.equal(await evaluate(`document.querySelector('dialog[open]').textContent.includes('진단 번호')`), false)
    await open('no-request', '오류 코드')
    assert.equal(await evaluate(`document.querySelector('dialog[open]').textContent.includes('요청 번호')`), false)
    await open('report-guest', '서비스를 지금 이용하기 어려워요.')
    await click('오류 상세')
    await evaluate(`Object.defineProperty(navigator, 'clipboard', { value: { writeText: async text => {
      if (window.errorPreviewClipboardDenied) throw new Error('Clipboard blocked')
      window.errorPreviewCopy = text
    } } })`)
    await click('문의 정보 복사')
    await contains('문의 정보를 복사했어요.', 'dialog[open]')
    const copied = await evaluate('window.errorPreviewCopy')
    assert.equal(copied, await evaluate(`(() => {
      const dialog = document.querySelector('dialog[open]')
      return dialog.querySelector('[id=' + JSON.stringify(dialog.getAttribute('aria-describedby')) + ']').textContent + '\\n' + dialog.querySelector('pre').textContent
    })()`))
    assert.match(copied, /오류 코드: HTTP\n이벤트: client\.http\.failed/)
    assert.match(copied, /HTTP 상태: 503/)
    assert.match(copied, /발생 시각: /)
    assert.match(copied, /앱 버전: v\d+\.\d+\.\d+ · 브라우저/)
    assert.match(copied, /요청 번호: 10000000-1111-4222-8333-000000000101/)
    assert.doesNotMatch(copied, /수집 Request ID|Stack|쿠키|이메일|\/api\//)
    await evaluate('window.errorPreviewClipboardDenied = true')
    await click('문의 정보 복사')
    await waitFor(() => evaluate("document.activeElement?.tagName === 'PRE' && getComputedStyle(document.activeElement).userSelect === 'text'"), 'selectable manual copy fallback')
    await noIO()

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

  } finally {
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: script.identifier })
  }
}
