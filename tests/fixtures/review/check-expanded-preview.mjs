import assert from 'node:assert/strict'
import { checkCompletedEligibility } from './check-completed-eligibility.mjs'
import { previewReleaseNotes } from './pwa-update-notes.ts'

export async function checkExpandedPreview({ evaluate, send, waitFor, click, url }) {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    const forbidden = name => () => { throw Error('Unexpected preview access: ' + name) }
    for (const method of ['open', 'deleteDatabase']) IDBFactory.prototype[method] = forbidden('IndexedDB.' + method)
    if (window.ServiceWorkerContainer) ServiceWorkerContainer.prototype.register = forbidden('Service Worker registration')
    Storage.prototype.setItem = forbidden('persistent state')
    Storage.prototype.removeItem = forbidden('persistent state')
    Object.defineProperty(document, 'cookie', { get: forbidden('cookie read'), set: forbidden('cookie write') })
  ` })
  const text = message => waitFor(() => evaluate(`document.body.innerText.includes(${JSON.stringify(message)})`), message)
  const frame = "document.querySelector('iframe')?.contentDocument"
  const frameText = message => waitFor(() => evaluate(`${frame}?.body?.innerText.includes(${JSON.stringify(message)})`), message)
  const select = async (selector, value) => {
    await waitFor(() => evaluate(`!!document.querySelector(${JSON.stringify(selector)})`), selector)
    await evaluate(`(() => {
      const input = document.querySelector(${JSON.stringify(selector)})
      input.value = ${JSON.stringify(value)}
      input.dispatchEvent(new Event('change', { bubbles: true }))
    })()`)
  }
  const frameClick = label => waitFor(() => evaluate(`(() => {
    const button = [...(${frame}?.querySelectorAll('button') ?? [])].find(button => button.innerText.trim() === ${JSON.stringify(label)} && !button.disabled)
    if (!button) return false
    button.click()
    return true
  })()`), label)
  const appAction = `${frame}.querySelector('[aria-label="앱 관리"] small').parentElement.parentElement.querySelector('button')`
  const inspectVersionFrames = async () => {
    const motion = value => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] })
    await motion('no-preference')
    for (const response of [0, 100, 299, 300, 301, 950]) {
      await click('초기화')
      await frameText('v0.1.0')
      await evaluate(`(() => {
        const window = ${frame}.defaultView
        const realTimeout = window.setTimeout.bind(window), realClear = window.clearTimeout.bind(window)
        const timers = new Map()
        let time = 0, id = 0
        window.setTimeout = (callback, delay, ...args) => {
          if (![300, 650].includes(delay)) return realTimeout(callback, delay, ...args)
          timers.set(--id, { at: time + (delay === 650 ? ${response} : delay), callback: () => callback(...args) })
          return id
        }
        window.clearTimeout = key => key < 0 ? timers.delete(key) : realClear(key)
        window.versionTimers = timers
        window.advanceVersion = target => {
          const due = [...timers].filter(([, timer]) => timer.at <= target).sort((a, b) => a[1].at - b[1].at)
          time = target
          for (const [key, timer] of due) if (timers.delete(key)) timer.callback()
        }
        const action = ${appAction}
        window.versionFrames = []
        new MutationObserver(() => window.versionFrames.push(action.textContent))
          .observe(action, { subtree: true, childList: true, characterData: true })
        action.click()
        action.click()
      })()`)
      await waitFor(() => evaluate(`${frame}.defaultView.versionTimers?.size === 2`), 'one response and one pending timer')
      const advance = time => evaluate(`new Promise(resolve => {
        ${frame}.defaultView.advanceVersion(${time})
        requestAnimationFrame(() => requestAnimationFrame(resolve))
      })`)
      assert.equal(await evaluate(`${appAction}.getAttribute('aria-disabled')`), 'true')
      assert.equal(await evaluate(`${appAction}.innerText.trim()`), '버전 확인')
      await advance(Math.min(299, response))
      if (response >= 300) assert.equal(await evaluate(`${appAction}.innerText.trim()`), '버전 확인')
      if (response > 300) {
        await advance(300)
        await frameText('확인 중')
        const samples = await evaluate(`(() => {
          const label = ${appAction}.firstElementChild
          const dots = label.querySelector('[aria-hidden=true]')
          const animations = dots.getAnimations({ subtree: true })
          if (animations.length !== 2) return { animations: animations.length,
            reduced: dots.ownerDocument.defaultView.matchMedia('(prefers-reduced-motion: reduce)').matches }
          for (const animation of animations) animation.pause()
          return [0, 449, 451, 899, 901, 1349, 1351].map(time => {
            for (const animation of animations) animation.currentTime = time
            return { visible: [...dots.children].map(node => getComputedStyle(node).opacity), x: label.getBoundingClientRect().x,
              width: dots.getBoundingClientRect().width, height: label.closest('button').getBoundingClientRect().height }
          })
        })()`)
        assert.ok(Array.isArray(samples), JSON.stringify(samples))
        assert.deepEqual(samples.map(sample => sample.visible.join('')), ['00', '00', '10', '10', '11', '11', '00'])
        assert.ok(samples.every(sample => sample.x === samples[0].x && sample.width === samples[0].width && sample.height === samples[0].height))
        await motion('reduce')
        assert.deepEqual(await evaluate(`[...${appAction}.querySelector('span[aria-hidden=true]').children].map(node => getComputedStyle(node).opacity)`), ['1', '1'])
        await motion('no-preference')
      }
      await advance(response)
      await waitFor(() => evaluate(`!!${appAction}.querySelector('[data-feedback-icon="check"]')`), 'latest feedback without a delay')
      if (response <= 300) assert.equal(await evaluate(`${frame}.defaultView.versionFrames.some(text => text.startsWith('확인 중'))`), false)
    }
    await click('초기화')
    await frameText('v0.1.0')
  }
  const layout = async width => {
    assert.equal(await evaluate(`document.documentElement.scrollWidth <= ${width}`), true, 'preview fits ' + width)
    assert.equal(await evaluate(`(() => {
      const frame = document.querySelector('iframe')
      const child = frame?.contentDocument?.documentElement
      return !child || child.scrollWidth <= frame.clientWidth
    })()`), true, 'service UI fits frame')
  }
  const weekEditor = 'form[aria-label="주간 일정 편집"]'
  const checkDeloadSchedule = async (day, width) => {
    const extension = day >= 8
    const dates = extension ? ['2026-12-14', '2026-12-15', '2026-12-16']
      : ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']
    const readGrid = selector => evaluate(`(() => {
      const first = document.querySelector(${JSON.stringify(selector)});
      const grid = first.parentElement;
      const cells = [...grid.children];
      const blanks = cells.filter(cell => cell.hasAttribute('data-week-empty'));
      return { dates: cells.filter(cell => cell.matches('button')).map(cell => cell.ariaLabel.slice(0, 10)),
        columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length, empty: blanks.length,
        disabled: blanks.every(cell => cell.ariaHidden === 'true' && cell.tabIndex === -1 &&
          !cell.matches('button,[aria-pressed],[aria-current],[data-week-day]') && !cell.querySelector('button, [tabindex]') &&
          [...cell.children].every(item => item.textContent === '–') && getComputedStyle(cell).pointerEvents === 'none') };
    })()`)
    const horizontal = { dates, columns: 7, empty: extension ? 4 : 0, disabled: true }
    assert.deepEqual(await readGrid('[aria-label="디로딩 홈"] [aria-label="이번 주 일정"] button[aria-pressed]'), horizontal)
    await click('루틴')
    assert.deepEqual(await readGrid('[aria-label="가로 주간 일정"] button[data-week-day]'), horizontal)
    if (extension) assert.equal(await evaluate(`document.querySelectorAll('[aria-label="가로 주간 일정"] [data-week-info][data-state=rest]').length`), 3)
    await click('세로 일정 보기')
    assert.deepEqual(await readGrid('[aria-label="세로 주간 일정"] button[data-week-day]'), { ...horizontal, columns: 1, empty: 0 })
    if (extension) assert.equal(await evaluate(`document.querySelectorAll('[aria-label="세로 주간 일정"] [data-rest-icon]').length`), 3)
    await click('주간 일정 편집')
    assert.deepEqual(await evaluate(`(() => {
      const editor = document.querySelector('${weekEditor}');
      const days = [...editor.querySelectorAll('button[data-dropdown-label$="요일 루틴"]')];
      return { title: editor.querySelector('header h1')?.textContent, back: editor.querySelector('header button')?.ariaLabel,
        headerButtons: editor.querySelectorAll('header button').length, notice: editor.innerText.includes('저장 즉시 적용'),
        preset: !!editor.querySelector('[data-dropdown-label="편집할 주간 일정"]'),
        weekdays: days.map(button => button.closest('[data-dropdown]').previousElementSibling.textContent),
        locked: days.filter(button => button.disabled).length };
    })()`), { title: '주간 일정 편집', back: '루틴으로', headerButtons: 1, notice: false, preset: false,
      weekdays: (extension ? ['월', '화', '수'] : ['월', '화', '수', '목', '금', '토', '일']).map(name => name + '요일'),
      locked: extension ? day - 8 : day - 1 })
    await layout(width)
    if (day === 8 && width === 393) {
      const selected = '[data-dropdown-label="화요일 루틴"]'
      await evaluate(`document.querySelector('${selected}').click()`)
      const option = `${weekEditor} [role="option"][data-value]:not([data-value=""])`
      const routine = await evaluate(`document.querySelector('${option}').textContent.trim()`)
      await click(routine, option)
      await click('루틴으로', weekEditor + ' header button')
      await text('일정 배정 변경을 버릴까요?')
      await click('취소', 'dialog button')
      assert.equal(await evaluate(`document.querySelector('${selected}').innerText.trim()`), routine)
      await click('일정 저장')
      await click('저장', 'dialog button')
      await waitFor(() => evaluate(`!document.querySelector('${weekEditor}')`), 'saved extension assignment')
      const info = '[aria-label="루틴 주간 일정"] button[data-week-day="2026-12-15"] [data-week-info]'
      assert.equal(await evaluate(`document.querySelector('${info}').title`), routine)
    } else {
      await click('루틴으로', weekEditor + ' header button')
      await waitFor(() => evaluate(`!document.querySelector('${weekEditor}')`), 'back from schedule editor')
    }
    await click('홈', 'nav button')
  }

  for (const width of [320, 393, 1280]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: width < 768 })
    await send('Page.navigate', { url: url + '?update=1' })
    await frameText('v0.1.0')
    if (width === 393) await inspectVersionFrames()
    const appRow = `${frame}.querySelector('[aria-label="앱 관리"] small').parentElement.parentElement`
    const rowHeight = () => evaluate(`${appRow}.getBoundingClientRect().height`)
    const height = await rowHeight()
    assert.equal(await evaluate(`${appRow}.querySelector('button').innerText.trim()`), '버전 확인')
    assert.equal(await evaluate(`${appRow}.querySelector('button').innerText.includes('v0.1.0')`), false)
    assert.equal(await evaluate(`${appRow}.scrollWidth <= ${appRow}.clientWidth`), true)
    await frameClick('버전 확인')
    await frameText('확인 중')
    assert.equal(await rowHeight(), height)
    assert.equal(await evaluate(`!!${frame}.querySelector('dialog[open]')`), false)
    await waitFor(() => evaluate(`!!${appRow}.querySelector('[data-feedback-icon="check"]')`), 'latest release check')
    assert.equal(await rowHeight(), height)
    await select('select', 'policy')
    await frameText('다시 확인')
    assert.equal(await rowHeight(), height)
    await frameClick('다시 확인')
    await waitFor(() => evaluate(`!!${appRow}.querySelector('[data-feedback-icon="check"]')`), 'version recheck')
    await select('select', 'optional')
    await frameText('선택 업데이트')
    await frameClick('업데이트 내역 보기')
    for (const note of previewReleaseNotes.flatMap(group => group.items)) await frameText(note)
    await layout(width)
    await frameClick('나중에')
    await waitFor(() => evaluate(`!${frame}?.querySelector('dialog[open]')`), 'optional dialog dismissed')
    await select('select', 'required')
    await frameText('업데이트가 필요합니다.')
    assert.equal(await evaluate(`[...${frame}.querySelectorAll('dialog button')].some(button => button.innerText === '나중에')`), false)
    assert.equal(await evaluate(`!!${frame}.querySelector('div[hidden][inert]')`), true)
    assert.equal(await evaluate(`!${frame}.querySelector('dialog').dispatchEvent(new Event('cancel', { cancelable: true }))`), true)
    await frameClick('업데이트 내역 보기')
    await layout(width)
    if (width === 393) {
      await select('label:nth-of-type(2) select', '0.3.0')
      await frameText('0.3.0')
      for (const [state, message] of [
        ['preparing', '업데이트 중'], ['updating', '업데이트 중'],
        ['verification', '다시 열린 앱의 버전을 확인하지 못했어요.'], ['activation', '새 버전으로 전환하지 못했어요.'],
        ['other-windows', '다른 OVERLOAD 탭이나 앱 창에서 작업을 마치고'], ['workout', '운동 종료 후 업데이트해 주세요.'],
        ['unsaved', '운동 기록 저장 후 업데이트해 주세요.'], ['unknown', '열려 있는 편집과 운동 기록의 저장 상태를 확인한 뒤'],
      ]) {
        await select('select', state)
        await frameText(message)
        if (['verification', 'activation', 'other-windows', 'workout', 'unsaved', 'unknown'].includes(state)) {
          assert.equal(await evaluate(`getComputedStyle(${frame}.querySelector('dialog[open] .notice')).borderRadius`), '5px', state)
        }
      }
      await select('select', 'download')
      await frameText('최신 앱 파일을 다운로드하거나 확인하지 못했어요.')
      await frameClick('업데이트 다시 시도')
      await frameText('v0.3.0')
    }
    await click('초기화')
    await frameText('v0.1.0')

    await send('Page.navigate', { url: url + '?deload=1' })
    await select('select', 'returned-today')
    await text('완료 당일에는 새 디로딩을 시작할 수 없어요.')
    await checkCompletedEligibility(evaluate, width)
    await select('select', 'active')
    const lifecycleMessages = new Map([
      [1, '권장 기간까지'], [7, '권장 기간의 마지막 날'], [8, '권장 기간이 지났어요. 디로딩을 계속'],
      [9, '최대 기간까지'], [10, '오늘 종료 후 자동 완료됩니다.'],
    ])
    for (let day = 1; day <= 10; day++) {
      await click(day + '일차')
      await text('디로딩 · ' + day + '일차')
      if (day >= 8) {
        await text('권장 디로딩 기간이 지났어요')
        await click('계속하기', 'dialog button')
      }
      const headerLayout = await evaluate(`(() => {
        const row = document.querySelector('[data-training-protection="ACTIVE"]')
        const button = row.querySelector('button')
        const label = button.querySelector('b')
        const text = document.createRange()
        const header = row.closest('header')
        const logo = header.querySelector('img[alt="OVERLOAD"]')
        const moon = button.querySelector('[aria-label="디로딩"]')
        const logoBox = logo.getBoundingClientRect()
        const moonBox = moon.getBoundingClientRect()
        text.selectNodeContents(label)
        return {
          logo: [logoBox.width, logoBox.height],
          moon: [moonBox.width, moonBox.height],
          logoRight: logoBox.right,
          moonLeft: moonBox.left,
          lines: new Set([...text.getClientRects()].map(rect => rect.top)).size,
          labelRight: label.getBoundingClientRect().right,
          toggleLeft: row.lastElementChild.getBoundingClientRect().left,
          rowRight: row.getBoundingClientRect().right,
        }
      })()`)
      const originalLogoWidth = Math.min(148, Math.max(112, width * 0.35))
      assert.ok(Math.abs(headerLayout.logo[0] - originalLogoWidth) < 0.1)
      assert.ok(Math.abs(headerLayout.logo[1] - originalLogoWidth * 428 / 3624) < 0.1)
      assert.deepEqual(headerLayout.moon, [24, 24])
      assert.ok(headerLayout.lines === 1 && headerLayout.logoRight <= headerLayout.moonLeft
        && headerLayout.labelRight <= headerLayout.toggleLeft && headerLayout.rowRight <= width,
        `${width}px day ${day}: ${JSON.stringify(headerLayout)}`)
      const message = lifecycleMessages.get(day)
      if (!message) continue
      if (day >= 7 && width <= 393) await checkDeloadSchedule(day, width)
      await click('디로딩 상세 · 디로딩 · ' + day + '일차')
      await text(message)
      await layout(width)
    }
    if (width === 393) {
      await click('초기화')
      await select('select', 'ineligible')
      await text('시작 불가')
      await select('select', 'time-zone-failure')
      await text('운동 날짜 설정이 필요해요.')
      await click('현재 기기 시간으로 설정')
      await text('설정하지 못했어요. 다시 시도해 주세요.')
      assert.equal(await evaluate("!!document.querySelector('[data-check-state]')"), false)
      await select('select', 'time-zone')
      await click('현재 기기 시간으로 설정')
      await text('시작 가능')
      assert.equal(await evaluate("document.querySelector('[role=switch]').getAttribute('aria-checked')"), 'true')
      await select('select', 'uncertain-failure')
      await click('다시 확인')
      await text('디로딩 시작을 확인하지 못했어요.')
      await select('select', 'uncertain')
      await text('디로딩 시작을 확인하지 못했어요.')
      await click('다시 확인')
      await waitFor(() => evaluate("!!document.querySelector('[aria-label=\"디로딩 진행 현황\"]')"), 'confirmed period detail')
      await click('홈으로')
      await text('디로딩 · 1일차')
      await click('오늘만 다른 루틴 선택')
      assert.equal(await evaluate("document.querySelector('[aria-label=\"선택할 루틴\"] button strong').textContent"), '휴식')
      await evaluate("document.querySelector('button[data-rest-option]').click()")
      await text('오늘은 쉬어가는 날')
      await click('오늘만 다른 루틴 선택')
      await waitFor(() => evaluate(`(() => {
        const option = [...document.querySelectorAll('[aria-label="선택할 루틴"] button')].find(row => row.querySelector('strong')?.textContent === '상체 푸시 + 러닝')
        if (!option || option.disabled) return false
        option.click(); return true
      })()`), 'unassigned routine can be chosen again')
      await text('상체 푸시 + 러닝')
      await select('select', 'free')
      await text('오늘은 쉬어가는 날')
      await select('select', 'free-frozen')
      await waitFor(() => evaluate("!!document.querySelector('button[aria-current=date][aria-label$=\"운동 완료\"]')"), 'performed day on the calendar')
      await select('select', 'rest')
      await text('오늘은 쉬어가는 날')
      await click('오늘만 다른 루틴 선택')
      await waitFor(() => evaluate(`(() => {
        const option = [...document.querySelectorAll('[aria-label="선택할 루틴"] button')].find(row => row.querySelector('strong')?.textContent === '보관한 루틴')
        if (!option || option.disabled) return false
        option.click(); return true
      })()`), 'retained routine can be assigned during REST')
      await text('운동 시작')
      await select('select', 'active')
      await click('보기 전환')
      await text('일반 보기에서는 루틴과 운동 기록을 조회만 할 수 있어요.')
      await click('디로딩 상세 · 디로딩 · 1일차')
      await click('디로딩 취소')
      await text('디로딩을 취소하시겠어요?')
      await click('돌아가기', 'dialog button')
      await click('운동 방식 다시 선택')
      await text('디로딩 방식 선택')
      await click('이 일정으로 미리보기')
      await text('변경 적용')
      await select('select', 'performed')
      await click('디로딩 상세 · 디로딩 · 1일차')
      await text('실제 운동을 수행한 이후에는 취소할 수 없어요.')
      await click('디로딩 완료')
      await text('디로딩을 완료하시겠어요?')
      await click('완료', 'dialog button')
      await text('일반 모드로 복귀')
      await click('일반 모드로 복귀')
      await waitFor(() => evaluate("document.querySelector('.app-shell').dataset.theme === 'normal' && !!document.querySelector('[data-deload-entry]') && !document.querySelector('[aria-label=\"디로딩 관리\"]')"), 'manual return opens the original deload entry')
      await text('완료 당일에는 새 디로딩을 시작할 수 없어요.')
      await checkCompletedEligibility(evaluate, width)
      await click('홈으로')
      await text('오늘까지 휴식을 권장해요.')
      assert.equal(await evaluate("!!document.querySelector('dialog[open]')"), false)
    }
    await select('select', 'retained')
    await click('루틴')
    await click('보관한 루틴 메뉴')
    await click('보관 취소')
    await click('보관한 루틴 상세')
    await click('보관')
    await text('보관 취소')
    await click('이전으로')

    await select('select', 'acknowledged')
    for (const [day, three, two] of [[7, true, true], [8, false, false], [9, true, false], [10, true, true]]) {
      await click(day + '일차')
      await click('디로딩 상세 · 디로딩 · ' + day + '일차')
      await click('운동 방식 다시 선택')
      await text('디로딩 방식 선택')
      for (const [label, disabled] of [['주 3일 운동', three], ['주 2일 운동', two]]) {
        assert.equal(await evaluate(`[...document.querySelectorAll('fieldset[aria-label="디로딩 운동 방식"] label')].find(row =>
          row.textContent.trim() === ${JSON.stringify(label)}).querySelector('input').disabled`), disabled)
      }
    }
    for (const [day, count] of [[1, 7], [2, 6], [3, 5], [4, 4], [8, 3], [9, 2]]) {
      await click(day + '일차')
      await click('디로딩 상세 · 디로딩 · ' + day + '일차')
      await click('운동 방식 다시 선택')
      await click('주 2일 운동 펼치기')
      const grid = '[aria-label="운동 요일 선택"][data-date-choice]'
      await waitFor(() => evaluate(`!!document.querySelector(${JSON.stringify(grid)})`), 'date picker')
      assert.equal(await evaluate(`(() => {
        const grid = document.querySelector(${JSON.stringify(grid)})
        const bounds = grid.getBoundingClientRect()
        const dates = [...grid.querySelectorAll('[data-week-day]')]
        const rects = dates.map(date => date.getBoundingClientRect())
        const gap = parseFloat(getComputedStyle(grid).columnGap)
        const cellWidth = (bounds.width - 6 * gap) / 7
        return dates.length === ${count} && !grid.querySelector('[data-week-empty]')
          && Math.abs(rects[0].left - bounds.left - (bounds.right - rects.at(-1).right)) < 1
          && rects.every((rect, i) => Math.abs(rect.width - cellWidth) < 1 && (!i
            || Math.abs(rect.left - rects[i - 1].right - gap) < 1 && dates[i - 1].dataset.weekDay < dates[i].dataset.weekDay))
      })()`), true, `${width}px: ${count} date cells keep their width and center as a group`)
      await evaluate(`document.querySelector(${JSON.stringify(grid)} + ' button[aria-pressed="true"]').click()`)
      await text('운동할 날짜를 1개 더 선택해 주세요.')
      await evaluate(`document.querySelector(${JSON.stringify(grid)} + ' button[aria-pressed="false"]').click()`)
      await text('요일을 바꾸려면 선택한 날짜를 먼저 해제해 주세요.')
    }
    const todayCard = '[aria-label="오늘의 루틴"]'
    const statusLayout = () => evaluate(`(() => {
      const card = document.querySelector(${JSON.stringify(todayCard)})
      const state = card.querySelector('[data-today-state]')
      return [card, state.querySelector('h2'), state.querySelector('p')].map(node => {
        const { width, height, x, y } = node.getBoundingClientRect()
        const css = getComputedStyle(node)
        return [width, height, x, y - card.getBoundingClientRect().y, css.fontSize, css.padding, css.borderRadius]
      })
    })()`)
    await click('1일차')
    await select('select', 'rest')
    await text('오늘 배정된 루틴이 없어요.')
    const restLayout = await statusLayout()
    await select('select', 'performed')
    await text('운동 기록은 기록 탭에서 확인할 수 있어요.')
    assert.deepEqual(await statusLayout(), restLayout)
    assert.equal(await evaluate(`!!document.querySelector('[aria-current="date"][aria-label$="운동 완료"]')`), true)

    await click('1일차')
    await select('select', 'automatic')
    await text('내일부터 일반 운동 모드로 자동 복귀합니다.')
    assert.equal(await evaluate(`(() => {
      const message = document.querySelector('[aria-label="디로딩 관리"] p')
      return message.querySelector('br') && getComputedStyle(message).wordBreak === 'keep-all' && message.scrollWidth <= message.clientWidth
    })()`), true, 'completion copy wraps between words')
    await click('일반 모드로 복귀')
    await waitFor(() => evaluate("document.querySelector('.app-shell').dataset.theme === 'normal'"), 'automatic completion returns to general mode')

    await send('Page.navigate', { url: url + '?pwaAuth=1&auth=1' })
    for (const [state, message] of [
      ['sending', '인증코드를 보내는 중…'], ['verifying', '인증 중…'], ['google-moving', 'Google로 이동 중…'],
      ['google-failed', 'Google 로그인을 완료하지 못했습니다.'], ['google-unconfirmed', 'Google 로그인 결과를 확인할 수 없습니다.'],
      ['unavailable', '연결을 확인해 주세요'],
    ]) {
      await select('select', state)
      await text(message)
      await layout(width)
    }
    await click('로그인 상태 다시 확인')
    await text('Google로 계속하기')
    await select('select', 'checking')
    await waitFor(() => evaluate("document.querySelector('[data-loading-skeleton=auth]')?.textContent.includes('로그인 상태를 확인하고 있어요.')"), 'session check skeleton')
    await click('초기화')
    await text('Google로 계속하기')
    assert.equal(await evaluate('indexedDB.databases().then(dbs => dbs.length)'), 0)
    assert.equal(await evaluate('navigator.serviceWorker?.getRegistrations().then(items => items.length) ?? 0'), 0)
  }
}
