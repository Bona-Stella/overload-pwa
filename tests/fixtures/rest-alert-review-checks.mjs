import assert from 'node:assert/strict'
import { pageSettled } from './page-settled.mjs'

export async function verifyRestAlerts({ send, evaluate, wait, click, set, body, verifyWidth, screenshot }) {
  const motion = value => send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] })
  await motion('no-preference')
  const press = label => click(label, 'ariaLabel')
  const page = 'section[aria-label="휴식 타이머 알림"]'
  const heads = title => evaluate(`document.querySelector(${JSON.stringify(`[role="switch"][aria-label="${title}"]`)}).getAttribute('aria-checked')`)
  const mock = '[aria-label="미리보기"]'
  const left = async label => wait(async () => (await body()).includes(label), label)
  const advance = async ms => { await evaluate(`window.restAlertTimeOffset += ${ms}`) }
  const dimColor = () => evaluate(`getComputedStyle(document.querySelector('[data-rest-countdown] > strong')).color`)
  const flashState = () => evaluate(`(() => { const preview = document.querySelector('${mock}'); return [...preview.querySelectorAll('div')].filter(e=>['상단','하단'].some(label=>e.firstElementChild?.textContent===label)).map(e=>[e.hasAttribute('data-muted'),!!e.querySelector('[data-flash]')]); })()`)
  const flashed = expected => wait(async () => JSON.stringify(await flashState()) === JSON.stringify(expected), 'selected flash surfaces')
  const tones = () => evaluate('window.reviewTones')
  const cancellations = () => evaluate('window.reviewToneCancels')
  const clickPreview = () => click('알림 미리보기')
  const icon = title => evaluate(`(() => {
    const svg = document.querySelector(${JSON.stringify(`section[aria-label="${title} 설정"] h2 svg`)});
    return { shape: svg.querySelector('path').getAttribute('d'), color: getComputedStyle(svg).color };
  })()`)
  const changedIcon = async (title, before) => {
    const after = await icon(title)
    assert.notEqual(after.shape, before.shape, `${title} changes shape`)
    assert.notEqual(after.color, before.color, `${title} changes color`)
  }
  const sampleButton = (title, playing = false) => `[aria-label="${title} 미리듣기${playing ? ' 중지' : ''}"]`
  const waitSample = (title, playing) => wait(() => evaluate(`document.querySelector(${JSON.stringify(sampleButton(title, playing))})?.querySelector('path').getAttribute('d') === ${JSON.stringify(playing ? 'M9 6v12m6-12v12' : 'm9 6 9 6-9 6Z')}`), `${title} ${playing ? 'playing' : 'ready'}`)
  const observeSampleStart = title => evaluate(`(() => {
    window.reviewSampleGlyph = null;
    const observer = new MutationObserver(() => {
      const glyph = document.querySelector(${JSON.stringify(sampleButton(title, true))})?.querySelector('path').getAttribute('d');
      if (glyph) { window.reviewSampleGlyph = glyph; observer.disconnect(); }
    });
    observer.observe(document.body, {subtree:true, attributes:true, attributeFilter:['aria-label']});
  })()`)
  const actWhilePlaying = (title, nextSelector) => evaluate(`new Promise(resolve => {
    const active = ${JSON.stringify(sampleButton(title, true))};
    const next = ${JSON.stringify(nextSelector)};
    const act = () => {
      if (!document.querySelector(active)) return;
      observer.disconnect();
      document.querySelector(next).click();
      resolve(true);
    };
    const observer = new MutationObserver(act);
    observer.observe(document.body, {subtree:true, attributes:true, attributeFilter:['aria-label']});
    document.querySelector(${JSON.stringify(sampleButton(title))}).click();
    setTimeout(() => { observer.disconnect(); resolve(false); }, 2000);
  })`)
  const listen = async label => {
    const point = await evaluate(`(() => {
      const button=document.querySelector(${JSON.stringify(`button[aria-label="${label}"]`)});
      button.scrollIntoView({block:'center'});
      const r=button.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};
    })()`)
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 })
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 })
  }

  assert.equal(await heads('화면 깜빡임'), 'true')
  const dimOff = await icon('화면 어둡게'), flashOn = await icon('화면 깜빡임')
  const commonNote = '화면 어둡게와 화면 깜빡임은 동시에 사용할 수 없어요. 필요할 때 하나만 선택해 주세요.'
  const notices = () => evaluate(`['화면 어둡게', '화면 깜빡임'].map(title =>
    [...document.querySelectorAll('section[aria-label="' + title + ' 설정"] [data-settings-reveal][data-open="true"] p')]
      .filter(p => p.textContent === ${JSON.stringify(commonNote)}).length)`)
  assert.deepEqual(await notices(), [1, 0])
  await press('화면 깜빡임')
  assert.deepEqual(await Promise.all(['화면 어둡게', '화면 깜빡임'].map(heads)), ['false', 'false'])
  assert.deepEqual(await notices(), [0, 0])
  await press('화면 깜빡임')
  await press('화면 어둡게')
  assert.equal(await heads('화면 깜빡임'), 'false')
  assert.deepEqual(await notices(), [0, 1])
  await changedIcon('화면 어둡게', dimOff); await changedIcon('화면 깜빡임', flashOn)
  await press('화면 깜빡임')
  assert.equal(await heads('화면 어둡게'), 'false')
  assert.deepEqual(await notices(), [1, 0])
  assert.deepEqual(await icon('화면 어둡게'), dimOff)
  assert.deepEqual(await icon('화면 깜빡임'), flashOn)
  // WORK G: sample actual rendered frames during a reversible layout transition.
  await wait(() => evaluate(`(() => {
    const panel = document.querySelector('[aria-label="화면 깜빡임 설정"] [data-open="true"]');
    return panel.getBoundingClientRect().height > 100 && panel.getAnimations().length === 0;
  })()`), 'flash panel settles before frame measurement')
  // Headless Chromium can skip most of a 250ms CSS transition under CPU load.
  // Slow the browser animation timeline only while recording intermediate frames.
  await send('Animation.enable')
  await send('Animation.setPlaybackRate', { playbackRate: 0.25 })
  const frames = await evaluate(`(async () => {
    const flash = document.querySelector('[aria-label="화면 깜빡임"][role="switch"]');
    const panel = flash.closest('section').querySelector('[data-settings-reveal][data-open="true"]');
    const next = document.querySelector('[aria-label="효과음 설정"]');
    const thumb = flash.querySelector('[data-on] > span');
    const samples = []; const at = () => [panel.getBoundingClientRect().height, next.getBoundingClientRect().top + scrollY, thumb.getBoundingClientRect().left];
    window.scrollTo({ top: 0, behavior: 'instant' }); samples.push(at()); flash.click();
    const start = performance.now();
    do { await new Promise(requestAnimationFrame); samples.push(at()); }
    while (performance.now() - start < 2500 && (getComputedStyle(panel).visibility !== 'hidden' || panel.getAnimations().length));
    return { samples, inert: panel.inert, scroll: scrollY, hidden: getComputedStyle(panel).visibility };
  })()`)
  await send('Animation.setPlaybackRate', { playbackRate: 1 })
  await send('Animation.disable')
  assert.equal(frames.inert, true)
  assert.equal(frames.hidden, 'hidden')
  assert.equal(frames.scroll, 0)
  assert.ok(frames.samples[0][0] > 100 && frames.samples.at(-1)[0] < 1, 'flash controls collapse fully')
  assert.ok(new Set(frames.samples.map(row => Math.round(row[0]))).size >= 3, `height interpolates across frames: ${JSON.stringify(frames.samples)}`)
  assert.ok(new Set(frames.samples.map(row => Math.round(row[1]))).size >= 3, 'following section moves in normal flow')
  assert.ok(Math.abs(frames.samples[0][2] - frames.samples.at(-1)[2]) > 5, 'shared switch handle moves')
  await press('화면 깜빡임')
  await wait(() => evaluate(`document.querySelector('[aria-label="화면 깜빡임 설정"] [data-open="true"]').getBoundingClientRect().height > 100`), 'flash reopens')
  await evaluate(pageSettled)
  // Reversing a running transition never leaves a focusable closed control.
  await evaluate(`(async () => { const b = document.querySelector('[aria-label="화면 깜빡임"][role="switch"]'); b.click(); await new Promise(requestAnimationFrame); b.click(); })()`)
  await wait(() => evaluate(`document.querySelector('[aria-label="화면 깜빡임"][role="switch"]').ariaChecked === 'true'`), 'rapid reverse ends open')
  const rangeSelector = `${page} input[type=range]`
  const point = ratio => evaluate(`(() => {
    const input = document.querySelector('${rangeSelector}'); input.scrollIntoView({block:'center'});
    const r = input.getBoundingClientRect(); return {x: r.left + 10 + (r.width - 20) * ${ratio}, y: r.top + r.height / 2};
  })()`)
  const readRange = () => evaluate(`(() => { const input = document.querySelector('${rangeSelector}');
    const range = input.parentElement, thumb = range.children[1].getBoundingClientRect(), box = input.getBoundingClientRect();
    return { value: +input.value, text: input.getAttribute('aria-valuetext'), fraction: (thumb.x + thumb.width/2 - box.left - 10)/(box.width - 20), dragging: range.hasAttribute('data-range-dragging') };
  })()`)
  await verifyWidth(1280)
  const startPoint = await point(.31), movePoint = await point(.32), finalPoint = await point(.634)
  await send('Input.dispatchMouseEvent', {type:'mousePressed', ...startPoint, button:'left', buttons:1, clickCount:1})
  const first = await readRange()
  assert.equal(first.value, 30); assert.ok(first.dragging); assert.ok(Math.abs(first.fraction - .31) < .01)
  await send('Input.dispatchMouseEvent', {type:'mouseMoved', ...movePoint, button:'left', buttons:1})
  const second = await readRange()
  assert.equal(second.value, 30); assert.ok(second.fraction > first.fraction + .003)
  await send('Input.dispatchMouseEvent', {type:'mouseMoved', ...finalPoint, button:'left', buttons:1})
  assert.ok(Math.abs((await readRange()).fraction - .634) < .01)
  await send('Input.dispatchMouseEvent', {type:'mouseReleased', ...finalPoint, button:'left', clickCount:1})
  await wait(async () => { const r = await readRange(); return !r.dragging && r.text === '65%' && Math.abs(r.fraction - .65) < .002 }, 'mouse settles at 65%')
  await verifyWidth(393)
  const phoneStart = await point(.65), phoneEnd = await point(.423)
  await send('Emulation.setTouchEmulationEnabled', {enabled:true})
  await send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[phoneStart]})
  await send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[phoneEnd]})
  await wait(async () => { const r = await readRange(); return r.dragging && Math.abs(r.fraction - .423) < .02 }, 'touch moves continuously')
  await send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]})
  await wait(async () => { const r = await readRange(); return !r.dragging && r.text === '40%' && Math.abs(r.fraction - .4) < .002 }, 'touch settles at 40%')
  const tapPoint = await point(.48)
  await send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[tapPoint]})
  await send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]})
  await wait(async () => { const r = await readRange(); return !r.dragging && r.text === '50%' && Math.abs(r.fraction - .5) < .002 }, 'track tap settles at 50%')
  const resetPoint = await point(.4)
  await send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[resetPoint]})
  await send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]})
  await wait(async () => { const r = await readRange(); return !r.dragging && r.text === '40%' && Math.abs(r.fraction - .4) < .002 }, 'track tap settles at 40%')
  const verticalStart = await point(.8)
  await send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[verticalStart]})
  await send('Input.dispatchTouchEvent', {type:'touchMove', touchPoints:[{x:verticalStart.x, y:verticalStart.y - 60}]})
  await send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]})
  await send('Emulation.setTouchEmulationEnabled', {enabled:false})
  assert.equal((await readRange()).text, '40%', 'vertical scrolling does not change the volume')
  await evaluate(`document.querySelector('${rangeSelector}').focus({preventScroll:true})`)
  await send('Input.dispatchKeyEvent', {type:'rawKeyDown', key:'ArrowLeft', code:'ArrowLeft', windowsVirtualKeyCode:37})
  await send('Input.dispatchKeyEvent', {type:'keyUp', key:'ArrowLeft', code:'ArrowLeft', windowsVirtualKeyCode:37})
  await wait(async () => (await readRange()).text === '35%', 'keyboard retains 5% step')
  const interrupted = await point(.6)
  await send('Input.dispatchMouseEvent', {type:'mousePressed', ...interrupted, button:'left', buttons:1, clickCount:1})
  assert.equal((await readRange()).value, 60)
  await press('효과음')
  await send('Input.dispatchMouseEvent', {type:'mouseReleased', ...interrupted, button:'left', clickCount:1})
  await press('효과음')
  await wait(async () => { const r = await readRange(); return !r.dragging && r.text === '35%' && Math.abs(r.fraction - .35) < .002 },
    'disabling a range during a drag restores the saved volume')
  await motion('reduce')
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-settings-reveal]')).transitionDuration`), '0s')
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('${rangeSelector}').parentElement.children[1]).transitionDuration`), '0s')
  await motion('no-preference')
  await screenshot('work-g-volume-393')
  await set(`${page} input[type=range]`, '35')
  await evaluate(`document.querySelector('${page} input[type=range]').dispatchEvent(new KeyboardEvent('keyup', {key: 'ArrowLeft', bubbles: true}))`)
  await left('35%')
  assert.deepEqual(await evaluate(`(()=>{const e=document.querySelector('${page} input[type=range]');return [e.getAttribute('aria-valuetext'),getComputedStyle(e).getPropertyValue('--range-position').trim()]})()`), ['35%', '0.35'])
  await observeSampleStart('효과음'); await listen('효과음 미리듣기')
  await wait(async () => await tones() === 1, 'single rest tone').catch(async error => {
    throw new Error(`Rest tone did not play (${await tones()} tones, sound ${await heads('효과음')}): ${await evaluate(`document.querySelector(${JSON.stringify(page)})?.innerText`)}`, { cause: error })
  })
  await wait(() => evaluate(`window.reviewSampleGlyph === 'M9 6v12m6-12v12'`), 'single tone shows stop glyph')
  await waitSample('효과음', false)
  assert.ok(Math.abs(await evaluate('window.reviewToneGain[0]') - 0.14) < 0.001)
  const middleOff = await icon('중간 알림음')
  await press('중간 알림음')
  const slider = `${page} input[type=range]`
  await evaluate(`void (window.reviewVolume = document.querySelector('${slider}'))`)
  const volume = () => evaluate(`(() => {
    const input = document.querySelector('${slider}'), style = getComputedStyle(input);
    return [input === window.reviewVolume, input.value, style.opacity, style.getPropertyValue('--range-position'),
      getComputedStyle(input, '::-webkit-slider-thumb').backgroundColor];
  })()`)
  const previousVolume = await volume()
  await click('20초 전')
  assert.deepEqual(await volume(), previousVolume)
  await changedIcon('중간 알림음', middleOff)
  await listen('중간 알림음 미리듣기')
  await wait(async () => await tones() === 4, 'three-beep midpoint sample')
  await waitSample('중간 알림음', true)
  await waitSample('중간 알림음', false)
  assert.deepEqual(await evaluate('window.reviewEndedWhilePlaying.slice(1,3)'), [['중간 알림음 미리듣기 중지'], ['중간 알림음 미리듣기 중지']])
  const gaps = await evaluate('window.reviewToneStarts.slice(1).slice(1).map((time,i)=>time-window.reviewToneStarts[i+1])')
  assert.equal(gaps.length, 2)
  assert.ok(gaps.every(gap => Math.abs(gap - .22) < .02))
  let stopped = await cancellations()
  assert.ok(await actWhilePlaying('중간 알림음', sampleButton('중간 알림음', true)))
  await waitSample('중간 알림음', false)
  assert.ok(await cancellations() >= stopped + 2, 'repeat click cancels scheduled remainder')
  assert.equal(await evaluate('window.reviewLiveTones()'), 0)
  stopped = await cancellations()
  const beforeSwitch = await tones()
  assert.ok(await actWhilePlaying('중간 알림음', sampleButton('효과음')))
  await wait(async () => await tones() === beforeSwitch + 4, 'restart with the other sample')
  assert.ok(await cancellations() >= stopped + 2, 'another sample cancels the former one')
  assert.ok(await evaluate('window.reviewLiveTones()') <= 1)
  await waitSample('효과음', false)
  const beforeRapid = await tones()
  await evaluate(`(() => { const button=document.querySelector(${JSON.stringify(sampleButton('중간 알림음'))}); button.click(); button.click(); button.click(); })()`)
  await wait(async () => await tones() === beforeRapid + 3, 'rapid clicks start only one batch')
  await waitSample('중간 알림음', true)
  await waitSample('중간 알림음', false)
  stopped = await cancellations()
  assert.ok(await actWhilePlaying('중간 알림음', `${page} [aria-label="설정으로"]`))
  await wait(() => evaluate(`!document.querySelector('${page}') && window.reviewLiveTones() === 0`), 'leaving cancels the sample')
  assert.ok(await cancellations() >= stopped + 2)
  await click('휴식 타이머 알림', 'textContent', 'button strong')
  const soundOn = await icon('효과음')
  await press('효과음')
  await changedIcon('효과음', soundOn)
  assert.equal(await heads('중간 알림음'), 'true')
  assert.ok(await evaluate(`!!document.querySelector('${page} input[type=range]')`))
  await press('중간 알림음')
  assert.ok(await evaluate(`document.querySelector('${page} input[type=range]').closest('[data-settings-reveal]').inert`))
  await press('중간 알림음')
  await press('효과음')
  assert.deepEqual(await icon('효과음'), soundOn)
  assert.equal(await heads('중간 알림음'), 'true')
  await left('35%')

  for (const width of [320, 375, 393, 430, 1280]) {
    await verifyWidth(width)
    assert.ok(await evaluate(`(() => {
      const cards=[...document.querySelectorAll('[aria-label="알림 표시 위치"] button')].map(e=>e.getBoundingClientRect());
      const slots=[...document.querySelectorAll('${mock} [class*="previewSurface"]')].map(e=>e.getBoundingClientRect());
      const paired = boxes => boxes.length === 2 && Math.abs(boxes[0].top-boxes[1].top)<1 && Math.abs(boxes[0].height-boxes[1].height)<1 && boxes[0].right<boxes[1].left;
      return paired(cards) && paired(slots);
    })()`), `side-by-side locations and preview at ${width}px`)
    if (width === 320 || width === 393) {
      assert.ok(await evaluate(`(() => {
        const note = document.querySelector('${page} > p:has(> svg)');
        const [icon, text] = note.children;
        const i = icon.getBoundingClientRect(), t = text.getBoundingClientRect();
        return note.textContent.startsWith('효과음 크기는') && !note.parentElement.textContent.includes('계정에 저장돼요.') &&
          i.width === 14 && i.right < t.left && Math.abs(i.top - t.top) <= 2 && t.right <= innerWidth &&
          text.clientWidth >= text.scrollWidth;
      })()`), `audio note at ${width}px`)
    }
  }
  await verifyWidth(393)
  await flashed([[false, false], [false, false]])
  await evaluate('window.scrollTo(0, 0)')
  await screenshot('rest-alert-settings-393')
  await press('하단 휴식 영역')
  await evaluate(`void (window.reviewVolume = document.querySelector('${slider}'))`)
  const beforeFlashChange = await volume()
  await click('3초 전')
  assert.deepEqual(await volume(), beforeFlashChange)
  await clickPreview(); await left('종료까지 12초')
  assert.equal(await evaluate(`document.querySelector('${slider}').disabled`), true)
  assert.deepEqual(await volume(), beforeFlashChange)
  await flashed([[false, false], [true, false]])
  await wait(() => evaluate(`document.querySelector('${mock}').getBoundingClientRect().bottom <= innerHeight && !document.querySelector('nav[aria-label="기본 탐색"]')`), 'the inline preview stays in view without a bottom menu')
  await advance(9100); await flashed([[false, true], [true, false]])
  await wait(() => evaluate(`document.querySelector('${mock} [data-flash]')?.getAnimations().length > 0`), 'active flash animation')
  assert.ok(await evaluate(`(() => {
    const node=document.querySelector('${mock} [data-flash]'), animation=node.getAnimations()[0]; animation.pause();
    animation.currentTime=0; const bright=getComputedStyle(node).backgroundColor;
    animation.currentTime=450; const normal=getComputedStyle(node).backgroundColor; return bright!==normal;
  })()`), 'rendered top flash changes the displayed color')
  await motion('reduce')
  assert.deepEqual(await evaluate(`(()=>{const style=getComputedStyle(document.querySelector('${mock} [data-flash]'));return [style.animationName,style.outlineStyle]})()`), ['none', 'solid'])
  await motion('no-preference')
  await clickPreview()
  await flashed([[false, false], [true, false]])

  await press('상단 상태 영역'); await press('하단 휴식 영역')
  await click('5초 전'); await clickPreview(); await left('종료까지 12초')
  await advance(7100); await flashed([[true, false], [false, true]])
  await clickPreview()
  await press('상단 상태 영역')
  await click('10초 전'); await clickPreview(); await left('종료까지 12초')
  await advance(2100); await flashed([[false, true], [false, true]])
  await screenshot('rest-alert-flash-393')
  await clickPreview()
  await press('상단 상태 영역'); await press('하단 휴식 영역')
  await clickPreview(); await left('종료까지 12초')
  await advance(2100); await flashed([[true, false], [true, false]])
  await clickPreview()

  await press('화면 어둡게'); await clickPreview()
  await wait(() => evaluate('document.querySelector("dialog[open] [data-rest-countdown] strong")?.textContent === "12초"'), 'dim preview starts at 12s')
  const normalColor = await dimColor()
  assert.ok(!await evaluate(`document.querySelector('dialog[open]').textContent.includes('+30초') || document.querySelector('dialog[open]').textContent.includes('휴식 종료')`))
  await advance(2100)
  await wait(() => evaluate('document.querySelector("dialog[open] [data-rest-countdown][data-warning] strong")?.textContent === "10초"'), 'dim preview turns yellow at 10s')
  assert.notEqual(await dimColor(), normalColor)
  await screenshot('rest-alert-dim-preview-393')
  await clickPreview()
  await wait(() => evaluate('!document.querySelector("dialog[open]")'), 'dim preview closes')
  const trialTones = await tones()
  await evaluate('window.reviewLiveNow = Date.now; window.reviewPreviewNow = Date.now(); Date.now = () => window.reviewPreviewNow')
  try {
    const previewSecond = async (step, seconds) => {
      await evaluate(`window.reviewPreviewNow += ${step * 1000}`)
      await wait(() => evaluate(`document.querySelector('dialog[open] [data-rest-countdown] strong')?.textContent === '${seconds}초'`), `preview reaches ${seconds}s`)
    }
    await clickPreview()
    await previewSecond(1, 11)
    await previewSecond(1, 10)
    await wait(async () => await tones() === trialTones + 3, 'full preview plays the three-beep middle alert at ten seconds')
    await wait(() => evaluate('window.reviewLiveTones() === 0'), 'midpoint sample ends before the countdown')
    await previewSecond(5, 5)
    await wait(async () => await tones() === trialTones + 4, 'full preview plays the countdown tone at five seconds')
    await evaluate('window.reviewPreviewNow += 5000')
    await wait(() => evaluate('!document.querySelector("dialog[open]")'), 'dim preview ends automatically')
  } finally {
    await evaluate('Date.now = window.reviewLiveNow')
  }
  assert.equal(await tones(), trialTones + 4)
  await left('시연 완료')

  await press('설정으로'); await click('휴식 타이머 알림', 'textContent', 'button strong')
  assert.equal(await heads('화면 어둡게'), 'true')
  assert.equal(await heads('중간 알림음'), 'true')
  await left('35%')
  await press('설정으로'); await click('홈', 'ariaLabel', 'nav button')
  await click('운동 시작'); await click('준비운동 완료')
  const beforeWorkoutRest = await tones()
  await click('1세트 완료')
  await wait(() => evaluate('!!document.querySelector("[data-workout-frame] [data-rest-countdown]")'), 'workout uses the same dim preference')
  await advance(2100)
  await wait(() => evaluate('!!document.querySelector("[data-workout-frame] [data-rest-countdown][data-warning]")'), 'workout countdown turns yellow')
  await wait(async () => await tones() === beforeWorkoutRest + 3, 'real rest plays its three-beep midpoint at 10 seconds')
  assert.ok((await evaluate('window.reviewToneGain.slice(-3)')).every(gain => Math.abs(gain - 0.14) < 0.001))
  await wait(() => evaluate(`(() => {
    const frame=document.querySelector('[data-workout-frame]'), overlay=frame.querySelector('[data-rest-countdown]').parentElement, footer=frame.querySelector('footer');
    return Math.abs(overlay.getBoundingClientRect().bottom-footer.getBoundingClientRect().top)<1
      && [...footer.querySelectorAll('button')].every(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))});
  })()`), 'dim layer clears both real footer controls after the footer is measured')
  await screenshot('rest-alert-dim-workout-393')
  await press('휴식 화면 최소화')
  await wait(() => evaluate('!!document.querySelector("[data-rest-screen][data-minimized]")'), 'rest screen minimizes')
  await click('+30초')
  await wait(() => evaluate('!!document.querySelector("[data-rest-screen][data-minimized] [data-rest-countdown]:not([data-warning])")'), 'extension keeps the same minimized rest and clears the warning')
  await advance(30000)
  await wait(() => evaluate('!!document.querySelector("[data-rest-screen][data-minimized] [data-rest-countdown][data-warning]")'), 'warning does not expand a minimized rest')
  await press('휴식 화면 확장')
  await wait(() => evaluate('!!document.querySelector("[data-rest-screen]:not([data-minimized]) [data-rest-countdown][data-warning]")'), 'expanded rest shows the warning')
  const beforeManualEnd = await tones()
  await click('휴식 종료')
  await wait(() => evaluate('!document.querySelector("[data-workout-frame] [data-rest-countdown]")'), 'manual end removes dim layer')
  await advance(12000)
  await evaluate('new Promise(resolve => setTimeout(resolve, 260))')
  assert.equal(await tones(), beforeManualEnd, 'manual end does not trigger another rest tone')
  await send('Emulation.setEmulatedMedia', { features: [] })
}
