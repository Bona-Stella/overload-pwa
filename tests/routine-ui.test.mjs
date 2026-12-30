import { chooseDropdown, dropdownOptions, openDropdown } from './fixtures/dropdown-driver.mjs'
import assert from 'node:assert/strict'
import { auditMessageDialog } from './fixtures/review/modal-audit.mjs'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { chromeExecutable, devtoolsPort, headless } from './fixtures/chrome-executable.mjs'
import { pageSettled } from './fixtures/page-settled.mjs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { resolve, relative, isAbsolute } from 'node:path'
import { createReviewFixtureServer } from './fixtures/review-server.mjs'
import { verifyRoutineEquipmentAppearance, verifyRoutineWeekDates } from './fixtures/routine-q02-checks.mjs'

async function withRoutineBrowser(run, query = '') {
  const directory = resolve('logs/routine-ui'), profile = resolve(directory, 'profile-' + crypto.randomUUID())
  await mkdir(profile, { recursive: true })
  const server = await createReviewFixtureServer('/tests/fixtures/routine-ui.jsx')
  let browser, ws, next = 0
  const pending = new Map()
  const browserErrors = []
  const wait = async fn => { const until = Date.now() + 12000; while (Date.now() < until) { const r = await fn(); if (r) return r; await new Promise(r => setTimeout(r, 30)) } throw Error('Component DOM transition timeout') }
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++next; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params })) })
  const evaluate = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? 'Component error'); return r.result.value }
  try {
    await server.listen()
    const origin = `http://127.0.0.1:${server.httpServer.address().port}`
    browser = spawn(chromeExecutable(), [...headless, '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
    const port = await devtoolsPort(profile)
    const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page')
    ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
    ws.onmessage = e => { const m = JSON.parse(e.data), p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result) }
      if (m.method === 'Runtime.exceptionThrown') browserErrors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
    }
    ws.onclose = () => { for (const p of pending.values()) p.reject(Error('Browser closed')); pending.clear() }
    await send('Runtime.enable'); await send('Page.enable'); await send('Page.navigate', { url: origin + '/' + query })
    await run({ send, evaluate, wait, origin, browserErrors })
  } finally {
    if (ws?.readyState === 1) { try { await send('Browser.close') } catch { /* closed */ } }
    if (browser?.exitCode === null) await new Promise(r => browser.once('exit', r))
    ws?.close(); await server.close()
    const own = relative(directory, profile)
    assert(!isAbsolute(own) && /^profile-[a-f0-9-]+$/.test(own))
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}

test('F-63 keeps the Q-02 equipment selectors fixed while opening independent popovers', { timeout: 45000 }, () =>
  withRoutineBrowser(verifyRoutineEquipmentAppearance, '?equipment=edit&longManufacturer=1&popoverStress=1'))

test('Q-02 F-58 displays the dates around the selected routine day', { timeout: 45000 }, () =>
  withRoutineBrowser(verifyRoutineWeekDates))

const scheduleCard = '[aria-label="루틴 주간 일정"]'
const bulkFooter = 'footer[aria-label="선택한 루틴 관리"]'
const routineCard = 'article[aria-label$=" 루틴 카드"]'

for (const temporary of [false, true]) {
  test(`routine selection pending preserves every visible style (${temporary ? 'deload' : 'general'})`,
    { timeout: 45000 }, () => withRoutineBrowser(async ({ send, evaluate, wait, browserErrors }) => {
      await wait(() => evaluate("typeof window.loadRoutineList === 'function'"))
      await evaluate('window.weekSwapFixture=true; window.bulkRoutineFixture=true; window.loadRoutineList()')
      await wait(() => evaluate('typeof window.listUi?.setBusy === "function"'))
      if (temporary) await evaluate('window.listUi.enterDeloadBulk()')
      await send('Emulation.setDeviceMetricsOverride', { width:393, height:852, deviceScaleFactor:1, mobile:true })
      const selection = label => `[...document.querySelectorAll('button')].find(b=>b.getClientRects().length && b.textContent.trim()===${JSON.stringify(label)})`
      const active = () => evaluate(`!!document.querySelector('${bulkFooter}')?.getClientRects().length`)
      const sample = label => evaluate(`(() => {
        const node=${selection(label)}
        if (!node) return null
        const css=getComputedStyle(node),box=node.getBoundingClientRect()
        return {disabled:node.disabled,pending:node.hasAttribute('data-button-pending'),appearance:[css.color,css.backgroundColor,css.borderColor,css.opacity,css.filter,box.x,box.y,box.width,box.height]}
      })()`)
      const normal = label => wait(async () => { const state=await sample(label); return state && !state.disabled && state })
      async function lock(label, expectedActive) {
        const before=await normal(label)
        await evaluate('window.listUi.setBusy(true)')
        const pending=await wait(async()=>{const state=await sample(label);return state?.disabled && state})
        assert.equal(pending.pending,true,label)
        assert.deepEqual(pending.appearance,before.appearance,label)
        await evaluate(`${selection(label)}.click()`)
        assert.equal(await active(),expectedActive,label)
        assert.deepEqual((await sample(label)).appearance,before.appearance,label)
        await evaluate('window.listUi.setBusy(false)')
        assert.deepEqual((await normal(label)).appearance,before.appearance,label)
      }
      await normal('선택')
      if (!temporary) {
        await evaluate('window.listUi.presetSamples=true;window.listUi.refresh()')
        await wait(()=>evaluate(`!!document.querySelector('[aria-label="2번 프리셋 보기"]')`))
        const before=await normal('선택')
        const transition=await evaluate(`new Promise(resolve=>{
          const frames=[];const start=performance.now()
          const button=()=>${selection('선택')}
          document.querySelector('[aria-label="2번 프리셋 보기"]').click()
          function sample(){
            const node=button(),css=node&&getComputedStyle(node),box=node?.getBoundingClientRect()
            frames.push(node&&{disabled:node.disabled,pending:node.hasAttribute('data-button-pending'),appearance:[css.color,css.backgroundColor,css.borderColor,css.opacity,css.filter,box.x,box.y,box.width,box.height]})
            if(node?.disabled)node.click()
            if(performance.now()-start<400)requestAnimationFrame(sample);else resolve(frames)
          }
          requestAnimationFrame(sample)
        })`)
        assert(transition.some(frame=>frame?.disabled && frame.pending),'temporary preset lock observed')
        assert(transition.every(frame=>frame && JSON.stringify(frame.appearance)===JSON.stringify(before.appearance)),'selection style stays fixed throughout preset motion')
        assert.equal(await active(),false)
      }
      const beforeRead=await normal('선택')
      await evaluate('window.listUi.holdRead=true;window.listUi.refresh()')
      await wait(()=>evaluate('typeof window.listUi.releaseRead === "function"'))
      const readPending=await sample('선택')
      assert.equal(readPending?.disabled,true)
      assert.equal(readPending.pending,true)
      assert.deepEqual(readPending.appearance,beforeRead.appearance)
      await evaluate('window.listUi.releaseRead()')
      await normal('선택')
      await lock('선택',false)
      await evaluate(`${selection('선택')}.click()`)
      await wait(active)
      await lock('전체 선택',true)
      await evaluate(`${selection('전체 선택')}.click()`)
      await normal('선택 해제')
      await lock('선택 해제',true)
      assert.deepEqual(browserErrors,[])
    }))
}

for (const temporary of [false, true]) {
  test(`routine selection stays on the same screen with real pointer input (${temporary ? 'deload' : 'general'})`,
    { timeout: 55000 }, () => withRoutineBrowser(async ({ send, evaluate, wait, browserErrors }) => {
      await wait(() => evaluate("typeof window.loadRoutineList === 'function'"))
      await evaluate('window.weekSwapFixture=true; window.bulkRoutineFixture=true; window.loadRoutineList()')
      await wait(() => evaluate('typeof window.listUi?.enterDeloadBulk === "function"'))
      if (temporary) await evaluate('window.listUi.enterDeloadBulk()')
      await send('Emulation.setDeviceMetricsOverride', { width:393, height:560, deviceScaleFactor:1, mobile:false })
      await send('Emulation.setEmulatedMedia', { features: [{ name:'prefers-reduced-motion', value:'no-preference' }] })
      assert.equal(await evaluate("matchMedia('(prefers-reduced-motion: no-preference)').matches"),true)
      await evaluate(`(() => {
        window.selectionAnimations = []
        const animate = Element.prototype.animate
        Element.prototype.animate = function (...args) {
          const animation = animate.apply(this,args)
          window.selectionAnimations.push(animation)
          return animation
        }
        window.selectionPointers = []
        document.addEventListener('pointerdown', event => window.selectionPointers.push([event.pointerType,event.isTrusted]), true)
      })()`)
      const button = label => `[...document.querySelectorAll('button')].find(b=>b.getClientRects().length && b.textContent.trim()===${JSON.stringify(label)})`
      const element = selector => `document.querySelector(${JSON.stringify(selector)})`
      const active = () => evaluate(`!!document.querySelector('${bulkFooter}')?.getClientRects().length`)
      const has = label => evaluate(`Boolean(${button(label)})`)
      const frames = () => evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
      const fades = () => evaluate("window.selectionAnimations.filter(a=>a.id==='screen-arrival').length")
      const measure = () => evaluate(`({scroll:scrollY,max:Math.max(0,document.documentElement.scrollHeight-innerHeight)})`)
      const observations = []
      const captureDir = process.env.BULK_MOTION_CAPTURE_DIR
      const capture = async name => {
        if (!captureDir) return
        const directory = resolve(captureDir)
        await mkdir(directory, { recursive:true })
        const { data } = await send('Page.captureScreenshot', { format:'png' })
        await writeFile(resolve(directory, `${temporary ? 'deload' : 'general'}-${name}.png`), Buffer.from(data,'base64'))
      }
      async function locate(expression) {
        return wait(() => evaluate(`(() => {
          const target=${expression}
          if (!target || target.disabled || !target.getClientRects().length) return false
          const box=target.getBoundingClientRect(), x=box.x+box.width/2, y=box.y+box.height/2
          if (target.contains(document.elementFromPoint(x,y))) return {x,y}
          target.scrollIntoView({block:'center',behavior:'instant'})
          return false
        })()`))
      }
      async function pointer(expression, kind) {
        const {x,y}=await locate(expression)
        if (kind==='touch') {
          await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
          await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
        } else {
          await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1})
          await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1})
        }
      }
      async function sameScreen(name, expression, kind, ready, preserveScroll=true) {
        if (expression) await locate(expression)
        const before=await measure(), count=await fades()
        if (expression) await pointer(expression, kind)
        else await evaluate('history.back()')
        await wait(ready)
        await frames()
        const after=await measure()
        observations.push({ name, fades:(await fades())-count, before, after, preserveScroll })
      }
      async function style(label,state) {
        await locate(button(label))
        await evaluate(pageSettled)
        const value=await evaluate(`(() => {
          const node=${button(label)}, css=getComputedStyle(node)
          const pseudo=['::before','::after'].map(name=>{const s=getComputedStyle(node,name);return {content:s.content,border:s.borderColor,background:s.backgroundColor,shadow:s.boxShadow}})
          const filter=document.querySelector('[data-dropdown-label="저장된 루틴 필터"]'), f=getComputedStyle(filter)
          return { state:${JSON.stringify(state)},border:css.borderColor,style:css.borderStyle,outline:css.outlineStyle,shadow:css.boxShadow,
            background:css.backgroundColor,pressed:node.getAttribute('aria-pressed'),pseudo,filter:{border:f.borderColor,background:f.backgroundColor},
            focusVisible:node.matches(':focus-visible'),color:css.color }
        })()`)
        return value
      }
      const styles=[]
      await wait(()=>has('선택'))
      for (const kind of ['mouse','touch']) {
        await send('Emulation.setTouchEmulationEnabled',{enabled:kind==='touch',maxTouchPoints:1})
        await evaluate(`${button('선택')}.scrollIntoView({block:'center',behavior:'instant'})`)
        await locate(button('선택'))
        styles.push(await style('선택',kind+'-entry'))
        await sameScreen(kind+' enter',button('선택'),kind,active)
        styles.push(await style('전체 선택',kind+'-empty'))
        if (kind==='mouse') await capture('empty')
        const first=element(routineCard+' button[aria-pressed]')
        await sameScreen(kind+' card select',first,kind,()=>has('1개 삭제'))
        styles.push(await style('선택 해제',kind+'-partial'))
        if (kind==='mouse') await capture('partial')
        await sameScreen(kind+' card deselect',first,kind,()=>has('0개 삭제'))
        await sameScreen(kind+' card reselect',first,kind,()=>has('1개 삭제'))
        await sameScreen(kind+' clear',button('선택 해제'),kind,()=>has('0개 삭제'))
        await sameScreen(kind+' all',button('전체 선택'),kind,()=>has((temporary?2:3)+'개 삭제'))
        styles.push(await style('선택 해제',kind+'-all'))
        if (kind==='mouse') await capture('all')
        await chooseDropdown(evaluate,'[data-dropdown-label="저장된 루틴 필터"]','newest')
        await wait(()=>has('0개 삭제'))
        await sameScreen(kind+' select filtered list',button('전체 선택'),kind,()=>has((temporary?2:3)+'개 삭제'))
        const detail=element(routineCard+' button[aria-label$=" 상세보기"]')
        await locate(detail)
        const beforeDetail=await measure(), beforeFade=await fades()
        await pointer(detail,kind)
        await wait(async()=>!await active())
        await frames()
        const detailFades=(await fades())-beforeFade
        const previousFade=await fades()
        const back=element(temporary?'button[aria-label="이전으로"]':'button[aria-label="루틴 목록으로"]')
        await pointer(back,kind)
        await wait(active)
        await wait(()=>evaluate(`Math.abs(scrollY-${beforeDetail.scroll})<=2`))
        await frames()
        observations.push({name:kind+' detail',detailFades,returnFades:(await fades())-previousFade,returnedSelection:await has((temporary?2:3)+'개 삭제'),
          returnedFilter:await evaluate(`${element('[data-dropdown-label="저장된 루틴 필터"]')}.dataset.value`)})
        await chooseDropdown(evaluate,'[data-dropdown-label="저장된 루틴 필터"]','all')
        if (kind==='mouse') await sameScreen('mouse cancel',element(bulkFooter+' button:first-child'),kind,async()=>!await active())
        else await sameScreen('touch system back',null,kind,async()=>!await active())
      }
      await send('Emulation.setTouchEmulationEnabled',{enabled:false})
      await pointer(button('선택'),'mouse')
      await wait(active)
      await pointer(button('전체 선택'),'mouse')
      await wait(()=>has('선택 해제'))
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9})
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9})
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8})
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9,modifiers:8})
      const keyboard=await evaluate(`(() => { const button=${button('선택 해제')}, css=getComputedStyle(button);return { focused:document.activeElement===button,visible:button.matches(':focus-visible'),outline:css.outlineStyle,width:css.outlineWidth } })()`)
      await sameScreen('delete confirmation',element(bulkFooter+' button:last-child'),'mouse',()=>evaluate('!!document.querySelector("dialog[open]")'),false)
      const deleteButton=`[...document.querySelectorAll('dialog[open] button')].find(b=>b.textContent==='삭제')`
      await sameScreen('delete success',deleteButton,'mouse',async()=>!await active(),false)
      const trustedPointers=await evaluate('window.selectionPointers')
      const result={temporary,styles,observations,keyboard,trustedPointers}
      if (captureDir) await writeFile(resolve(captureDir,`${temporary?'deload':'general'}-observations.json`),JSON.stringify(result,null,2))
      for (const entry of styles) {
        assert.equal(entry.border,'rgba(0, 0, 0, 0)',entry.state)
        assert.equal(entry.background,'rgba(0, 0, 0, 0)',entry.state)
        assert.equal(entry.outline,'none',entry.state)
        assert.equal(entry.shadow,'none',entry.state)
        assert.deepEqual(entry.filter,styles[0].filter,entry.state)
        assert(entry.pseudo.every(p=>p.content==='none'||p.content==='normal'),entry.state)
      }
      for (const entry of observations) {
        if ('detailFades' in entry) {
          assert(entry.detailFades>0,entry.name+' must animate actual detail entry')
          assert(entry.returnFades>0,entry.name+' must animate actual detail return')
          assert(entry.returnedSelection,entry.name)
          assert.equal(entry.returnedFilter,'newest',entry.name)
        } else {
          assert.equal(entry.fades,0,entry.name)
          if (entry.preserveScroll) assert(Math.abs(entry.after.scroll-Math.min(entry.before.scroll,entry.after.max))<=2,JSON.stringify(entry))
        }
      }
      assert.deepEqual(keyboard,{focused:true,visible:true,outline:'solid',width:'2px'})
      assert(trustedPointers.some(([type,trusted])=>type==='mouse'&&trusted))
      assert(trustedPointers.some(([type,trusted])=>type==='touch'&&trusted))
      assert.deepEqual(browserErrors,[])
    }))
}

for (const temporary of [false, true]) {
  test(`bulk routine deletion preserves card appearance, navigation and filter scope (${temporary ? 'deload' : 'general'})`,
    { timeout: 55000 }, () => withRoutineBrowser(async ({ send, evaluate, wait, browserErrors }) => {
      await wait(() => evaluate("typeof window.loadRoutineList === 'function'"))
      await evaluate('window.weekSwapFixture=true; window.bulkRoutineFixture=true; window.loadRoutineList()')
      await wait(() => evaluate('typeof window.listUi?.enterDeloadBulk === "function"'))
      if (temporary) await evaluate('window.listUi.enterDeloadBulk()')
      const click = (label, root = 'body') => evaluate(`[...document.querySelector(${JSON.stringify(root)}).querySelectorAll('button')].find(b => b.getClientRects().length && b.textContent.trim() === ${JSON.stringify(label)}).click()`)
      const cards = () => evaluate(`[...document.querySelectorAll('${routineCard}')].filter(card => card.getClientRects().length).map(card => {
        const view = getComputedStyle(card), box = card.getBoundingClientRect();
        return { label:card.getAttribute('aria-label'), background:view.backgroundColor + view.backgroundImage, border:view.borderColor,
          color:view.color, opacity:view.opacity, width:box.width, height:box.height };
      })`)
      const active = () => evaluate(`!!document.querySelector('${bulkFooter}')?.getClientRects().length`)
      const visibleText = text => evaluate(`[...document.querySelectorAll('button')].some(b => b.getClientRects().length && b.textContent.trim() === ${JSON.stringify(text)})`)
      const capture = async name => {
        if (!process.env.BULK_REVIEW_CAPTURE_DIR) return
        const directory = resolve(process.env.BULK_REVIEW_CAPTURE_DIR)
        await mkdir(directory, { recursive: true })
        const { data } = await send('Page.captureScreenshot', { format: 'png' })
        await writeFile(resolve(directory, `${temporary ? 'deload' : 'general'}-${name}.png`), Buffer.from(data, 'base64'))
      }
      await send('Emulation.setDeviceMetricsOverride', { width:393, height:850, deviceScaleFactor:1, mobile:false })
      await send('Emulation.setEmulatedMedia', { features: [{ name:'prefers-reduced-motion', value:'reduce' }] })
      await wait(() => visibleText('선택'))
      await evaluate(`document.querySelector('${routineCard}').scrollIntoView({block:'center'})`)
      await capture('01-default')
      const before = await cards()
      assert.notEqual(before[0].background, before.at(-1).background)
      await click('선택')
      await wait(active)
      assert.equal(await evaluate(`document.querySelector('${bulkFooter} button:last-child').disabled`), true)
      assert.equal(await evaluate('!!document.querySelector(\'nav[aria-label="기본 탐색"]\')'), false)
      const unchecked = await cards()
      assert.deepEqual(unchecked.map(c => c.background), before.map(c => c.background))
      await click('전체 선택')
      const checked = await cards()
      assert.equal(checked.length, unchecked.length)
      for (let i=0; i<checked.length; i++) {
        const { border: oldBorder, ...oldCard } = unchecked[i]
        const { border, ...card } = checked[i]
        assert.deepEqual(card, oldCard)
        assert.notEqual(border, oldBorder)
        assert.equal(border, temporary ? 'rgb(120, 184, 154)' : 'rgb(108, 147, 198)')
      }
      assert.equal(await evaluate(`[...document.querySelectorAll('${routineCard} button[aria-pressed]')].every(b=>b.getAttribute('aria-pressed')==='true')`), true)
      await capture('02-all-selected')
      await click('선택 해제')
      await evaluate(`document.querySelector('${routineCard} button[aria-pressed]').click()`)
      await wait(() => visibleText('1개 삭제'))
      await evaluate(`document.querySelector('${routineCard}').scrollIntoView({block:'center'})`)
      await capture('05-assigned-selected')
      await click('선택 해제')
      await evaluate(`[...document.querySelectorAll('${routineCard} button[aria-pressed]')].at(-1).click()`)
      await evaluate(`[...document.querySelectorAll('${routineCard}')].at(-1).scrollIntoView({block:'center'})`)
      await capture('06-unassigned-selected')
      await click('선택 해제')
      await evaluate(`document.querySelector('${routineCard} button[aria-pressed]').click()`)
      const scroll = await evaluate('scrollY')
      await evaluate(`document.querySelector('${routineCard} button[aria-label$=" 상세보기"]').click()`)
      await wait(async () => !await active())
      await evaluate('history.back()')
      await wait(active)
      assert.equal(await visibleText('1개 삭제'), true)
      await wait(() => evaluate(`Math.abs(scrollY-${scroll})<2`))
      await evaluate('history.back()')
      await wait(async () => !await active())
      await click('선택')
      await wait(active)
      await click('전체 선택')
      await evaluate("document.querySelector('[data-week-grid] button[data-week-day]').click()")
      await wait(() => visibleText('0개 삭제'))
      await click('전체 선택')
      await wait(() => visibleText('1개 삭제'))
      await evaluate("document.querySelector('[data-week-grid] button[data-week-day]').click()")
      await wait(() => visibleText('0개 삭제'))
      if (!temporary) {
        await evaluate('window.listUi.presetSamples=true; window.listUi.refresh()')
        await wait(() => evaluate('!!document.querySelector("[aria-label=\'2번 프리셋 보기\']")'))
        await click('전체 선택')
        await evaluate('document.querySelector("[aria-label=\'2번 프리셋 보기\']").click()')
        await wait(() => visibleText('0개 삭제'))
        await evaluate('document.querySelector("[aria-label=\'1번 프리셋 보기\']").click()')
      }
      await click('전체 선택')
      await chooseDropdown(evaluate, '[data-dropdown-label="저장된 루틴 필터"]', 'unassigned')
      await wait(() => visibleText('0개 삭제'))
      await click('전체 선택')
      await wait(() => visibleText('1개 삭제'))
      await evaluate(`document.querySelector('${routineCard}').scrollIntoView({block:'center'})`)
      await capture('03-filtered')
      for (const width of [320, 360, 393, 430, 1280]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height:850, deviceScaleFactor:1, mobile:false })
        assert.equal(await evaluate(`(() => {
          const footer=document.querySelector('${bulkFooter}'), [left,right]=footer.querySelectorAll('button'), box=footer.getBoundingClientRect();
          return document.documentElement.scrollWidth<=innerWidth && box.bottom===innerHeight
            && Math.abs(left.offsetWidth-right.offsetWidth)<=1 && box.left>=0 && box.right<=innerWidth;
        })()`), true, String(width))
      }
      await click('1개 삭제', bulkFooter)
      await wait(() => evaluate('!!document.querySelector("dialog[open]")'))
      await capture('04-confirmation')
      await send('Emulation.setDeviceMetricsOverride', { width:393, height:850, deviceScaleFactor:1, mobile:false })
      await capture('07-mobile-confirmation')
      await click('취소','dialog[open]')
      await wait(() => evaluate('!document.querySelector("dialog[open]")'))
      assert.equal(await visibleText('1개 삭제'), true)
      await evaluate('window.listUi.bulkConflict=true')
      await click('1개 삭제', bulkFooter)
      await wait(() => evaluate('!!document.querySelector("dialog[open]")'))
      await click('삭제','dialog[open]')
      await wait(() => evaluate('!document.querySelector("dialog[open]")'))
      await wait(() => visibleText('1개 삭제'))
      assert.equal((await cards()).length, 1)
      await evaluate(`window.listUi.bulkConflict=false; window.listUi.loseBulkAck=${temporary}`)
      await click('1개 삭제', bulkFooter)
      await wait(() => evaluate('!!document.querySelector("dialog[open]")'))
      await click('삭제','dialog[open]')
      if (temporary) {
        await wait(() => visibleText('다시 확인'))
        await click('다시 확인')
      }
      await wait(async () => !await active())
      if (temporary) {
        const last = await evaluate("window.listUi.requests.filter(r=>r.method==='DELETE').slice(-2).map(r=>r.body)")
        assert.deepEqual(last[0], last[1])
        assert.equal(last[0].routines.length, 1)
      } else assert.equal((await evaluate('window.listUi.bulkTargets')).length, 1)
      await chooseDropdown(evaluate, '[data-dropdown-label="저장된 루틴 필터"]', 'all')
      await wait(() => visibleText('선택'))
      await click('선택')
      await wait(active)
      await click('전체 선택')
      const remaining = temporary ? 1 : 2
      await wait(() => visibleText(remaining + '개 삭제'))
      await click(remaining + '개 삭제', bulkFooter)
      await wait(() => evaluate('!!document.querySelector("dialog[open]")'))
      await click('삭제', 'dialog[open]')
      await wait(async () => !await active())
      assert.equal((await cards()).length, 0)
      assert.equal(await visibleText('선택'), false)
      assert.deepEqual(browserErrors, [])
    }))
}

const weekSwapGrid = scheduleCard + ' [data-week-grid]'

// Past days show an outcome, so the result must not depend on the weekday the test runs on.
const fixToday = date => "{ const RealDate = Date; const now = RealDate.parse('" + date + "T03:00:00Z'); window.Date = class extends RealDate { constructor(...args) { super(...(args.length ? args : [now])) } static now() { return now } }; }"

async function loadWeekSwapFixture({ evaluate, wait }) {
  await wait(() => evaluate("typeof window.loadRoutineList === 'function'"))
  await evaluate('window.weekSwapFixture=true; ' + fixToday('2026-11-11'))
  await evaluate('window.loadRoutineList()')
}

async function dragWeekSlots({ send, evaluate, wait }, from, to, { touch = false, offline = false, beforeDrop } = {}) {
  await evaluate(`document.querySelector(${JSON.stringify(weekSwapGrid)}).scrollIntoView({block: 'center', behavior: 'instant'})`)
  const slots = await wait(() => evaluate(`(() => {
    const grid = document.querySelector(${JSON.stringify(weekSwapGrid)});
    const source = grid.querySelectorAll('button[data-week-day]')[${from}];
    const hit = source?.getBoundingClientRect();
    if (!hit || !source.contains(document.elementFromPoint(hit.left + hit.width / 2, hit.top + hit.height / 2))) return false;
    return [...grid.querySelectorAll('button[data-week-day]')].map(button => {
      const rect = button.getBoundingClientRect();
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, date: button.dataset.weekDay };
    });
  })()`))
  const dispatch = (type, { x, y }) => touch
    ? send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    : send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1,
      clickCount: type === 'mouseMoved' ? 0 : 1 })
  if (!touch) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: slots[from].x, y: slots[from].y, buttons: 0 })
  await dispatch(touch ? 'touchStart' : 'mousePressed', slots[from])
  let drop = slots[to]
  if (!offline) {
    await wait(() => evaluate(`document.querySelector('[data-swap-source]')?.dataset.weekDay === ${JSON.stringify(slots[from].date)}`))
    const targetSelector = weekSwapGrid + ' [data-week-day="' + slots[to].date + '"]'
    drop = await evaluate(`(() => {
      const target = document.querySelector(${JSON.stringify(targetSelector)})
      const rect = target.getBoundingClientRect()
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, date: target.dataset.weekDay }
    })()`)
    await dispatch(touch ? 'touchMove' : 'mouseMoved', drop)
    await wait(() => evaluate(`document.querySelector('[data-swap-target]')?.dataset.weekDay === ${JSON.stringify(drop.date)}`))
    await beforeDrop?.()
  }
  await dispatch(touch ? 'touchEnd' : 'mouseReleased', drop)
}

test('a copied routine stays under its original until the list is filtered or left', { timeout: 60000 }, () =>
  withRoutineBrowser(async ({ send, evaluate, wait, browserErrors }) => {
    await wait(() => evaluate("typeof window.loadRoutineList === 'function'"))
    await evaluate('window.loadRoutineList()')
    await wait(() => evaluate('typeof window.listUi?.showHome === "function"'))
    await evaluate('window.listUi.publishSaved = true')
    await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
    const button = label => `[...document.querySelectorAll('button')].find(b => b.checkVisibility() && !b.disabled && (b.textContent.trim() === ${JSON.stringify(label)} || b.ariaLabel === ${JSON.stringify(label)}))`
    const click = async label => { await wait(() => evaluate(`!!${button(label)}`)); await evaluate(`${button(label)}.click()`); await evaluate(pageSettled) }
    const names = () => evaluate(`[...document.querySelectorAll('${routineCard}')].filter(card => card.checkVisibility()).map(card => card.ariaLabel.replace(' 루틴 카드', ''))`)
    const listed = async expected => {
      await wait(async () => JSON.stringify(await names()) === JSON.stringify(expected)).catch(() => {})
      assert.deepEqual(await names(), expected)
    }
    const text = value => wait(() => evaluate(`document.body.innerText.includes(${JSON.stringify(value)})`))
    const capture = async name => {
      if (!process.env.COPY_CAPTURE_DIR) return
      await mkdir(resolve(process.env.COPY_CAPTURE_DIR), { recursive: true })
      const { data } = await send('Page.captureScreenshot', { format: 'png' })
      await writeFile(resolve(process.env.COPY_CAPTURE_DIR, name + '.png'), Buffer.from(data, 'base64'))
    }
    const push = '상체 PUSH · 매우 긴 루틴 이름의 말줄임 검토', run = '달리기', legs = '태그 없는 매우 긴 하체 루틴 이름'
    await listed([run, push, legs])
    await evaluate(`document.querySelector('${routineCard}').scrollIntoView({ block: 'start' })`)
    await click(push + ' 메뉴')
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('[role="menuitem"]')].filter(item => item.checkVisibility()).map(item => item.textContent)`), ['수정', '복제', '삭제'])
    await capture('menu')
    await click('복제')
    await listed([run, push, push + ' 복사본', legs])
    await text('추가할 수 없는 종목 1개를 빼고 복제했어요.')
    await capture('copied')

    // An unanswered copy keeps its request, so pressing again cannot make two.
    await evaluate('window.listUi.loseSave = true')
    await click(push + ' 메뉴'); await click('복제')
    await wait(() => evaluate('window.listUi.routineWrites.length === 2'))
    await listed([run, push, push + ' 복사본', legs])
    await click(push + ' 메뉴'); await click('복제')
    await listed([run, push, push + ' 복사본 2', push + ' 복사본', legs])
    const writes = await evaluate('window.listUi.routineWrites')
    assert.equal(writes[1].id, writes[2].id)
    assert.notEqual(writes[0].id, writes[1].id)
    assert.equal(writes[0].weightPlacements.length, 3)

    await chooseDropdown(evaluate, '[data-dropdown-label="저장된 루틴 필터"]', 'newest')
    await listed([push + ' 복사본 2', push + ' 복사본', run, legs, push])
    await chooseDropdown(evaluate, '[data-dropdown-label="저장된 루틴 필터"]', 'all')
    await listed([run, push, push + ' 복사본 2', push + ' 복사본', legs])
    await click(legs + ' 메뉴'); await click('복제')
    await listed([run, push, push + ' 복사본 2', push + ' 복사본', legs, legs + ' 복사본'])
    await evaluate('window.listUi.showHome()'); await evaluate(pageSettled)
    await evaluate('window.listUi.showRoutines()'); await evaluate(pageSettled)
    await listed([run, push, legs + ' 복사본', push + ' 복사본 2', push + ' 복사본', legs])

    // The detail opens a filled form. Leaving it saves nothing.
    const form = 'form[aria-label="루틴 생성"]'
    const saved = await evaluate('window.listUi.routineWrites.length')
    await click(push + ' 상세')
    await wait(() => evaluate(`!!${button('루틴 복제')}`))
    await evaluate(`${button('루틴 복제')}.scrollIntoView({ block: 'end' })`)
    await capture('detail')
    for (const width of [320, 393]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: true })
      const [remove, copy] = await evaluate(`[${button('루틴 삭제')}, ${button('루틴 복제')}].map(b => { const r = b.getBoundingClientRect(); return [r.top, r.height, r.width, b.scrollWidth <= b.clientWidth] })`)
      assert.deepEqual(remove, copy, 'both actions share one row at ' + width)
      assert.ok(copy[1] >= 44 && copy[3])
    }
    await click('루틴 복제')
    await wait(() => evaluate(`!!document.querySelector('${form}')`))
    await text('추가할 수 없는 종목 1개를 뺐어요.')
    await capture('form')
    assert.equal(await evaluate(`document.querySelector('${form} input[placeholder="나의 루틴"]').value`), push + ' 복사본 3')
    await click('루틴 상세로')
    await wait(() => evaluate(`!!${button('루틴 복제')}`))
    assert.equal(await evaluate('window.listUi.routineWrites.length'), saved)
    await click('루틴 복제')
    await click('루틴 생성')
    await wait(() => evaluate(`window.listUi.routineWrites.length === ${saved + 1}`))
    await wait(() => evaluate(`!document.querySelector('${form}') && !!document.querySelector('dialog[open]')`))
    await capture('offer')
    assert.equal(await evaluate(`!!document.querySelector('[aria-label="루틴 상세"]')`), false, 'saving returns to the list')
    assert.deepEqual(browserErrors, [])
  }))

test('WORK 10 closeout removes the swap button and its idle row in both routine modes', { timeout: 45000 }, () =>
  withRoutineBrowser(async bridge => {
    const { send, evaluate, wait, browserErrors } = bridge
    await loadWeekSwapFixture(bridge)
    const writes = () => evaluate("window.listUi.requests.filter(request => request.method === 'PUT')")
    const labels = () => evaluate(`[...document.querySelectorAll(${JSON.stringify(weekSwapGrid + ' button [data-week-info]')})].map(info => info.title)`)
    const ready = () => wait(() => evaluate(`!!document.querySelector(${JSON.stringify(weekSwapGrid + '[data-week-swap]')})`))
    const validateLayout = async (width, mobile) => {
      await send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile })
      await ready()
      const geometry = await evaluate(`(() => {
        const card = document.querySelector(${JSON.stringify(scheduleCard)});
        const grid = card.querySelector('[data-week-grid]');
        const gridBox = grid.getBoundingClientRect(), cardBox = card.getBoundingClientRect();
        const buttons = [...card.querySelectorAll('button')];
        const edit = buttons.find(button => button.textContent.trim() === '주간 일정 편집');
        return {
          removed: !buttons.some(button => button.textContent.trim() === '일정 교환'),
          idleRow: grid.parentElement.getBoundingClientRect().bottom - gridBox.bottom,
          gap: edit.getBoundingClientRect().top - gridBox.bottom,
          editReady: !edit.disabled && edit.getBoundingClientRect().width > 0,
          contained: cardBox.left >= 0 && cardBox.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth,
        };
      })()`)
      assert.equal(geometry.removed, true)
      assert.ok(Math.abs(geometry.idleRow) < 1, 'the idle status occupies no grid row or gap')
      assert.ok(geometry.gap >= 0 && geometry.gap <= 24, 'normal spacing leads directly to schedule editing')
      assert.ok(geometry.editReady && geometry.contained)
    }
    const openEditor = async () => {
      await evaluate(`[...document.querySelectorAll(${JSON.stringify(scheduleCard + ' button')})]
        .find(button => button.textContent.trim() === '주간 일정 편집').click()`)
      await wait(() => evaluate("!!document.querySelector('form[aria-label=\"주간 일정 편집\"]')"))
    }

    await validateLayout(320, true)
    await validateLayout(1280, false)
    const general = await labels()
    await dragWeekSlots(bridge, 0, 2, { beforeDrop: async () => assert.equal((await writes()).length, 0) })
    await wait(async () => (await labels())[0] === general[2])
    assert.deepEqual(await labels(), [general[2], general[1], general[0], ...general.slice(3)])
    assert.equal((await writes()).length, 1)
    await ready()
    await openEditor()
    await evaluate('window.history.back()')
    await ready()

    await evaluate('window.listUi.enterDeloadSwap()')
    await wait(() => evaluate("!!document.querySelector('[aria-label=\"디로딩 루틴\"] [data-week-swap]')"))
    await validateLayout(1280, false)
    await validateLayout(393, true)
    await send('Emulation.setTouchEmulationEnabled', { enabled: true })
    const deload = await labels()
    await dragWeekSlots(bridge, 0, 2, { touch: true, beforeDrop: async () => assert.equal((await writes()).length, 1) })
    await wait(async () => (await labels())[2] === deload[0])
    assert.deepEqual(await labels(), [deload[2], deload[1], deload[0], ...deload.slice(3)])
    const submitted = await writes()
    assert.equal(submitted.length, 2)
    assert.equal(submitted[1].body.assignments[0].routineId, null)
    await ready()
    await openEditor()
    assert.deepEqual(browserErrors, [])
  }))

test('WORK 10 schedule swaps keep the displayed week and publish both dates only after acknowledgement', { timeout: 60000 }, () =>
  withRoutineBrowser(async bridge => {
    const { send, evaluate, wait, browserErrors } = bridge
    await loadWeekSwapFixture(bridge)
    const grid = weekSwapGrid
    const points = () => evaluate(`[...document.querySelectorAll(${JSON.stringify(grid + ' button[data-week-day]' )})].map(button => {
      const rect = button.getBoundingClientRect()
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    })`)
    const labels = () => evaluate(`[...document.querySelectorAll(${JSON.stringify(grid + ' button[data-week-day] [data-week-info]')})].map(item => item.title)`)
    const writes = () => evaluate("window.listUi.requests.filter(request => request.method === 'PUT')")
    const ready = () => wait(() => evaluate(`!!document.querySelector(${JSON.stringify(grid + '[data-week-swap]')})`))
    const lifted = () => wait(() => evaluate("!!document.querySelector('[data-swap-source]')"))
    const mouse = (type, point) => send('Input.dispatchMouseEvent', { type, ...point,
      button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: type === 'mouseMoved' ? 0 : 1 })
    const touch = (type, point) => send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] })
    const drag = (from, to, options) => dragWeekSlots(bridge, from, to, options)

    await send('Emulation.setDeviceMetricsOverride', { width: 430, height: 710, deviceScaleFactor: 1, mobile: true })
    await ready()
    const before = await labels()
    let slots = await points()
    assert.equal(slots.length, 7)
    await evaluate('window.listUi.holdSwap=true')
    await mouse('mousePressed', slots[0])
    await lifted()
    slots = await points()
    await mouse('mouseMoved', slots[2])
    await wait(() => evaluate("!!document.querySelector('[data-swap-target]')"))
    assert.equal(await evaluate("document.querySelector('[data-swap-target]').dataset.weekDay"), '2026-11-11')
    assert.deepEqual(await writes(), [])
    assert.deepEqual(await labels(), before)
    await mouse('mouseReleased', slots[2])
    await wait(() => evaluate("typeof window.listUi.releaseSwap === 'function'"))
    assert.deepEqual(await labels(), before, 'pending response keeps the two original slots')
    const [first] = await writes()
    const [upper, running] = await evaluate('window.listUi.ids')
    assert.deepEqual(first.body, { dataGeneration: '9007199254740993', expectedStateVersion: '1', timeZone: 'Asia/Seoul',
      expectedPresetVersion: '1', assignments: [{ dayOfWeek: 1, routineId: running }, { dayOfWeek: 3, routineId: upper },
        { dayOfWeek: 5, routineId: upper }], swapWeekStart: '2026-11-09' })
    await evaluate('window.listUi.releaseSwap()')
    await wait(async () => (await labels())[0] === before[2])
    assert.deepEqual(await labels(), [before[2], before[1], before[0], ...before.slice(3)])
    await ready()
    slots = await points()
    await mouse('mousePressed', slots[0])
    await lifted()
    await mouse('mouseMoved', { x: 1, y: slots[0].y })
    await mouse('mouseReleased', { x: 1, y: slots[0].y })
    assert.equal((await writes()).length, 1, 'cannot drop outside the grid into another week')

    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 })
    await touch('touchStart', slots[2])
    await lifted()
    await touch('touchCancel')
    await wait(() => evaluate("!document.querySelector('[data-swap-source]')"))
    await evaluate('window.listUi.loseAck=true')
    await touch('touchStart', slots[2])
    await lifted()
    await touch('touchMove', slots[1])
    await wait(() => evaluate("document.querySelector('[data-swap-target]')?.dataset.weekDay === '2026-11-10'"))
    await touch('touchEnd')
    await wait(async () => (await labels())[1] === before[0])
    assert.equal((await writes()).length, 2, 'a lost response is reconciled by GET')
    assert(await evaluate("window.listUi.requests.at(-1).method === 'GET'"))
    await ready()
    assert.equal((await writes()).length, 2, 'pointer cancellation never writes')
    await send('Emulation.setTouchEmulationEnabled', { enabled: false })
    const confirmed = await labels()
    await evaluate(`window.listUi.remoteSwap([{dayOfWeek:5,routineId:${JSON.stringify(upper)}}])`)
    await drag(0, 1)
    await wait(async () => (await writes()).length === 3)
    await wait(async () => (await labels())[0] === '휴식')
    await ready()
    assert.deepEqual(await labels(), ['휴식', '휴식', '휴식', '휴식', confirmed[4], '휴식', '휴식'])
    await evaluate('window.listUi.presetSamples=true; window.listUi.refresh()')
    await wait(() => evaluate("!!document.querySelector('button[aria-label=\"2번 프리셋 보기\"]:enabled')"))
    await evaluate("document.querySelector('button[aria-label=\"2번 프리셋 보기\"]').click()")
    await wait(async () => await evaluate("document.querySelector('button[aria-label=\"2번 프리셋 보기\"]').ariaPressed === 'true'") &&
      (await labels())[0]?.startsWith('태그 없는'))
    await ready()
    const inactive = await labels()
    await drag(0, 1)
    await wait(async () => (await labels())[0] === inactive[1])
    assert.match((await writes()).at(-1).path, /000000000012\/assignments$/)
    assert.deepEqual(await evaluate('window.listUi.calendar().assignments'), [{ dayOfWeek: 5, routineId: upper }])
    await ready()
    await evaluate("Object.defineProperty(navigator, 'onLine', { configurable: true, value: false })")
    await drag(0, 1, { offline: true })
    assert.equal((await writes()).length, 4, 'offline mode does not send or queue the swap')
    await evaluate('delete navigator.onLine; window.listUi.showHome()')
    await wait(() => evaluate("!!document.querySelector('[aria-label=\"이번 주 일정\"]')"))
    assert.equal(await evaluate("!!document.querySelector('[aria-label=\"이번 주 일정\"] [data-week-swap]')"), false)
    await evaluate('window.listUi.showRoutines(); window.listUi.enterDeloadSwap()')
    await wait(() => evaluate("!!document.querySelector('[aria-label=\"디로딩 루틴\"] [data-week-swap]')"))
    const deload = await labels()
    assert.equal(deload.length, 7)
    await drag(0, 1)
    await wait(async () => (await labels())[0] === deload[1])
    const last = (await writes()).at(-1)
    assert.equal(last.body.swap, true)
    assert.match(last.body.requestId, /^[0-9a-f-]{36}$/)
    assert.deepEqual(last.body.assignments, [
      { date: '2026-11-09', routineId: '81000000-1111-4222-9333-000000000003' },
      { date: '2026-11-10', routineId: '81000000-1111-4222-9333-000000000002' },
    ])
    assert.deepEqual(await labels(), [deload[1], deload[0], ...deload.slice(2)])
    await ready()
    await drag(0, 2)
    await wait(async () => (await labels())[2] === deload[1])
    assert.deepEqual((await writes()).at(-1).body.assignments, [
      { date: '2026-11-09', routineId: null },
      { date: '2026-11-11', routineId: '81000000-1111-4222-9333-000000000003' },
    ])
    const confirmedWrites = (await writes()).length
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 })
    await evaluate("document.body.style.minHeight = '150vh'; window.scrollTo(0, 0)")
    slots = await points()
    await touch('touchStart', slots[1])
    await touch('touchMove', { x: slots[1].x, y: slots[1].y - 75 })
    await touch('touchMove', { x: slots[1].x, y: slots[1].y - 130 })
    await touch('touchEnd')
    await wait(() => evaluate('window.scrollY > 0'))
    assert.equal((await writes()).length, confirmedWrites, 'a quick vertical swipe never sends or queues a swap')
    assert.deepEqual(browserErrors, [])
  }))

test('routine UI preserves individual edits and supports weekly views, compact cards, independent filters and atomic schedule editing', { timeout: 90000 }, () =>
  withRoutineBrowser(async ({ send, evaluate, wait, origin, browserErrors }) => {
    await wait(()=>evaluate('!!window.ui'),'fixture loaded')
    const click=async text=>{await evaluate(`[...(Array.from(document.querySelectorAll('dialog[open]')).at(-1)??document).querySelectorAll('button,summary')].find(b=>b.textContent.trim()===${JSON.stringify(text)}&&!b.disabled).click()`);await evaluate(pageSettled)}
    const dialogText = () => evaluate('document.querySelector("dialog[open]")?.textContent')
    const input=async(selector,value)=>{
      if (selector.includes('data-dropdown-label')) await chooseDropdown(evaluate, selector, value)
      else await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});const p=e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}))})()`)
      await evaluate(pageSettled)
    }
    const verifyLayout=async(name,width)=>{
      await send('Emulation.setDeviceMetricsOverride',{width,height:852,deviceScaleFactor:1,mobile:true});await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
      assert.equal(await evaluate(`document.documentElement.scrollWidth<=${width}`),true,name+' overflow')
      if(name.startsWith('exercise-')&&await evaluate(`!!document.querySelector('input[type="search"]')`))await searchVisible()
    }
    const tap=async selector=>{await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,pointerType:'touch'}));e.click()})()`);await evaluate(pageSettled)}
    const searchVisible=async()=>{
      await tap('input[type="search"]')
      await evaluate(`document.querySelector('dialog[open] input[type="search"]')?.focus({preventScroll:true})`)
      assert.equal(await evaluate(`document.activeElement===document.querySelector('input[type="search"]')`),true,'search receives focus')
      assert.equal(await evaluate(`(()=>{const search=document.querySelector('input[type="search"]'),header=search.form.querySelector('header'),r=search.getBoundingClientRect();return r.top>=(header?.getBoundingClientRect().bottom??0)&&r.bottom<innerHeight})()`),true,'search input is visible below the edit header')
      assert.equal(await evaluate(`(()=>{const search=document.querySelector('input[type="search"]'),footer=search.form.querySelector('footer');return !footer||search.getBoundingClientRect().bottom<=(getComputedStyle(footer).visibility==='hidden'?innerHeight:footer.getBoundingClientRect().top)})()`),true,'save button cannot overlay search')
    }
    const identityMatches=async()=>{
      const value=await evaluate(`(()=>{const controls=[document.querySelector('input[placeholder="나의 루틴"]'),document.querySelector('[data-dropdown-label="루틴 태그"]')];return controls.map(e=>{const s=getComputedStyle(e.tagName==='BUTTON'?e.firstElementChild:e),l=getComputedStyle(e.closest('label')??e.parentElement.parentElement);return ['height','padding','fontSize','color','backgroundColor','borderColor','borderWidth','borderRadius'].map(k=>s[k]).concat(['fontSize','color','gap'].map(k=>l[k]))})})()`)
      assert.equal(value[0][2],'16px','the editable name avoids Safari focus zoom')
      assert.equal(value[1][2],'14px','the tag button keeps its typography')
      assert.deepEqual([value[0][0], value[0][1], value[0][7], value[0][10]], ['48px', '8px 12px', '5px', '4px'])
      assert.deepEqual([value[1][0], value[1][7]], ['48px', '5px'], 'the tag selector uses the approved connected geometry')
      assert.deepEqual(value[0].slice(3,7), value[1].slice(3,7), 'name and tag retain the same colors and field border width')
    }

    const viewport = width => send('Emulation.setDeviceMetricsOverride',{width,height:852,deviceScaleFactor:1,mobile:true})
    const verifyScrollBoundary = async selector => {
      const target = await evaluate(`(()=>{
        const e=document.querySelector(${JSON.stringify(selector)});
        if (e.scrollHeight<=e.clientHeight) e.style.maxHeight='70px';
        e.scrollIntoView({block:'center'});e.scrollTop=e.scrollHeight;
        const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
        return {x,y,page:scrollY,overflow:e.scrollHeight>e.clientHeight,hit:e.contains(document.elementFromPoint(x,y))};
      })()`)
      assert.ok(target.overflow && target.hit, 'the nested scroll area receives the wheel input')
      await send('Input.dispatchMouseEvent',{type:'mouseWheel',x:target.x,y:target.y,deltaX:0,deltaY:160})
      await new Promise(r=>setTimeout(r,140))
      assert.equal(await evaluate('scrollY'),target.page,'wheel input at the nested boundary stays inside the control')
      await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});e.style.removeProperty('max-height');e.scrollTop=0})()`)
    }
    const closeKeyboard = async () => {
      await evaluate(`(()=>{document.activeElement.blur();delete visualViewport.height;delete visualViewport.offsetTop;delete visualViewport.pageTop;visualViewport.dispatchEvent(new Event('resize'))})()`)
      await wait(() => evaluate(`[...document.querySelectorAll('form footer')].some(e=>e.getClientRects().length&&getComputedStyle(e).visibility==='visible')`))
    }
    const keyboardField = async (selector, { manual = false, fits = false, grows = false } = {}) => {
      await evaluate(`(()=>{
        const e=document.querySelector(${JSON.stringify(selector)}), vv=visualViewport;
        e.focus({preventScroll:true});
        if (!e.closest('dialog') && !${fits}) window.scrollTo(0,Math.max(0,scrollY+e.getBoundingClientRect().top-680));
        else if (${fits}) window.scrollTo(0,0);
        window.keyboardEntryScroll=scrollY;
        Object.defineProperty(vv,'height',{configurable:true,value:innerHeight-140});
        Object.defineProperty(vv,'offsetTop',{configurable:true,value:18});
        Object.defineProperty(vv,'pageTop',{configurable:true,get:()=>scrollY+vv.offsetTop});
        vv.dispatchEvent(new Event('resize'));
        Object.defineProperty(vv,'height',{configurable:true,value:innerHeight-390});
        vv.dispatchEvent(new Event('resize'));
      })()`)
      await wait(() => evaluate(`(()=>{
        const e=document.activeElement,d=e.closest('dialog'),f=e.closest('form'),r=e.getBoundingClientRect(),vv=visualViewport;
        const top=Math.max(vv.offsetTop,d?d.getBoundingClientRect().top:f.querySelector('header').getBoundingClientRect().bottom);
        return e.matches(${JSON.stringify(selector)})&&parseFloat(getComputedStyle(e).fontSize)>=16
          &&getComputedStyle(f.querySelector('footer')).visibility==='hidden'&&vv.scale===1
          &&r.top>=top-1&&r.bottom<=vv.offsetTop+vv.height+1&&r.left>=0&&r.right<=innerWidth
          &&(!d||d.getBoundingClientRect().bottom<=vv.offsetTop+vv.height);
      })()`))
      await new Promise(r=>setTimeout(r,180))
      if (fits) assert.equal(await evaluate('scrollY===window.keyboardEntryScroll'),true,'a visible field stays in place')
      if (grows) {
        const beforeResize = await evaluate('scrollY')
        await evaluate(`(()=>{const vv=visualViewport,r=document.activeElement.getBoundingClientRect();
          const at=y=>new Touch({identifier:1,target:document.activeElement,clientX:100,clientY:y});
          document.activeElement.dispatchEvent(new TouchEvent('touchstart',{bubbles:true,touches:[at(100)]}));
          document.activeElement.dispatchEvent(new PointerEvent('pointermove',{pointerType:'touch',buttons:1,bubbles:true}));
          document.activeElement.dispatchEvent(new TouchEvent('touchmove',{bubbles:true,touches:[at(103)]}));
          document.activeElement.dispatchEvent(new TouchEvent('touchend',{bubbles:true}));
          Object.defineProperty(vv,'height',{configurable:true,value:r.bottom-vv.offsetTop-35});
          vv.dispatchEvent(new Event('resize'));vv.dispatchEvent(new Event('resize'))})()`)
        await new Promise(r=>setTimeout(r,390))
        const geometry=await evaluate(`({bottom:document.activeElement.getBoundingClientRect().bottom,floor:visualViewport.offsetTop+visualViewport.height,y:scrollY})`)
        assert.ok(geometry.bottom<=geometry.floor+1,'search after a second keyboard resize '+JSON.stringify(geometry))
        assert.ok(geometry.y > beforeResize && geometry.y - beforeResize <= 48, 'search moves only the occluded distance plus margin')
        await evaluate(`visualViewport.dispatchEvent(new Event('resize'))`)
        await new Promise(r=>setTimeout(r,220))
        assert.equal(await evaluate('scrollY'),geometry.y,'duplicate viewport notification does not move the search again')
      }
      if (manual) {
        const entry = await evaluate('({scroll:scrollY,value:document.activeElement.value})')
        await send('Input.insertText',{text:'메모'})
        await new Promise(r=>setTimeout(r,180))
        assert.equal(await evaluate('scrollY'),entry.scroll,'typing does not realign the field')
        await evaluate(`(()=>{const e=document.activeElement;Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,${JSON.stringify(entry.value)});e.dispatchEvent(new Event('input',{bubbles:true}))})()`)
        await evaluate(`window.dispatchEvent(new WheelEvent('wheel'));window.scrollTo(0,scrollY-180);
          window.manualKeyboardScroll=scrollY;Object.defineProperty(visualViewport,'height',{configurable:true,value:innerHeight-415});
          visualViewport.dispatchEvent(new Event('resize'))`)
        await new Promise(r=>setTimeout(r,180))
        assert.equal(await evaluate('scrollY===window.manualKeyboardScroll'),true,'manual scroll is not overridden by viewport changes')
      }
      await closeKeyboard()
      assert.equal(await evaluate(`!document.querySelector('[data-edit-keyboard]')&&[...document.forms].every(f=>!f.style.getPropertyValue('--editor-keyboard-space'))`),true)
    }
    const verifyRoutineMemo = async mode => {
      for (const width of [320,375,393,430]) {
        await viewport(width)
        if (width === 393) {
          const visibleMemo = await evaluate(`(async()=>{
            const memo=document.querySelector('[data-keyboard-editor] textarea'),page=document.scrollingElement;
            window.scrollTo(0,scrollY+memo.getBoundingClientRect().top-165);
            const y=scrollY,limit=page.scrollHeight;
            memo.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,isPrimary:true,pointerType:'touch',pointerId:3}));
            memo.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,isPrimary:true,pointerType:'touch',pointerId:3}));
            memo.focus({preventScroll:true});
            Object.defineProperty(visualViewport,'height',{configurable:true,value:390});
            visualViewport.dispatchEvent(new Event('resize'));await new Promise(r=>setTimeout(r,230));
            return {sameScroll:scrollY===y,sameRange:page.scrollHeight===limit,bottom:memo.getBoundingClientRect().bottom};
          })()`)
          assert.ok(visibleMemo.sameScroll&&visibleMemo.sameRange&&visibleMemo.bottom<=390, mode+' already visible memo stays in place')
          await closeKeyboard()
        }
        const opening = await evaluate(`(async()=>{
          const form=document.querySelector('[data-keyboard-editor]'), fields=form.querySelectorAll('textarea');
          const memo=fields[fields.length-1],page=document.scrollingElement,vv=visualViewport;
          const scroll=window.scrollTo.bind(window),ordinary=page.scrollHeight-page.clientHeight,visible=innerHeight/2-20;
          scroll(0,ordinary);
          const before=memo.getBoundingClientRect(),nativeTarget=Math.round(scrollY+before.top+before.height/2-visible/2);
          const touch=type=>memo.dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:true,pointerType:'touch',pointerId:3}));
          const resize=height=>{Object.defineProperty(vv,'height',{configurable:true,value:height});vv.dispatchEvent(new Event('resize'))};
          const calls=[];
          window.scrollTo=(...args)=>{calls.push(args);scroll(...args)};
          window.routineMemoTest={memo,page,form,scroll,resize,touch,calls,ordinary,visible};
          touch('pointerdown');const prepared=page.scrollHeight-page.clientHeight;
          const beforeFocus={y:scrollY,top:memo.getBoundingClientRect().top};
          touch('pointerup');memo.focus({preventScroll:true});
          scroll(0,nativeTarget);const nativeY=scrollY;
          resize(innerHeight-145);resize(visible+45);resize(visible);
          await new Promise(r=>setTimeout(r,260));
          const first={y:scrollY,bottom:memo.getBoundingClientRect().bottom,calls:calls.length};
          resize(360);await new Promise(r=>setTimeout(r,260));
          return {ordinary,prepared,nativeTarget,nativeY,beforeFocus,beforeTop:before.top,y:scrollY,
            bottom:memo.getBoundingClientRect().bottom,visible:vv.height,calls:calls.length,height:before.height,first};
        })()`)
        assert.ok(opening.nativeTarget>opening.ordinary,mode+' bottom memo needs room before focus '+JSON.stringify(opening))
        assert.ok(opening.prepared>=opening.nativeTarget && opening.nativeY===opening.nativeTarget,
          mode+' can reach native keyboard position on the first tap '+JSON.stringify(opening))
        assert.deepEqual(opening.beforeFocus,{y:opening.ordinary,top:opening.beforeTop})
        assert.ok(opening.bottom<=opening.visible && opening.calls===0,mode+' native placement is left alone '+JSON.stringify(opening))

        const text='윗줄\n'+ '가운데 메모\n'.repeat(32)+'마지막 줄'
        await send('Input.insertText',{text:'첫 줄'})
        await evaluate(`routineMemoTest.memo.select()`)
        await send('Input.insertText',{text})
        await evaluate(`routineMemoTest.memo.setSelectionRange(5,5)`)
        await send('Input.insertText',{text:'수정'})
        const typing=await evaluate(`(()=>{const {memo,calls}=routineMemoTest;
          return {value:memo.value,caret:memo.selectionStart,height:memo.getBoundingClientRect().height,
            content:memo.scrollHeight,client:memo.clientHeight,top:memo.getBoundingClientRect().top,bottom:memo.getBoundingClientRect().bottom,y:scrollY,calls:calls.length};})()`)
        assert.equal(typing.value,text.slice(0,5)+'수정'+text.slice(5))
        assert.equal(typing.caret,7)
        assert.ok(typing.content>typing.client && typing.height===opening.height && typing.bottom<=opening.visible)
        assert.equal(typing.y,opening.y,'typing grows only the internal text scroll range')
        assert.equal(typing.calls,0,'typing and caret movement do not scroll the page from app code')

        await evaluate(`(()=>{const {memo,visible,resize,touch,scroll}=routineMemoTest;
          const other=memo.form.querySelector('input[placeholder="나의 루틴"]');
          other.focus({preventScroll:true});touch('pointerdown');touch('pointerup');memo.focus({preventScroll:true});
          resize(innerHeight);resize(visible);
          window.dispatchEvent(new WheelEvent('wheel'));scroll(0,Math.max(0,scrollY-26));
          window.routineMemoTest.manual=scrollY;visualViewport.dispatchEvent(new Event('scroll'));})()`)
        await new Promise(r=>setTimeout(r,260))
        assert.equal(await evaluate('scrollY===routineMemoTest.manual&&routineMemoTest.memo.selectionStart===7'),true)
        await evaluate(`(()=>{const {memo,resize}=routineMemoTest;
          Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(memo,'');
          memo.dispatchEvent(new Event('input',{bubbles:true}));memo.blur();resize(innerHeight-45);})()`)
        await new Promise(r=>setTimeout(r,220))
        assert.equal(await evaluate(`getComputedStyle(routineMemoTest.form.querySelector('footer')).visibility`),'hidden')
        await evaluate(`delete visualViewport.height;visualViewport.dispatchEvent(new Event('resize'))`)
        await wait(()=>evaluate(`!routineMemoTest.form.hasAttribute('data-memo-keyboard-space')&&
          getComputedStyle(routineMemoTest.form.querySelector('footer')).visibility==='visible'`))
        const closed=await evaluate(`(()=>{const {page,calls,scroll}=routineMemoTest;
          const result={y:scrollY,limit:page.scrollHeight-page.clientHeight,calls:calls.length};
          window.scrollTo=scroll;delete window.routineMemoTest;return result;})()`)
        assert.equal(closed.limit,opening.ordinary,'closing releases only temporary clearance')
        assert.ok(closed.y<=closed.limit&&closed.y>0)
      }
    }
    const cardPosition = label => evaluate(`(()=>{const card=document.querySelector('form section[aria-label="${label}"]'),header=card.closest('form').querySelector('header')
      return {gap:card.getBoundingClientRect().top-header.getBoundingClientRect().bottom,headerTop:header.getBoundingClientRect().top,
        title:card.querySelector('h3').textContent,editingInput:document.activeElement.matches('input,textarea,select')}
    })()`)
    const assertAligned = async (label, title, behavior) => {
      const position = await wait(async()=>{const position=await cardPosition(label);return Math.abs(position.gap-8)<1&&Math.abs(position.headerTop)<1&&position})
      assert.equal(position.title,title)
      assert.equal(position.editingInput,false,'new fields do not receive focus')
      const scroll = await evaluate('window.addedCardScrolls.at(-1)')
      assert.equal(scroll.behavior,behavior)
      if (behavior==='instant') assert.ok(Math.abs(scroll.actual-scroll.top)<1,'reduced motion reaches the target immediately')
    }
    await evaluate(`(()=>{const root=document.scrollingElement,scrollTo=root.scrollTo.bind(root);window.addedCardScrolls=[]
      root.scrollTo=options=>{scrollTo(options);window.addedCardScrolls.push({...options,actual:root.scrollTop})}
    })()`)

    assert.doesNotMatch(await evaluate('document.querySelector("form").textContent'),/운동 요일/)
    await identityMatches()
    await viewport(375)
    await keyboardField('[aria-label="웨이트 2"] textarea',{manual:true})
    await verifyRoutineMemo('edit')
    await viewport(375)
    await evaluate(`document.querySelector('[data-dropdown-label="루틴 태그"]').click()`)
    assert.equal(await evaluate(`document.querySelectorAll('[role="listbox"][aria-label="루틴 태그"] [role="option"]').length`),11)
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('[role="listbox"][aria-label="루틴 태그"]')).overscrollBehaviorY`),'contain')
    await verifyScrollBoundary('[role="listbox"][aria-label="루틴 태그"]')
    const officialTags = [
      ['PUSH', '가슴·어깨·삼두 중심의 밀기 운동'],
      ['PULL', '등·이두 중심의 당기기 운동'],
      ['LEGS', '다리 근육을 집중적으로 훈련하는 루틴'],
      ['FRONT', '신체 전면 근육 중심'],
      ['BACK', '신체 후면 근육 중심'],
      ['FULL', '상체와 하체를 고르게 구성하는 전신 루틴'],
      ['UPPER', '상·하체 분할에서 상체 전반을 담당'],
      ['LOWER', '상·하체 분할에서 하체 전반을 담당'],
      ['CARDIO', '유산소 운동 중심'],
      ['MIXED', '특정 부위나 분할에 얽매이지 않은 자유 구성'],
    ]
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('[role="listbox"][aria-label="루틴 태그"] [role="option"]')).slice(1).map(b=>[b.querySelector('strong').textContent,b.querySelector('small').textContent])`),officialTags,'every tag shows its description')
    await verifyLayout('routine-edit-tags-393',393);await verifyLayout('routine-edit-tags-320',320)
    await evaluate(`document.querySelector('h2').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`)
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="루틴 태그"]').getAttribute('aria-expanded')`),'false')
    const setting = index => `[aria-label="웨이트 ${index}"] button[aria-label^="설정 중량"]`
    for (const index of [1,2]) {
      const group = `[aria-label="웨이트 ${index}"] [role="group"][aria-label="설정 중량"]`
      assert.match(await evaluate(`document.querySelector('${group}').parentElement.textContent`),/2\.5kg 단위/)
      await tap(setting(index)+'[aria-label$=" 증가"]')
      assert.equal(await evaluate(`document.querySelector('${group} button[aria-label="설정 중량"]').textContent.trim()`),index===1?'27.5 kg':'32.5 kg')
      await tap(setting(index)+'[aria-label$=" 감소"]')
    }
    await tap(setting(1)+'[aria-label="설정 중량"]')
    await tap('dialog[open] button[aria-pressed="false"][data-distance="1"]:has(+ button[aria-pressed="true"])')
    await click('확인')
    assert.equal(await evaluate(`document.querySelector('${setting(1)}[aria-label="설정 중량"]').textContent.trim()`),'22.5 kg')
    await tap(setting(1)+'[aria-label$=" 증가"]')
    const oldFirst=await evaluate(`document.querySelector('[aria-label="웨이트 1"]').textContent`)
    await evaluate(`document.querySelector('[aria-label="웨이트 1"] button').click()`);await evaluate(pageSettled)
    await searchVisible()
    assert.equal(await evaluate(`document.querySelectorAll('[aria-label="표준 운동 목록"] li > button:first-child').length`),2,'catalog list opens on the shared input control')
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('[aria-label="표준 운동 목록"]')).overscrollBehaviorY`),'contain')
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('[aria-label="표준 운동 목록"] li > button:first-child')).backgroundColor`),'rgba(0, 0, 0, 0)','results are inline rows, not autocomplete cards')
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('[aria-label="표준 운동 목록"] li > button:first-child')).borderRadius`),'5px','the picker retains inline catalog rows with the new shared radius')
    assert.match(await evaluate(`document.querySelector('[aria-label="표준 운동 목록"] li > button:first-child').textContent`),/벤치프레스.*가슴 · 대흉근 중부$/)
    const catalogRows = await evaluate(`[...document.querySelectorAll('[aria-label="표준 운동 목록"] li > button:first-child')].map(button=>button.textContent)`)
    assert.match(catalogRows[1], /바벨 스쿼트.*하체 · 대퇴사두근$/)
    assert.doesNotMatch(catalogRows.join(' '), /삼두근|대둔근|부위 미분류/)
    assert.equal(await evaluate(`document.querySelector('[aria-label="표준 운동 목록"] img').width`),32)
    assert.equal(await evaluate(`[...document.querySelectorAll('[role="combobox"],[role="listbox"],[role="option"]')]
      .filter(node => node.checkVisibility() && !node.closest('[inert], [aria-hidden="true"]')).length`),0,'no autocomplete popup is exposed while the catalog picker is open')
    await evaluate(`document.querySelector('[aria-label="벤치프레스 상세 보기"]').click()`)
    await wait(()=>evaluate(`[...document.querySelectorAll('h2')].some(e=>e.textContent==='주요 자극 근육'&&e.getClientRects().length)`))
    const classifications = await evaluate(`(()=>{const title=[...document.querySelectorAll('h2')].find(e=>e.textContent==='벤치프레스'&&e.getClientRects().length);return title.closest('section').textContent})()`)
    assert.match(classifications, /PUSH.*전면.*가슴/)
    const targets = heading => evaluate(`(()=>{const title=[...document.querySelectorAll('h2')].find(e=>e.textContent===${JSON.stringify(heading)});const card=title.closest('section');return {role:card.querySelector('h2').nextElementSibling.textContent,rows:[...card.querySelectorAll('li')].map(e=>e.textContent)}})()`)
    assert.deepEqual(await targets('주요 자극 근육'), {role:'PRIMARY',rows:['대흉근 중부가슴핵심','대흉근 상부가슴']})
    assert.deepEqual(await targets('보조 자극 근육'), {role:'SECONDARY',rows:['삼두근팔']})
    await evaluate(`document.querySelector('[aria-label="운동 목록으로 돌아가기"]').click()`)
    await wait(()=>evaluate(`!document.querySelector('[data-catalog-detail]')`))
    if (!await evaluate(`!!document.querySelector('form input[type="search"]')?.getClientRects().length`))
      await evaluate(`document.querySelector('[aria-label="웨이트 1"] button').click()`)
    await searchVisible()
    await verifyScrollBoundary('[aria-label="표준 운동 목록"]')
    await verifyLayout('exercise-change-list-393',393);await verifyLayout('exercise-change-list-320',320)
    await click('취소');assert.equal(await evaluate(`document.querySelector('[aria-label="웨이트 1"]').textContent`),oldFirst)
    await evaluate(`document.querySelector('[aria-label="웨이트 1"] button').click()`);await evaluate(pageSettled)
    await searchVisible();await evaluate(`document.querySelector('[aria-label="표준 운동 목록"] li > button:first-child').click()`);await evaluate(pageSettled)
    assert.equal(await evaluate(`document.querySelector('[aria-label="웨이트 1"]').textContent`),oldFirst,'reselecting the same exercise preserves original approvals and inputs')
    await evaluate(`document.querySelector('[aria-label="웨이트 1"] button').click()`);await evaluate(pageSettled)
    await input('input[type="search"]','squat')
    await searchVisible();await evaluate(`document.querySelector('[aria-label="표준 운동 목록"] li > button:first-child').click()`);await evaluate(pageSettled)
    assert.match(await evaluate(`document.querySelector('[aria-label="웨이트 1"] h3').textContent`),/바벨 스쿼트/)
    assert.equal(await evaluate('window.addedCardScrolls.length'),0,'changing an exercise does not align a card')
    assert.equal(await evaluate(`document.querySelector('[aria-label="웨이트 1"] button[aria-label="설정 중량"] [data-numeric-value="initial"]').textContent`),'0','new exercise does not inherit an approved weight')
    assert.equal(await evaluate(`document.querySelector('[aria-label="웨이트 1"] button[aria-label="본세트"]').textContent.trim()`),'3 세트')
    const wheel = async (section,value) => { await evaluate(`document.querySelector('${section} button[aria-label="설정 중량"]').click()`);await click('직접 입력');await input('dialog[open] input',value);await click('확인') }
    await viewport(320)
    await tap(setting(1)+'[aria-label="설정 중량"]')
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('dialog [aria-label="설정 중량 선택값"]')).overscrollBehaviorY`),'contain')
    await verifyScrollBoundary('dialog [aria-label="설정 중량 선택값"]')
    assert.equal(await evaluate(`document.activeElement.matches('input')`),false,'opening a wheel does not activate the keyboard')
    await click('직접 입력')
    assert.equal(await evaluate(`document.activeElement===document.querySelector('dialog[open] input')`),true)
    const directInputBounds = await evaluate(`(()=>{
      const dialog=document.querySelector('dialog[open]'), viewport=visualViewport, pageTop=scrollY;
      Object.defineProperty(viewport,'height',{configurable:true,value:164});
      Object.defineProperty(viewport,'pageTop',{configurable:true,value:pageTop+190});
      viewport.dispatchEvent(new Event('resize'));
      const bounds=element=>{const rect=element.getBoundingClientRect();return {top:rect.top,bottom:rect.bottom}};
      const first=bounds(dialog);
      Object.defineProperty(viewport,'pageTop',{configurable:true,value:pageTop+235});
      viewport.dispatchEvent(new Event('scroll'));
      const panned=bounds(dialog);
      const input=bounds(dialog.querySelector('input'));
      dialog.scrollTop=dialog.scrollHeight;
      const buttons=[...dialog.querySelectorAll('button')].slice(-2).map(bounds);
      return { first, panned, input, buttons, pageUnchanged:scrollY===pageTop };
    })()`)
    const {first:firstDialogBounds,panned:pannedDialogBounds,input:focusedInput,buttons:directActions,pageUnchanged}=directInputBounds
    assert.ok(firstDialogBounds.top>=190&&firstDialogBounds.bottom<=354&&pannedDialogBounds.top>=235&&pannedDialogBounds.bottom<=399
      &&focusedInput.top>=pannedDialogBounds.top&&focusedInput.bottom<=pannedDialogBounds.bottom
      &&directActions.every(button=>button.top>=pannedDialogBounds.top&&button.bottom<=pannedDialogBounds.bottom)&&pageUnchanged,
    'the focused input and scrolled actions stay inside a panned visual viewport '+JSON.stringify(directInputBounds))
    await keyboardField('dialog[open] input')
    assert.equal(await evaluate(`document.activeElement.matches('input')`),false,'closing the keyboard does not refocus direct input')
    await click('취소')
    await wheel('[aria-label="웨이트 1"]','40.000001')
    await viewport(320)
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
    await click('+ 웨이트 종목 추가');await searchVisible();await input('input[type="search"]','bench')
    await evaluate(`(()=>{const viewport=window.visualViewport;Object.defineProperty(viewport,'height',{configurable:true,value:innerHeight-280});viewport.dispatchEvent(new Event('resize'))})()`)
    await tap('[aria-label="표준 운동 목록"] li > button:first-child')
    assert.equal(await evaluate(`document.querySelectorAll('form section[aria-label^="웨이트 "]').length`),3)
    assert.equal(await evaluate('window.addedCardScrolls.length'),0,'card scroll waits for the keyboard to close')
    await evaluate(`delete window.visualViewport.height;window.visualViewport.dispatchEvent(new Event('resize'))`)
    await assertAligned('웨이트 3','벤치프레스','instant')
    await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]})
    await input('[aria-label="웨이트 3"] button[data-dropdown-label="부하 방식 · 선택"]','DUMBBELL')
    await wheel('[aria-label="웨이트 3"]','2.500001');await tap(setting(3)+'[aria-label$=" 증가"]')
    assert.equal(await evaluate(`document.querySelector('${setting(3)}[aria-label="설정 중량"]').textContent.trim()`),'3.500001 kg')
    await evaluate(`[...document.querySelectorAll('[aria-label="웨이트 3"] button')].find(b=>b.textContent==='삭제').click()`);await evaluate(pageSettled)
    await input('[data-dropdown-label="루틴 태그"]','PUSH')
    await evaluate(`[...document.querySelector('[aria-label="웨이트 2"]').querySelectorAll('button')].find(b=>b.textContent.includes('위로')).click()`);await evaluate(pageSettled)
    assert.equal(await evaluate('window.addedCardScrolls.length'),1,'delete and reorder do not align cards')
    await click('+ 웨이트 종목 추가');await click('종목 선택 닫기')
    assert.equal(await evaluate('window.addedCardScrolls.length'),1,'cancelled weight selection does not align a card')
    await viewport(375)
    await click('+ 유산소 종목 추가');await click('달리기');await tap('[aria-label="표준 유산소 목록"] li > button')
    await assertAligned('유산소 1','러닝머신','smooth')
    await viewport(430)
    await click('+ 유산소 종목 추가')
    await click('유산소 종목 선택 닫기')
    assert.equal(await evaluate(`!!document.querySelector('[aria-label="유산소 종목 추가 선택"]')`),false,'cancelled cardio selection removes the incomplete picker')
    assert.equal(await evaluate('window.addedCardScrolls.length'),2,'cancelled cardio selection does not align a card')
    await click('+ 유산소 종목 추가');await click('달리기');await tap('[aria-label="표준 유산소 목록"] li > button')
    await assertAligned('유산소 2','러닝머신','smooth')
    await tap('[aria-label="유산소 2"] button.danger')
    await tap('[aria-label="유산소 1"] button[aria-label="목표 시간 수정"]')
    for (const [unit,value] of [['분','2'],['초','30']]) {
      await tap(`button[aria-label="목표 시간 (${unit})"]`)
      await click('직접 입력','dialog[open] button'); await input('dialog[open] input',value); await click('확인','dialog[open] button')
    }
    await click('시간 적용')
    for (const width of [320,375,393,430]) {
      await verifyLayout('routine-edit-'+width,width)
      const layout = await evaluate(`(()=>{const form=document.querySelector('form[aria-label="루틴 편집"]'),cards=['웨이트 1','유산소 1'].map(label=>form.querySelector('section[aria-label="'+label+'"]'))
        const actions=cards.flatMap(card=>[card.querySelector('button[aria-expanded]'),card.querySelector('button.danger')])
        const sizes=actions.map(b=>{const r=b.getBoundingClientRect(),s=getComputedStyle(b);return [r.width,r.height,s.borderRadius,s.alignItems,s.justifyContent]})
        const footer=[...form.querySelectorAll('footer button')].map(b=>[b.offsetWidth,b.offsetHeight,b.scrollWidth<=b.clientWidth,b.textContent.trim()])
        return {sizes,footer,colors:actions.map(b=>getComputedStyle(b).color)}
      })()`)
      assert.deepEqual(layout.sizes,Array.from({length:4},()=>[78,32,'999px','center','center']))
      assert.deepEqual(layout.colors.filter((_,index)=>index%2===1),['rgb(240, 183, 191)','rgb(240, 183, 191)'])
      assert.deepEqual(layout.footer,[[layout.footer[0][0],48,true,'취소'],[layout.footer[0][0],48,true,'변경 사항 저장']])
    }
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false})
    const desktop = await evaluate(`(()=>{const footer=document.querySelector('form footer'),r=footer.getBoundingClientRect(),b=footer.querySelector('button').getBoundingClientRect();return {position:getComputedStyle(footer).position,width:r.width,bottom:r.bottom,height:b.height}})()`)
    assert.deepEqual(desktop,{position:'fixed',width:520,bottom:900,height:48})
    await send('Emulation.setDeviceMetricsOverride',{width:393,height:852,deviceScaleFactor:1,mobile:true})
    const keyboard = await evaluate(`(()=>{const input=document.querySelector('form[aria-label="루틴 편집"] input[placeholder="나의 루틴"]'),footer=input.form.querySelector('footer'),viewport=window.visualViewport;
      input.focus();Object.defineProperty(viewport,'height',{configurable:true,value:innerHeight-280});viewport.dispatchEvent(new Event('resize'));
      const result={focused:document.activeElement===input,scale:viewport.scale,inset:innerHeight-viewport.height,hidden:getComputedStyle(footer).visibility==='hidden'};
      delete viewport.height;input.blur();viewport.dispatchEvent(new Event('resize'));return result
    })()`)
    assert.ok(keyboard.focused && keyboard.hidden,JSON.stringify(keyboard))
    await wait(() => evaluate(`getComputedStyle(document.querySelector('form footer')).visibility==='visible'`))
    const maxReps = async value => {
      await tap('[aria-label="웨이트 1"] button[aria-label="최대 반복"]')
      await click('직접 입력')
      await input('dialog[open] input', value)
      await click('확인')
    }
    await maxReps('2')
    await click('변경 사항 저장')
    assert.match(await evaluate(`document.querySelector('form [role="alert"]').textContent`),/최소 반복 수는 최대 반복 수를 넘을 수 없어요/)
    await maxReps('10')
    await tap(setting(1)+'[aria-label$=" 증가"]')
    await click('변경 사항 저장');assert.equal(await evaluate('window.ui.saved.length'),0)
    assert.match(await dialogText(),/새 중량을 승인/)
    await auditMessageDialog({ send, evaluate }, '루틴 저장과 새 중량 승인', 'info')
    await click('취소')
    await click('변경 사항 저장');await click('승인하고 저장');assert.equal(await evaluate('window.ui.saved.length'),1)
    assert.equal(await evaluate('window.ui.saved[0].cardioPlacements[0].plan.targetSeconds'),150)
    assert.equal(await evaluate('window.ui.saved[0].cardioPlacements[0].plan.activityId'),'ca000000-0000-4000-8000-000000000001')
    assert.equal(await evaluate('window.ui.saved[0].cardioPlacements[0].plan.standardExerciseId'),'ca000000-0000-4000-8000-000000000011')
    assert.equal(await evaluate('window.ui.saved[0].weightPlacements[0].id'),await evaluate('window.ui.secondId'))
    assert.equal(await evaluate('window.ui.saved[0].weightPlacements[1].mode'),'NEW')
    assert.equal(await evaluate('window.ui.saved[0].weightPlacements[1].standardExerciseId'),'40000000-1111-4222-8333-000000000002')
    assert.equal(await evaluate('window.ui.saved[0].weightPlacements[1].initialWeightKg'),'40.000001')
    assert.deepEqual(await evaluate('window.ui.saved[0].weightApprovals.map(a=>[a.placementId,a.nextApprovedWeightKg])'),[[await evaluate('window.ui.secondId'),'32.5']],'only the explicitly changed existing placement is approved')
    assert.equal(await evaluate('window.ui.saved[0].tag'),'PUSH');assert.equal(await evaluate('window.ui.closed'),1)
    await send('Emulation.setDeviceMetricsOverride',{width:393,height:852,deviceScaleFactor:1,mobile:true})
    assert.equal(await evaluate('document.documentElement.scrollWidth<=393'),true)
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:852,deviceScaleFactor:1,mobile:true});assert.equal(await evaluate('document.documentElement.scrollWidth<=320'),true)
    assert.equal(await evaluate('window.ui.scheduleCalls'),0,'routine save leaves all schedule assignments intact')
    await evaluate(fixToday('2026-11-10'))
    await evaluate('window.loadRoutineList()')
    await wait(()=>evaluate(`document.querySelectorAll('article[aria-label$="루틴 카드"]').length===3`))
    const cardNames=()=>evaluate(`Array.from(document.querySelectorAll('article[aria-label$="루틴 카드"]')).map(e=>e.getAttribute('aria-label'))`)

    const original=await evaluate('JSON.stringify(window.listUi.calendar())')
    const presetButton = number => `[aria-label="${number}번 프리셋 보기"]`
    await evaluate('window.listUi.presetSamples = true; window.listUi.refresh()')
    await wait(() => evaluate(`!!document.querySelector(${JSON.stringify(presetButton(4))})`))
    for (const [index, order] of [[1, ['달리기', '상체', '태그']], [2, ['태그', '상체', '달리기']],
      [3, ['상체', '달리기', '태그']], [4, ['달리기', '태그', '상체']]]) {
      await tap(presetButton(index))
      // The list changes once the previous schedule has faded out.
      await wait(async () => (await cardNames()).map(name => name.split(' ')[0]).join() === order.join())
    }
    assert.equal(await evaluate('JSON.stringify(window.listUi.calendar())'), original)
    assert.deepEqual(await evaluate('window.listUi.requests.filter(request => request.method !== "GET")'), [])
    await evaluate('window.listUi.presetSamples = false; window.listUi.refresh()')
    await wait(() => evaluate(`!document.querySelector(${JSON.stringify(presetButton(4))})`))
    assert.equal(await evaluate(`document.querySelectorAll('[aria-label="가로 주간 일정"] button').length`),7)
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('[aria-label="가로 주간 일정"]')).gridTemplateColumns.split(' ').length`),7)

    const horizontalDay = '[aria-label="가로 주간 일정"] > button'
    const todayTile = horizontalDay + '[aria-current="date"]'
    const otherTile = horizontalDay + ':not([aria-current])'
    const dateDisplay = selector => evaluate(`(() => {
      const day = document.querySelector(${JSON.stringify(selector)})
      const cap = getComputedStyle(day, '::after')
      const slot = getComputedStyle(day.firstElementChild, '::before')
      return { date: day.firstElementChild.textContent, dot: slot.content !== 'none', dotColor: slot.backgroundColor,
        border: cap.borderTopColor, borderWidth: cap.borderTopWidth, weekday: getComputedStyle(day.children[1]).color, info: getComputedStyle(day.children[2]).color }
    })()`)
    const assertPlanTextColors = async (label, defaultColor) => {
      const colors = await evaluate(`[...document.querySelectorAll('[aria-label="${label}"] [data-week-info]')].map(info =>
        [info.parentElement.getAttribute('aria-current'), getComputedStyle(info.previousElementSibling).color, getComputedStyle(info).color])`)
      assert.equal(colors.length, 7)
      for (const [current, weekday, info] of colors) {
        assert.equal(weekday, current === 'date' ? 'rgb(108, 147, 198)' : defaultColor)
        assert.equal(info, 'rgb(240, 241, 244)')
      }
    }
    await assertPlanTextColors('가로 주간 일정', 'rgb(169, 173, 183)')
    const todayBase = await dateDisplay(todayTile)
    const otherBase = await dateDisplay(otherTile)
    const tileDate = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).dataset.weekDay.slice(8)`)
    assert.equal(todayBase.date, '')
    assert.equal(otherBase.date, await tileDate(otherTile))
    assert.equal(todayBase.dot, true)
    assert.equal(otherBase.dot, false)
    assert.equal(todayBase.border, 'rgb(53, 57, 65)')
    assert.equal(todayBase.borderWidth, '1px')
    assert.equal(otherBase.border, 'rgba(0, 0, 0, 0)')
    await tap(todayTile)
    assert.deepEqual(await dateDisplay(todayTile), { ...todayBase, border: todayBase.dotColor, borderWidth: '2px', weekday: todayBase.dotColor })
    const detailStyle = selector => evaluate(`(() => {
      const detail = document.querySelector(${JSON.stringify(selector)})
      const style = getComputedStyle(detail)
      return [style.backgroundColor, style.borderRadius, style.paddingBlockStart, style.paddingInlineStart, style.fontSize, style.lineHeight]
    })()`)
    assert.equal(await evaluate('!!document.querySelector(\'[aria-label="요일 필터 해제"]\')'), false)
    await tap(otherTile)
    assert.deepEqual(await dateDisplay(otherTile), {
      ...otherBase, date: '', dot: true, dotColor: todayBase.dotColor, border: todayBase.dotColor, borderWidth: '2px', weekday: todayBase.dotColor,
    })
    assert.deepEqual(await dateDisplay(todayTile), { ...todayBase, date: await tileDate(todayTile), dot: false, dotColor: otherBase.dotColor, weekday: otherBase.weekday })
    await tap(otherTile)
    assert.deepEqual(await dateDisplay(todayTile), todayBase)
    assert.deepEqual(await dateDisplay(otherTile), otherBase)
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="저장된 루틴 필터"]').dataset.value`), 'all')
    await tap(todayTile)
    await tap(todayTile)
    assert.deepEqual(await dateDisplay(todayTile), todayBase)

    const positions=await evaluate(`Array.from(document.querySelectorAll('[aria-label="가로 주간 일정"] > button')).map(b=>b.getBoundingClientRect().top)`)
    assert(positions.every(top=>top===positions[0]),'horizontal mode consists of seven tiles in one row')
    assert.doesNotMatch(await evaluate(`document.querySelector('[aria-label="가로 주간 일정"]').textContent`),/WEIGHT|CARDIO.*외|벤치프레스|러닝머신|외 \d|\d+\/\d+/)
    assert.equal(await evaluate(`document.querySelectorAll('[aria-label="가로 주간 일정"] img,[aria-label="가로 주간 일정"] [aria-label$="종목"]').length`),0,'overview tiles contain no exercise icons/counts')
    assert.equal(await evaluate(`document.querySelectorAll('button[data-dropdown-label="저장된 루틴 필터"]').length`),1)
    assert.deepEqual((await dropdownOptions(evaluate, '[data-dropdown-label="저장된 루틴 필터"]')).map(o=>o.name),['전체','최신순','오래된순','이 일정 배정','이 일정 미배정'])
    assert.equal(await evaluate(`document.querySelectorAll('[aria-label="루틴 정렬"],[aria-label="루틴 배정 필터"]').length`),0)
    assert.match(await evaluate(`document.querySelector('article[aria-label^="상체 PUSH"]').textContent`),/ROUTINE.*PUSH.*월·금/)
    assert.equal(await evaluate(`document.querySelector('article[aria-label^="상체 PUSH"] button[aria-label$="상세"]').textContent.includes('월·금')`),false)
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('article[aria-label^="상체 PUSH"]')).borderColor`),await evaluate(`getComputedStyle(document.querySelector('article[aria-label^="태그 없는"]')).borderColor`))
    assert.notEqual(await evaluate(`getComputedStyle(document.querySelector('article[aria-label^="상체 PUSH"]')).backgroundImage`),await evaluate(`getComputedStyle(document.querySelector('article[aria-label^="태그 없는"]')).backgroundImage`))
    assert.notEqual(await evaluate(`getComputedStyle(document.querySelector('article[aria-label^="상체 PUSH"] > div > span')).color`),await evaluate(`getComputedStyle(document.querySelector('article[aria-label^="태그 없는"] > div > span')).color`))
    assert.deepEqual((await cardNames()).map(name => name.split(' ')[0]), ['달리기', '상체', '태그'])
    assert.match(await evaluate(`document.querySelector('article[aria-label^="상체 PUSH"]').textContent`),/벤치프레스 외 2/)
    assert.doesNotMatch(await evaluate(`document.querySelector('article[aria-label^="상체 PUSH"]').textContent`),/데드리프트/,'cards must not expand the entire exercise list')
    await verifyLayout('list-horizontal-393',393);await verifyLayout('list-horizontal-320',320)
    await tap('[aria-label="세로 일정 보기"]')
    assert.equal(await evaluate(`document.querySelectorAll('[aria-label="세로 주간 일정"] button').length`),7)
    await assertPlanTextColors('세로 주간 일정', 'rgb(240, 241, 244)')
    assert.equal(await evaluate(`document.querySelector('[aria-label="세로 주간 일정"] button:nth-of-type(2)').getBoundingClientRect().top>document.querySelector('[aria-label="세로 주간 일정"] button').getBoundingClientRect().top`),true)
    assert.match(await evaluate(`document.querySelector('[aria-label="세로 주간 일정"] button').getAttribute('aria-label')`),/PUSH.*웨이트 3종목.*유산소 2종목/)
    assert.doesNotMatch(await evaluate(`document.querySelector('[aria-label="세로 주간 일정"]').textContent`),/WEIGHT|벤치프레스|러닝머신|외 \d|\d+\/\d+/)
    assert.equal(await evaluate(`document.querySelector('[aria-label="세로 주간 일정"] [aria-label="웨이트 3종목"]').textContent`),'3')
    assert.equal(await evaluate(`document.querySelector('[aria-label="세로 주간 일정"] [aria-label="유산소 2종목"]').textContent`),'2')
    assert.equal(await evaluate(`document.querySelector('[aria-label="세로 주간 일정"] img').src`),await evaluate(`window.loadAchievementIcon().then(m=>new URL(m.AchievementIcon({kind:'weight'}).props.src, location.href).href)`))
    await verifyLayout('list-vertical-393',393);await verifyLayout('list-vertical-320',320)
    assert.equal(await evaluate(`Array.from(document.querySelectorAll('[aria-label="세로 주간 일정"] > button')).every(row=>{const b=row.getBoundingClientRect(),parts=Array.from(row.children).map(e=>e.getBoundingClientRect());return b.height<=46&&parts.every(r=>r.left>=b.left&&r.right<=b.right&&r.height<=b.height)})`),true,'each vertical row keeps its icons/counts inside one compact line')
    assert.equal(await evaluate(`document.querySelector('[aria-label="세로 주간 일정"] button:nth-of-type(3)').querySelectorAll('img').length`),1)
    await tap('[aria-label="세로 주간 일정"] button')
    assert.equal((await cardNames()).length,1)
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="저장된 루틴 필터"]').disabled`),true)
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="저장된 루틴 필터"]').textContent.trim()`),'월요일')
    await verifyLayout('weekday-filter-393',393)
    await tap('[aria-label="세로 주간 일정"] button:nth-of-type(3)');assert.match((await cardNames())[0],/달리기/)
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="저장된 루틴 필터"]').textContent.trim()`),'수요일')
    await tap('[aria-label="세로 주간 일정"] button:nth-of-type(2)');assert.equal((await cardNames()).length,0)
    assert.match(await evaluate('document.body.textContent'),/화요일에 배정된 루틴이 없어요/)
    await tap('[aria-label="세로 주간 일정"] button:nth-of-type(2)');assert.equal((await cardNames()).length,3)
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="저장된 루틴 필터"]').disabled`),false)
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="저장된 루틴 필터"]').dataset.value`),'all')
    await input('[data-dropdown-label="저장된 루틴 필터"]','assigned');assert.equal((await cardNames()).length,2);assert.match((await cardNames())[0],/달리기/)
    await input('[data-dropdown-label="저장된 루틴 필터"]','oldest');assert.match((await cardNames())[0],/상체 PUSH/);assert.equal((await cardNames()).length,3)
    await input('[data-dropdown-label="저장된 루틴 필터"]','newest');assert.match((await cardNames())[0],/달리기/)
    await input('[data-dropdown-label="저장된 루틴 필터"]','all');assert.equal((await cardNames()).length,3);assert.match((await cardNames())[0],/달리기/)
    assert.equal(await evaluate('JSON.stringify(window.listUi.calendar())'),original,'view, sorting and filters never write assignments')
    await tap('[aria-label="가로 일정 보기"]')
    await input('[data-dropdown-label="저장된 루틴 필터"]','unassigned')
    await tap('[aria-label="가로 주간 일정"] button');assert.match((await cardNames())[0],/상체 PUSH/)
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="저장된 루틴 필터"]').disabled`),true)
    await tap('[aria-label="가로 주간 일정"] button');assert.equal((await cardNames()).length,3)
    await verifyLayout('routine-cards-filter-393',393)
    const createForm = 'form[aria-label="루틴 생성"]'
    const nameInput = 'input[placeholder="나의 루틴"]'
    const createCancel = createForm+' footer button:first-child'
    const empty = kind => evaluate(`[...document.querySelectorAll('${createForm} .app-card')].find(e=>e.textContent.includes('등록된 ${kind} 운동이 없어요'))?.textContent??null`)
    await click('+ 새 루틴');await wait(()=>evaluate(`!!document.querySelector('${createForm}')`))
    assert.equal(await evaluate(`document.querySelector('${createForm} h1').textContent`),'루틴 생성')
    assert.equal(await evaluate(`document.querySelector('${nameInput}').value`),'')
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="루틴 태그"]').getAttribute('data-value')`),'')
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('${createForm} h3')].map(h=>h.textContent)`),['WEIGHT 총 0종목','CARDIO 총 0종목'])
    assert.equal(await evaluate(`[...document.querySelectorAll('${createForm} .app-card')].every(e=>getComputedStyle(e).borderTopStyle==='dashed'&&e.offsetHeight===78&&e.querySelectorAll('button,input').length===0)`),true)
    assert.doesNotMatch(await evaluate(`document.querySelector('${createForm}').textContent`),/제거한 종목 복원|새 승인 중량/)
    for (const width of [320,375,393,430]) {
      await viewport(width)
      assert.equal(await evaluate(`document.documentElement.scrollWidth<=${width}`),true)
      const buttons = await evaluate(`[...document.querySelectorAll('${createForm} footer button')].map(b=>[b.textContent,b.offsetWidth,b.offsetHeight,b.scrollWidth<=b.clientWidth])`)
      assert.deepEqual(buttons,[['취소',buttons[0][1],48,true],['루틴 생성',buttons[0][1],48,true]])
    }
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false})
    assert.equal(await evaluate(`document.documentElement.scrollWidth<=1280&&document.querySelector('${createForm} footer').offsetWidth===520`),true)
    await viewport(393)
    await keyboardField(nameInput,{fits:true})
    assert.equal(await evaluate(`(()=>{const input=document.querySelector('${nameInput}'),footer=input.form.querySelector('footer'),viewport=window.visualViewport
      input.focus();Object.defineProperty(viewport,'height',{configurable:true,value:innerHeight-280});viewport.dispatchEvent(new Event('resize'))
      const hidden=getComputedStyle(footer).visibility==='hidden'
      delete viewport.height;input.blur();viewport.dispatchEvent(new Event('resize'))
      return hidden
    })()`),true,'creation footer follows the shared keyboard behavior')
    await wait(() => evaluate(`getComputedStyle(document.querySelector('${createForm} footer')).visibility==='visible'`))
    await click('루틴 생성')
    assert.match(await evaluate(`document.querySelector('${createForm} [role="alert"]').textContent`),/루틴 이름과 한 개 이상의 운동/)
    assert.equal(await evaluate('window.listUi.routineWrites.length'),0)
    await tap(createCancel)
    assert.equal(await dialogText(),undefined,'clean create can close without a discard prompt')
    await click('+ 새 루틴')
    await identityMatches()
    await input('[data-dropdown-label="루틴 태그"]','PUSH')
    await input('[data-dropdown-label="루틴 태그"]','');assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="루틴 태그"]').getAttribute('data-value')`),'')
    await input('[data-dropdown-label="루틴 태그"]','PULL')
    await evaluate(`document.querySelector('[data-dropdown-label="루틴 태그"]').click()`)
    assert.equal(await evaluate(`document.querySelectorAll('[role="listbox"][aria-label="루틴 태그"] [role="option"]').length`),11)
    assert.match(await evaluate(`document.querySelector('[role="listbox"][aria-label="루틴 태그"]').textContent`),/가슴·어깨·삼두中心|가슴·어깨·삼두 중심/)
    await verifyLayout('routine-create-tags-393',393);await verifyLayout('routine-create-tags-320',320)
    await evaluate(`document.querySelector('h2').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`)
    await evaluate(`window.nativePickerMedia=matchMedia;window.matchMedia=query=>query==='(pointer: coarse)'?{matches:true}:nativePickerMedia(query)`)
    await click('+ 웨이트 종목 추가')
    assert.equal(await evaluate(`document.activeElement.matches('input[type="search"]')`),false,'touch opens the picker without taking keyboard focus')
    assert.equal(await evaluate(`document.querySelectorAll('[aria-label="표준 운동 목록"] li').length`),1,'touch shows the existing exercise list before the search field receives focus')
    await evaluate(`window.matchMedia=nativePickerMedia;delete window.nativePickerMedia;document.querySelector('input[type="search"]').focus({preventScroll:true})`)
    await searchVisible();assert.equal(await evaluate(`document.querySelectorAll('[aria-label="표준 운동 목록"] li > button:first-child').length`),1)
    await searchVisible()
    await verifyLayout('exercise-add-list-393',393);await verifyLayout('exercise-add-list-320',320)
    await keyboardField('input[type="search"]',{grows:true})
    await tap('[aria-label="표준 운동 목록"] li > button:first-child')
    await assertAligned('웨이트 1','벤치프레스','smooth')
    assert.equal(await empty('웨이트'),null)
    const weightCard = '[aria-label="웨이트 1"]'
    assert.equal(await evaluate(`[...document.querySelectorAll('${weightCard} button:not([data-dropdown-label])')]
      .filter(button => button.checkVisibility() && !button.closest('[inert], [aria-hidden="true"]')).length`),10,
      'one change, three targets, three weight controls and three bottom actions are exposed')
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('${weightCard} [data-dropdown-label]')].map(el=>el.dataset.dropdownLabel)`),['제조사 · 선택','부하 방식 · 선택'])
    for (const label of ['제조사 · 선택','부하 방식 · 선택']) {
      const control = `${weightCard} [data-dropdown-label="${label}"]`
      assert.equal((await dropdownOptions(evaluate, control, { keepOpen: true })).filter(option => option.selected).length,1)
      assert.equal(await evaluate(`!!document.getElementById(document.querySelector(${JSON.stringify(control)}).getAttribute('aria-controls')).querySelector('input')`),false)
      await tap(control)
    }
    const actions = await evaluate(`[...document.querySelectorAll('${weightCard} button[aria-expanded]:not([data-dropdown-label]),${weightCard} button.danger')].map(b=>[b.offsetWidth,b.offsetHeight])`)
    assert.deepEqual(actions,[[78,32],[78,32]])
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('${weightCard} h3')).fontSize`),'17px')
    assert.equal(await evaluate(`[...document.querySelectorAll('${weightCard} > div:last-child button')].slice(0,2).every(b=>b.disabled)`),true)
    const createDraft=await evaluate(`document.querySelector('[aria-label="웨이트 1"]').textContent`)
    await tap('[aria-label="웨이트 1"] button');await searchVisible();await click('취소')
    assert.equal(await evaluate(`document.querySelector('[aria-label="웨이트 1"]').textContent`),createDraft,'creation change/cancel preserves its draft')
    await verifyLayout('weight-card-actions-393',393);await verifyLayout('weight-card-actions-320',320)
    await input(weightCard+' button[data-dropdown-label="부하 방식 · 선택"]','PLATE')
    await tap(setting(1)+'[aria-label$=" 증가"]')
    assert.equal(await evaluate(`document.querySelector('${setting(1)}[aria-label="설정 중량"]').textContent.trim()`),'2.5 kg')
    await click('+ 웨이트 종목 추가');await searchVisible();await tap('[aria-label="표준 운동 목록"] li > button:first-child')
    await assertAligned('웨이트 2','벤치프레스','smooth')
    await verifyRoutineMemo('create')
    await viewport(393)
    const moveUp = '[aria-label="웨이트 2"] > div:last-child button:first-child'
    await tap(moveUp)
    assert.match(await evaluate(`document.querySelector('[aria-label="웨이트 2"]').textContent`),/2\.5 kg/)
    await tap('[aria-label="웨이트 2"] button.danger');await tap('[aria-label="웨이트 1"] button.danger')
    assert.match(await empty('웨이트'),/없어요/)
    await click('+ 유산소 종목 추가')
    assert.match(await empty('유산소'),/없어요/)
    assert.equal(await evaluate(`!!document.querySelector('[aria-label="유산소 1"],[aria-label="유산소 종목 추가 선택"] input[inputmode="decimal"]')`),false)
    await click('유산소 종목 선택 닫기')
    assert.equal(await evaluate(`!!document.querySelector('[aria-label="유산소 종목 추가 선택"]')`),false)
    const cardioCard = '[aria-label="유산소 1"]'
    for (const width of [375,393,430]) {
      await viewport(width)
      await click('+ 유산소 종목 추가')
      if (width === 430) await keyboardField('[aria-label="유산소 종목 추가 선택"] input')
      await click('달리기');await tap('[aria-label="표준 유산소 목록"] li > button')
      await assertAligned('유산소 1','러닝머신','smooth')
      assert.equal(await empty('유산소'),null)
      assert.match(await evaluate(`document.querySelector('${cardioCard} h3').nextElementSibling.textContent`),/달리기 · 러닝머신/)
      assert.equal(await evaluate(`document.querySelectorAll('${cardioCard} button[aria-label^="목표"]').length`),2)
      assert.match(await evaluate(`document.querySelector('${cardioCard}').textContent`),/목표 시간 · 필수00:00:00/)
      assert.doesNotMatch(await evaluate(`document.querySelector('${cardioCard}').textContent`),/분으로 직접 입력/)
      await click('추가 목표 설정')
      assert.equal(await evaluate(`document.querySelectorAll('${cardioCard} button[aria-label^="목표"]').length`),5)
      assert.ok(await evaluate(`!!document.querySelector('${cardioCard} button[aria-label="목표 심박수 도움말"]')`))
      assert.deepEqual(await evaluate(`(async () => {
        const button = document.querySelector('${cardioCard} button[aria-label="목표 심박수 도움말"]')
        button.click()
        await new Promise(requestAnimationFrame)
        const note = document.getElementById(button.getAttribute('aria-controls'))
        const rect = note.getBoundingClientRect()
        const position = [rect.top >= button.getBoundingClientRect().bottom - 1,
          rect.width > 0, rect.left >= 0, rect.right <= innerWidth]
        button.click()
        return position
      })()`), [true, true, true, true])
      assert.equal(await evaluate(`document.querySelector('${cardioCard} button[aria-label="목표 경사도 (%)"]').getClientRects().length`),1)
      await click('추가 목표 설정')
      await tap(cardioCard+' button.danger')
      assert.match(await empty('유산소'),/없어요/)
    }
    await input(nameInput,'작성 중인 새 루틴')
    await tap(createCancel)
    assert.match(await dialogText(),/루틴 변경을 버릴까요/)
    await click('취소')
    assert.equal(await evaluate(`document.querySelector('${nameInput}').value`),'작성 중인 새 루틴')
    await tap(createCancel)
    await click('버리기','dialog[open] button')
    assert.equal(await evaluate('window.listUi.routineWrites.length'),0)
    await tap('article[aria-label^="상체 PUSH"] button[aria-haspopup=menu]');await tap('header')
    assert.equal(await evaluate(`document.querySelectorAll('article [data-dropdown=action][data-open=true]').length`),0,'outside touch closes the menu')
    await tap('article[aria-label^="상체 PUSH"] button[aria-haspopup=menu]');await evaluate(`document.dispatchEvent(new Event('scroll'))`)
    assert.equal(await evaluate(`document.querySelectorAll('article [data-dropdown=action][data-open=true]').length`),1,'scroll repositions the open menu')
    await tap('article[aria-label^="달리기"] button[aria-haspopup=menu]')
    assert.equal(await evaluate(`document.querySelectorAll('article [data-dropdown=action][data-open=true]').length`),1)
    assert.equal(await evaluate(`document.querySelector('article[aria-label^="달리기"] button[aria-haspopup=menu]').ariaExpanded==='true'`),true)
    const listRadius = await evaluate(`getComputedStyle(document.querySelector('article[aria-label^="상체 PUSH"]')).borderRadius`)
    await evaluate(`window.routineFrames=[];window.watchRoutines=true;requestAnimationFrame(function sample(){
      if(!window.watchRoutines)return;
      const detail=!!document.querySelector('section[aria-label="루틴 상세"]')?.getClientRects().length;
      const edit=!!document.querySelector('form[aria-label="루틴 편집"]')?.getClientRects().length;
      window.routineFrames.push({focused:detail||edit,list:!!document.querySelector('article[aria-label^="상체 PUSH"]')?.getClientRects().length,
        tabs:!!document.querySelector('nav[aria-label="기본 탐색"]'),padding:getComputedStyle(document.querySelector('main')).paddingBottom});
      requestAnimationFrame(sample);
    })`)
    await tap('article[aria-label^="상체 PUSH"] button[aria-label$="상세"]')
    assert.equal(await evaluate(`document.querySelectorAll('article [data-dropdown=action][data-open=true]').length`),0,'another card selection closes the menu')
    assert.equal(await evaluate('window.listUi.selected.length'),0,'opening a routine does not block on selecting it for a write')
    const detail = 'section[aria-label="루틴 상세"]'
    const closeDetail = async () => {
      await wait(() => evaluate(`!!document.querySelector('${detail}')?.getClientRects().length`), 'routine detail restored')
      const index = await evaluate('history.state.overloadNavigation.index')
      await tap(detail + ' button[aria-label="루틴 목록으로"]')
      await wait(() => evaluate(`!document.querySelector('${detail}') && !!document.querySelector('article[aria-label^="상체 PUSH"]')?.getClientRects().length`), 'routine list restored')
      assert.equal(await evaluate('history.state.overloadNavigation.index'), index - 1)
    }
    await wait(()=>evaluate(`!!document.querySelector('${detail}')`))
    assert.equal(await evaluate(`document.querySelector('${detail}').querySelectorAll('form, input, select, textarea').length`),0)
    assert.doesNotMatch(await evaluate(`document.querySelector('${detail}').textContent`),/루틴 저장|제거한 배치|새 중량 승인|종목 추가|↑ 위로|↓ 아래로/)
    assert.equal(await evaluate(`document.querySelector('article').getClientRects().length`),0,'detail uses a separate screen')
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('${detail} > section[aria-label]')].map(e=>e.getAttribute('aria-label'))`),['WEIGHT','CARDIO','주간 일정 배정'])
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('${detail} header button')].map(b=>b.ariaLabel||b.textContent)`),['루틴 목록으로','편집'])
    const { nodes: detailAccessibility } = await send('Accessibility.getFullAXTree')
    assert.ok(detailAccessibility.some(node => !node.ignored && node.role?.value === 'button' && node.name?.value === '루틴 목록으로'))
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('${detail} dl')].map(e=>e.children.length)`),[3,4,4,4,1,1])
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('${detail} [aria-label="CARDIO"] dt')].map(e=>e.textContent)`),['목표 시간','목표 시간'])
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('${detail} .app-card')].map(e=>getComputedStyle(e).borderRadius)`),Array(7).fill(listRadius))
    const labels = await evaluate(`['웨이트 1','유산소 1'].map(label=>{const h=document.querySelector('${detail} [aria-label="'+label+'"] h3'),row=h.parentElement,m=row.nextElementSibling.firstElementChild,s=getComputedStyle(m)
      return {font:getComputedStyle(h).fontSize,classification:m.textContent,style:[s.fontSize,s.color],gap:m.parentElement.getBoundingClientRect().top-row.getBoundingClientRect().bottom}
    })`)
    assert.equal(labels[0].font,'17px')
    assert.equal(labels[1].font,labels[0].font)
    assert.equal(labels[1].classification,'달리기 · 러닝머신')
    assert.deepEqual(labels[1].style,labels[0].style)
    assert.equal(labels[1].gap,labels[0].gap)
    for (const width of [320, 375, 393, 430]) {
      await verifyLayout('routine-detail-'+width,width)
      assert.equal(await evaluate(`(()=>{const time=document.querySelector('${detail} time'),date=time.parentElement,title=date.previousElementSibling,card=date.closest('.app-card')
        return title.getBoundingClientRect().right <= date.getBoundingClientRect().left && date.getBoundingClientRect().right < card.getBoundingClientRect().right &&
          date.scrollWidth === date.clientWidth && Math.abs(date.getBoundingClientRect().top-title.getBoundingClientRect().top) < 8
      })()`),true,'date stays to the right of the name at '+width)
    }
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false})
    assert.equal(await evaluate(`document.querySelector('${detail}').getBoundingClientRect().width<=520 && document.documentElement.scrollWidth<=1280`),true,'desktop app frame')
    await send('Emulation.setDeviceMetricsOverride',{width:393,height:852,deviceScaleFactor:1,mobile:true})
    assert.equal(await evaluate(`(()=>{const row=[...document.querySelectorAll('${detail} > div:last-child > div:last-child > button')];return row.map(b=>b.textContent.trim()).join()==='루틴 삭제,루틴 복제' && row.every(b=>b.offsetHeight>=44 && getComputedStyle(b).position==='static') && !document.querySelector('nav')})()`),true)
    const deletedBeforeCancel=await evaluate('window.listUi.deleted.length')
    await click('루틴 삭제')
    assert.equal(await evaluate('window.listUi.deleted.length'),deletedBeforeCancel)
    assert.match(await dialogText(),/삭제[\s\S]*기존 운동 기록은 유지/)
    assert.equal(await evaluate('document.activeElement.textContent.trim()'),'취소')
    await click('취소')
    assert.equal(await evaluate(`!!document.querySelector('${detail}')`),true,'cancel keeps the detail')
    const beforeReadonly=await evaluate('window.listUi.routineWrites.length')
    await evaluate(`document.querySelector('${detail}').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}))`)
    assert.equal(await evaluate('window.listUi.routineWrites.length'),beforeReadonly,'detail cannot save even on explicit submit')
    await evaluate('window.listUi.setActive(true)');await evaluate(pageSettled)
    assert.equal(await evaluate(`[...document.querySelectorAll('${detail} button')].some(b=>b.textContent.trim()==='운동 시작')`),false)
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('${detail} button')].filter(b=>['편집','루틴 삭제'].includes(b.textContent.trim())).map(b=>b.disabled)`),[true,true])
    await evaluate('window.listUi.setActive(false);window.listUi.setAttempt(true)');await evaluate(pageSettled)
    assert.equal(await evaluate(`[...document.querySelectorAll('${detail} button')].some(b=>b.textContent.trim()==='운동 시작')`),false)
    await evaluate('window.listUi.setAttempt(false)');await evaluate(pageSettled)
    assert.equal(await evaluate(`[...document.querySelectorAll('${detail} button')].some(b=>b.textContent.trim()==='운동 시작')`),false)
    await click('편집');await wait(()=>evaluate(`!!document.querySelector('form[aria-label="루틴 편집"]')`))
    assert.match(await evaluate(`document.querySelector('input[placeholder="나의 루틴"]').value`),/상체 PUSH/)
    assert.equal(await evaluate(`document.querySelector('input[placeholder="나의 루틴"]').matches(':disabled')`),false)
    const editForm = 'form[aria-label="루틴 편집"]'
    const editBack = editForm+' button[aria-label="루틴 상세로"]'
    const cancelEdit = editForm+' footer button:first-child'
    await tap(cancelEdit)
    assert.equal(await evaluate(`!!document.querySelector('${editForm}')`),false)
    assert.equal(await dialogText(),undefined,'unchanged cancel returns without confirmation')
    await closeDetail()
    await evaluate('new Promise(requestAnimationFrame)')
    const routineFrames = await evaluate('window.watchRoutines=false;window.routineFrames')
    assert.ok(routineFrames.some(frame=>frame.focused)&&routineFrames.some(frame=>frame.list))
    assert.ok(routineFrames.every(frame=>(!frame.focused||!frame.tabs)&&(!frame.list||frame.tabs)))
    await tap('article[aria-label^="상체 PUSH"] button[aria-label$="상세"]')
    await click('편집')
    await input('input[placeholder="나의 루틴"]','미저장 편집값')
    await tap(cancelEdit)
    assert.match(await dialogText(),/루틴 변경을 버릴까요/)
    await click('취소')
    assert.equal(await evaluate(`document.querySelector('input[placeholder="나의 루틴"]').value`),'미저장 편집값')
    await tap(editBack)
    assert.match(await dialogText(),/루틴 변경을 버릴까요/)
    await evaluate('history.back()')
    await wait(async()=>!await dialogText())
    assert.equal(await evaluate(`document.querySelector('input[placeholder="나의 루틴"]').value`),'미저장 편집값')
    await tap(cancelEdit)
    await click('버리기','dialog[open] button')
    assert.equal(await evaluate(`!!document.querySelector('${editForm}')`),false)
    assert.equal(await evaluate('window.listUi.routineWrites.length'),beforeReadonly,'cancel never submits draft changes')
    assert.doesNotMatch(await evaluate('document.body.innerText'),/미저장 편집값/)
    await closeDetail()
    await tap('article[aria-label^="달리기"] button[aria-label$="상세"]')
    assert.match(await evaluate(`document.querySelector('${detail}').textContent`),/WEIGHT.*총 0종목.*등록된 웨이트 종목 없음.*CARDIO.*총 1종목/)
    await click('편집')
    await viewport(393)
    await click('+ 웨이트 종목 추가');await searchVisible();await tap('[aria-label="표준 운동 목록"] li > button:first-child')
    await assertAligned('웨이트 1','벤치프레스','smooth')
    await tap(cancelEdit)
    await click('버리기','dialog[open] button')
    await closeDetail()
    await tap('article[aria-label^="태그 없는"] button[aria-label$="상세"]')
    assert.match(await evaluate(`document.querySelector('${detail}').textContent`),/CARDIO.*총 0종목.*등록된 유산소 계획 없음.*총 0개 일정.*배정된 주간 일정 없음/)
    await closeDetail()
    await evaluate('window.listUi.staleSelection()');await new Promise(r=>setTimeout(r,80))
    assert.doesNotMatch(await evaluate(`document.querySelector('article[aria-label^="상체 PUSH"]').textContent`),/STALE EXERCISE/,'an older selected detail must not replace the current card preview')
    const routineSummary = 'article[aria-label^="상체 PUSH"] button[aria-haspopup=menu]'
    await tap(routineSummary)
    await evaluate(`document.querySelector('${routineSummary}').focus()`)
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape'})
    assert.equal(await evaluate(`document.querySelector('article[aria-label^="상체 PUSH"] button[aria-haspopup=menu]').ariaExpanded==='true'`),false)
    assert.equal(await evaluate(`document.activeElement.matches('article button[aria-haspopup=menu]')`),true)
    const summaryStyle = () => evaluate(`(() => {
      const summary = document.querySelector('${routineSummary}'), style = getComputedStyle(summary)
      return [summary === document.activeElement, style.outlineStyle, style.webkitTapHighlightColor]
    })()`)
    assert.deepEqual(await summaryStyle(), [true, 'solid', 'rgba(0, 0, 0, 0)'])
    const menuPoint = await evaluate(`(() => {
      const summary = document.querySelector('${routineSummary}')
      summary.scrollIntoView({ block: 'center', behavior: 'instant' })
      const { x, y, width, height } = summary.getBoundingClientRect()
      return { x: x + width / 2, y: y + height / 2 }
    })()`)
    await send('Emulation.setTouchEmulationEnabled', { enabled: true })
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [menuPoint] })
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    assert.equal(await evaluate(`document.querySelector('${routineSummary}').ariaExpanded === 'true'`), true)
    assert.deepEqual(await summaryStyle(), [true, 'none', 'rgba(0, 0, 0, 0)'], 'touching the focused menu hides its ring without blurring it')
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' })
    assert.deepEqual(await summaryStyle(), [true, 'solid', 'rgba(0, 0, 0, 0)'], 'returning to the keyboard restores the menu focus ring')
    const routineMenuCard = 'article[aria-label^="상체 PUSH"]'
    for (const width of [393,1280]) {
      const mobile = width < 500
      await send('Emulation.setDeviceMetricsOverride',{width,height:852,deviceScaleFactor:1,mobile})
      await send('Emulation.setTouchEmulationEnabled',{enabled:mobile})
      await evaluate(`document.querySelector('${routineMenuCard}').scrollIntoView({block:'center',behavior:'instant'})`)
      await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
      await tap(routineMenuCard+' button[aria-haspopup=menu]')
      const point = await evaluate(`(()=>{
        const card=document.querySelector('${routineMenuCard}')
        const action=card.querySelector('[role=menu] button:last-child').getBoundingClientRect()
        const detailBoxes=[...document.querySelectorAll('button[data-routine-detail]')].map(b=>b.getBoundingClientRect())
        const overlap=detailBoxes.find(link=>Math.min(action.right,link.right)-Math.max(action.left,link.left)>2 &&
          Math.min(action.bottom,link.bottom)-Math.max(action.top,link.top)>2)
        const link=overlap ?? action
        return {x:Math.round((Math.max(action.left,link.left)+Math.min(action.right,link.right))/2),
          y:Math.round((Math.max(action.top,link.top)+Math.min(action.bottom,link.bottom))/2),overlapsDetail:!!overlap}
      })()`)
      const tapAt = async ({x,y}) => {
        if (mobile) {
          await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
          await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
        } else {
          await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',x,y,clickCount:1})
          await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',x,y,clickCount:1})
        }
      }
      const count = await evaluate('window.listUi.deleted.length')
      await tapAt(point)
      await wait(()=>evaluate(`document.querySelector('${routineMenuCard} button[aria-haspopup=menu]').ariaExpanded==='false'`))
      await click('취소')
      if (!point.overlapsDetail) {
        assert.equal(await evaluate('window.listUi.deleted.length'),count)
        continue
      }
      assert.equal(await evaluate(`document.elementFromPoint(${point.x},${point.y})?.closest('button')?.matches('[aria-label$="상세"]')`),true)
      await new Promise(resolve=>setTimeout(resolve,55))
      await tapAt(point)
      assert.equal(await evaluate(`!!document.querySelector('${detail}')`),false,'a distinct second press must not open the routine')
      await new Promise(resolve=>setTimeout(resolve,300))
      assert.equal(await evaluate(`!!document.querySelector('${detail}')`),false,'a discarded click is not replayed')
      await tapAt(point)
      await wait(()=>evaluate(`!!document.querySelector('${detail}')`))
      assert.equal(await evaluate('window.listUi.deleted.length'),count)
      await closeDetail()
    }
    // Keep the action trigger and expanded tabs visible together at the top of the routine list.
    await send('Emulation.setDeviceMetricsOverride',{width:393,height:1100,deviceScaleFactor:1,mobile:true})
    await send('Emulation.setTouchEmulationEnabled',{enabled:false})
    const selectedBeforeMenuAction=await evaluate('window.listUi.selected.length')
    await evaluate('window.scrollTo(0,0)')
    await wait(()=>evaluate('!!document.querySelector("nav button[data-tab=home]:not([inert])")'))
    await new Promise(resolve=>setTimeout(resolve,360))
    const homeTab=await evaluate('document.querySelector("nav button[data-tab=home]").getBoundingClientRect().toJSON()')
    assert.equal(await evaluate(`(() => { const trigger=document.querySelector('article[aria-label^="상체 PUSH"] button[aria-haspopup=menu]'); const {x,y,width,height}=trigger.getBoundingClientRect(); return trigger.contains(document.elementFromPoint(x+width/2,y+height/2)) })()`),true,'edit menu starts within the visible list')
    await tap(routineSummary)
    const routineEditAction = routineMenuCard + ' [role=menu] button:first-child'
    await evaluate(`document.addEventListener('pointerdown', event => {
      if (event.target.matches(${JSON.stringify(routineEditAction)})) {
        document.querySelector('nav button[data-tab=home]').focus({preventScroll:true});
      }
    }, {once:true})`)
    await tap(routineEditAction)
    await wait(()=>evaluate(`document.querySelector('form input[placeholder="나의 루틴"]')!==null`))
    await identityMatches()
    await evaluate(`document.querySelector('[data-dropdown-label="루틴 태그"]').click()`)
    assert.equal(await evaluate(`document.querySelectorAll('[role="listbox"][aria-label="루틴 태그"] [role="option"]').length`),11,'creation and editing reuse exactly the same descriptive dropdown')
    await evaluate(`document.querySelector('[data-dropdown-label="루틴 태그"]').click()`)
    assert.equal(await evaluate('window.listUi.selected.length'),selectedBeforeMenuAction,'edit uses the scoped routine and opens only the editor')
    const cancelRect=await evaluate(`document.querySelector('${cancelEdit}').getBoundingClientRect().toJSON()`)
    const left=Math.max(homeTab.left,cancelRect.left), right=Math.min(homeTab.right,cancelRect.right)
    const top=Math.max(homeTab.top,cancelRect.top), bottom=Math.min(homeTab.bottom,cancelRect.bottom)
    assert.ok(left<right&&top<bottom)
    const overlap={x:Math.round((left+right)/2),y:Math.round((top+bottom)/2)}
    const touchAt=async point=>{
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
      await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    }
    await send('Emulation.setTouchEmulationEnabled',{enabled:true})
    await touchAt(overlap)
    await wait(()=>evaluate(`!document.querySelector('${editForm}')&&!!document.querySelector('nav')`),'routine tabs restored')
    assert.equal(await evaluate(`document.elementFromPoint(${overlap.x},${overlap.y}).closest('button')?.dataset.tab`),'home')
    await touchAt(overlap)
    assert.equal(await evaluate('document.querySelector("nav button[aria-current=page]")?.dataset.tab'),'routines','the rapid second tap must not leave the routine list')
    await new Promise(resolve=>setTimeout(resolve,300))
    await touchAt(overlap)
    await wait(()=>evaluate('document.querySelector("nav button[aria-current=page]")?.dataset.tab==="home"')).catch(async error => {
      throw new Error('Deliberate tab tap after guard: ' + JSON.stringify({ error: browserErrors.at(-1), body: await evaluate('document.body.innerText.slice(0, 300)') }), { cause: error })
    })
    await send('Emulation.setTouchEmulationEnabled',{enabled:false})
    await viewport(393)
    await evaluate('window.listUi.showRoutines()')
    await wait(()=>evaluate('document.querySelector("nav button[aria-current=page]")?.dataset.tab==="routines"'))
    await tap('article[aria-label^="상체 PUSH"] button[aria-haspopup=menu]');await tap('article[aria-label^="상체 PUSH"] [role=menu] button:last-child')
    await click('삭제','dialog[open] button')
    assert.equal(await evaluate('window.listUi.deleted.at(-1)'),await evaluate('window.listUi.ids[0]'))
    assert.equal(await evaluate('window.listUi.selected.length'),selectedBeforeMenuAction+1,'delete verifies once without a bubbling card-detail selection')
    assert.equal(await evaluate('document.querySelectorAll("[data-tone=success]").length'),1)
    const routineLayout = () => evaluate(`(() => { const r = document.querySelector('.workout-online').getBoundingClientRect(); return [r.y,r.height,scrollY] })()`)
    const withToast = await routineLayout()
    await tap('button[aria-label="알림 닫기"]')
    assert.deepEqual(await routineLayout(),withToast,'a toast has no effect on page height or scroll')
    await click('주간 일정 편집')
    await wait(()=>evaluate(`!!document.querySelector('form[aria-label="주간 일정 편집"]')`))
    assert.equal(await evaluate(`document.querySelectorAll('form button[data-dropdown-label$="요일 루틴"]').length`),7)
    assert.equal(await evaluate(`document.querySelector('article').getClientRects().length`),0,'weekly editing is a separate view')
    await tap('[data-dropdown-label="월요일 루틴"]')
    assert.deepEqual(await evaluate(`(() => {
      const button=document.querySelector('[data-dropdown-label="월요일 루틴"]'), panel=document.getElementById(button.getAttribute('aria-controls'));
      return [panel.querySelector('input')===null,panel.querySelectorAll('[aria-selected=true]').length,panel.contains(document.activeElement)];
    })()`),[true,1,false],'weekday opening shows just one selected value and leaves focus outside the list')
    await tap('[data-dropdown-label="월요일 루틴"]')
    const third=await evaluate('window.listUi.ids[2]'), first=await evaluate('window.listUi.ids[0]')
    const measureCandidates=()=>evaluate(`Array.from(document.querySelectorAll('button[data-dropdown-label$="요일 루틴"]')).map(e=>({x:e.getBoundingClientRect().x,y:e.getBoundingClientRect().top+scrollY,width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height,text:e.textContent.trim()}))`)
    await input('[data-dropdown-label="월요일 루틴"]',third);await input('[data-dropdown-label="화요일 루틴"]',third);await input('[data-dropdown-label="수요일 루틴"]','')
    for(const width of [393,320]){
      await send('Emulation.setDeviceMetricsOverride',{width,height:852,deviceScaleFactor:1,mobile:true})
      await click('전체 보기')
      const baseline=await measureCandidates()
      const stable=async name=>assert.deepEqual(await measureCandidates(),baseline,name+' preserves all seven row bounds and selected option labels')
      const controls=await evaluate(`Array.from(document.querySelectorAll('[aria-label="루틴 후보 필터"] > div > button,[aria-label="루틴 후보 필터"] > button')).map(e=>({top:e.getBoundingClientRect().top,width:e.getBoundingClientRect().width,scroll:e.scrollWidth,client:e.clientWidth}))`)
      assert.equal(controls.length,3);assert(controls.every(c=>Math.abs(c.top-controls[0].top)<1&&c.scroll<=c.client),'three controls stay on one row without clipped text')
      assert(baseline.every(row=>row.width===baseline[0].width),'all seven weekday controls have identical available width')
      await verifyLayout('candidate-default-'+width,width)
      await tap('[data-dropdown-label="배정 유무"]');await stable('assignment-open')
      await verifyLayout('candidate-assignment-'+width,width)
      await click('배정 미완료');await stable('unassigned')
      assert.equal((await dropdownOptions(evaluate, '[data-dropdown-label="목요일 루틴"]')).some(o=>o.id===third),true)
      await tap('[data-dropdown-label="태그"]');await stable('tag-open')
      assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('[role="listbox"][aria-label="태그"] button')).map(b=>b.textContent)`),['PUSH','CARDIO'])
      await verifyLayout('candidate-tags-'+width,width)
      await click('PUSH');await stable('push')
      assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="태그"]').getAttribute('aria-label')`),'태그: PUSH')
      assert.doesNotMatch(await evaluate(`document.querySelector('[data-dropdown-label="태그"]').textContent`),/태그[: ·]/)
      assert.equal(await evaluate(`document.querySelector('[role="listbox"][aria-label="태그"]')`),null)
      await verifyLayout('candidate-selected-'+width,width)
      assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="월요일 루틴"]').dataset.value`),third)
      assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="금요일 루틴"]').dataset.value`),first)
      assert.equal((await dropdownOptions(evaluate, '[data-dropdown-label="목요일 루틴"]')).filter(o=>o.id).length,1)
      await tap('[data-dropdown-label="배정 유무"]');await click('배정 완료');await stable('assigned')
      assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="태그"]').getAttribute('aria-label')`),'태그')
      await click('전체 보기');await stable('reset')
      assert.equal(await evaluate(`document.querySelectorAll('[aria-label="루틴 후보 필터"] button[aria-pressed="true"]').length`),1)
    }
    await verifyLayout('schedule-editor-393',393);await verifyLayout('schedule-editor-320',320)
    assert.equal(await evaluate('window.listUi.requests.filter(r=>r.method==="PUT").length'),0)
    await evaluate('window.listUi.setActive(true)');await evaluate(pageSettled)
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="월요일 루틴"]').matches(':disabled')`),true)
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="월요일 루틴"]').dataset.value`),third)
    await evaluate('window.listUi.setActive(false)');await evaluate(pageSettled)
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="월요일 루틴"]').matches(':disabled')`),false)
    await evaluate('window.listUi.activeError=true');await click('일정 저장');await click('저장','dialog[open] button')
    assert.match(await evaluate(`document.querySelector('[role="alert"]').textContent`),/진행 중인 운동/)
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="월요일 루틴"]').dataset.value`),third)
    await evaluate('window.listUi.activeError=false;window.listUi.versionConflict=true');await click('일정 저장');await click('저장','dialog[open] button')
    await wait(()=>evaluate(`document.querySelector('[data-tone=warning]')?.textContent.includes('일정이 변경됐어요')`))
    await click('최신 일정 확인')
    await wait(()=>evaluate(`!document.querySelector('[data-tone=warning]')`))
    await wait(()=>evaluate(`!![...document.querySelectorAll('form[aria-label="주간 일정 편집"] button')].find(b=>b.textContent==='일정 저장'&&!b.disabled)`))
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="월요일 루틴"]').dataset.value`),third)
    await evaluate('window.listUi.versionConflict=false;window.listUi.loseAck=true');await click('일정 저장');await click('저장','dialog[open] button')
    await wait(()=>evaluate(`document.querySelector('[data-tone=warning]')?.textContent.includes('일정 저장 결과를 확인하지 못했어요')`))
    const written=await evaluate('window.listUi.requests.filter(r=>r.method==="PUT").length')
    await wait(()=>evaluate(`[...document.querySelectorAll('button')].some(b=>b.textContent==='최신 일정 확인')`))
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="월요일 루틴"]').dataset.value`),third)
    await click('최신 일정 확인');await wait(()=>evaluate('!!document.querySelector("dialog[open]")'));await click('버리기','dialog[open] button');await tap('form[aria-label="주간 일정 편집"] button[aria-label="루틴으로"]')
    assert.equal(await evaluate('window.listUi.requests.filter(r=>r.method==="PUT").length'),written,'lost ACK recovery must not send another PUT')
    assert.deepEqual(await evaluate('window.listUi.calendar().assignments'),[{dayOfWeek:1,routineId:third},{dayOfWeek:2,routineId:third},{dayOfWeek:5,routineId:first}])
    await evaluate('window.listUi.showHome()');await wait(()=>evaluate(`!!document.querySelector('[aria-label="홈"] [aria-label="이번 주 일정"] button')`))
    assert.match(await evaluate(`document.querySelectorAll('[aria-label="홈"] [aria-label="이번 주 일정"] button')[1].getAttribute('aria-label')`),/태그 없는/)
    const homeWeek = '[aria-label="홈"] [aria-label="이번 주 일정"]'
    const homeDate = homeWeek + ' button:nth-child(2)'
    const homeTileLayout = () => evaluate(`(() => {
      const tiles = [...document.querySelectorAll(${JSON.stringify(homeWeek + ' button[aria-pressed]')})]
      return tiles.map(tile => {
        const {left, top, width, height} = tile.getBoundingClientRect()
        return [left, top - tiles[0].getBoundingClientRect().top, width, height, ...[...tile.children].map(child => {
          const box = child.getBoundingClientRect()
          return [box.left - left, box.top - top, box.width, box.height]
        })]
      })
    })()`)
    const assertHomeBorders = async () => {
      assert.ok(await evaluate(`(() => {
        const tiles = [...document.querySelectorAll(${JSON.stringify(homeWeek + ' button[aria-pressed]')})];
        return tiles.length === 7 && tiles.every(tile => {
          const {borderTopWidth, borderTopColor} = getComputedStyle(tile, '::after');
          if (tile.ariaPressed === 'true') return borderTopWidth === '2px' && borderTopColor === 'rgb(108, 147, 198)';
          if (tile.ariaCurrent === 'date') return borderTopWidth === '1px' && borderTopColor === 'rgb(53, 57, 65)';
          return borderTopColor === 'rgba(0, 0, 0, 0)';
        });
      })()`))
    }
    const assertHomeTruncation = async () => {
      assert.ok(await evaluate(`(() => {
        const tile = document.querySelector(${JSON.stringify(homeDate)}), name = tile.children[2];
        const t = tile.getBoundingClientRect(), n = name.getBoundingClientRect();
        return name.scrollWidth > name.clientWidth && getComputedStyle(name).textOverflow === 'ellipsis' &&
          n.left - t.left >= 5 && t.right - n.right >= 5;
      })()`))
    }
    const homeDayDetail = () => evaluate(`document.querySelector('${homeWeek} > p').textContent`)
    await tap(homeDate)
    const selectedHomeDetail = await homeDayDetail()
    assert.deepEqual(await detailStyle(homeWeek + ' > p'), ['rgb(37, 40, 46)', '5px', '10px', '10px', '11px', '16.5px'])
    assert.match(selectedHomeDetail, /^\d{2}\.\d{2} 화요일 - 태그 없는/)
    assert.doesNotMatch(selectedHomeDetail, /기록 ›|검사 대기/)
    await tap(homeDate)
    assert.equal(await homeDayDetail(), selectedHomeDetail, 'the Home date keeps its detail when tapped again')
    assert.doesNotMatch(await evaluate(`document.querySelector('[aria-label="홈"] [aria-label="이번 주 일정"]').textContent`),/\?/)
    assert.doesNotMatch(await evaluate(`Array.from(document.querySelectorAll('[aria-label="홈"] [aria-label="이번 주 일정"] button > strong')).map(e=>e.textContent).join('')`),/[?·△×]/)
    for (const width of [320, 393, 430]) {
      await verifyLayout('home-week-' + width, width)
      await tap(homeWeek + ' button[aria-current="date"]')
      const layout = await homeTileLayout()
      assert.ok(layout.every(([, top, , height]) => top === 0 && height === 78))
      await assertHomeBorders()
      await tap(homeWeek + ' button[aria-pressed="false"]:not([aria-current])')
      await assertHomeBorders()
      assert.deepEqual(await homeTileLayout(), layout)
      await assertHomeTruncation()
    }
    const markSelector = homeWeek + ' button > strong'
    const firstMark=()=>evaluate(`(() => {
      const el = document.querySelector(${JSON.stringify(markSelector)})
      return el?.querySelector('svg')?.dataset.glyph ?? el?.textContent
    })()`)
    for(const [state,mark,color]of [['pending','월'],['completed','check','rgb(116, 166, 138)'],['partial','partial','rgb(214, 188, 101)'],
      ['below','close','rgb(177, 123, 131)'],['missed','close','rgb(177, 123, 131)'],['rest','rest'],['unknown','월']]){
      await evaluate(`window.listUi.setHomeReview(${JSON.stringify(state)})`);await wait(async()=>await firstMark()===mark)
      if (color) assert.equal(await evaluate(`getComputedStyle(document.querySelector(${JSON.stringify(markSelector)})).color`), color)
      await verifyLayout('home-week-'+state+'-393',393);await verifyLayout('home-week-'+state+'-320',320)
    }
    const homeStart = '[aria-label="홈"] button[data-click-action="start"]'
    const todayChooser = '[data-dropdown-label="오늘만 다른 루틴 선택"]'
    const assertRestStart = async () => {
      await wait(() => evaluate(`document.querySelector('[aria-label="오늘의 루틴"] h2')?.textContent==='오늘은 쉬어가는 날'`))
      assert.equal(await evaluate(`document.querySelector('${homeStart}')`),null)
      assert.equal(await evaluate(`(() => {
        const today=document.querySelector('[aria-label="오늘의 루틴"]'), chooser=today.nextElementSibling
        return (chooser.matches('${todayChooser}') || !!chooser.querySelector('${todayChooser}')) &&
          Math.abs(chooser.getBoundingClientRect().top-today.getBoundingClientRect().bottom-parseFloat(getComputedStyle(today.parentElement).rowGap))<1
      })()`),true,'rest keeps a single layout gap before the routine chooser')
    }
    const assignments = await evaluate('window.listUi.calendar().assignments')
    await evaluate('window.listUi.setHomeSchedule([])')
    await assertRestStart()
    await openDropdown(evaluate, todayChooser)
    await tap('[aria-label="루틴 일정 필터"] button:first-child')
    await wait(() => evaluate(`!!document.querySelector('[aria-label="선택할 루틴"] button:not(:disabled, [data-rest-option])')`))
    await tap('[aria-label="선택할 루틴"] button:not(:disabled, [data-rest-option])')
    await wait(() => evaluate(`!!document.querySelector('${homeStart}:enabled')`))
    await openDropdown(evaluate, todayChooser)
    await click('오늘의 원래 일정으로')
    await assertRestStart()
    await evaluate(`window.listUi.setHomeSchedule([{dayOfWeek:window.listUi.todayWeekday(),routineId:${JSON.stringify(first)}}])`)
    await wait(() => evaluate(`!!document.querySelector('${homeStart}:enabled')`))
    await openDropdown(evaluate, todayChooser)
    await tap('[aria-label="루틴 일정 필터"] button:last-child')
    await tap('[aria-label="선택할 루틴"] button')
    await assertRestStart()
    await openDropdown(evaluate, todayChooser)
    await click('오늘의 원래 일정으로')
    await wait(() => evaluate(`!!document.querySelector('${homeStart}:enabled')`))
    await evaluate("window.listUi.deloadPeriod={status:'ACTIVE',currentMethod:'REST',plans:[]};window.listUi.refresh()")
    const deloadHome = '[aria-label="디로딩 홈"]'
    const deloadStart = `${deloadHome} button[data-click-action="start"]`
    await wait(() => evaluate(`document.querySelector('${deloadHome} [aria-label="오늘의 루틴"]')?.textContent.includes('오늘 배정된 루틴이 없어요.')`))
    assert.equal(await evaluate(`document.querySelector('${deloadStart}')`),null,'the period preserves rest even when the regular schedule has a routine')
    await evaluate("window.listUi.deloadPeriod={status:'ACTIVE',currentMethod:'KEEP'};window.listUi.refresh()")
    await wait(() => evaluate(`document.querySelector('${deloadHome} [aria-label="오늘의 루틴"]')?.textContent.includes('임시 상체')`))
    assert.equal(await evaluate(`document.querySelector('${deloadStart}')?.disabled`),true,'an unverified period cannot start its temporary routine')
    await evaluate(`window.listUi.deloadPeriod=null;window.listUi.setHomeSchedule(${JSON.stringify(assignments)})`)
    await evaluate('window.listUi.showRoutines()');await wait(()=>evaluate(`document.querySelector('[aria-label="가로 주간 일정"] button:nth-child(2) > [data-week-info]').title.includes('태그 없는')`))
    await evaluate('window.listUi.setActive(true)');await evaluate(pageSettled)
    assert.equal(await evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='주간 일정 편집').disabled`),true)
    await evaluate('window.listUi.setActive(false);window.listUi.setAttempt(true)');await evaluate(pageSettled)
    assert.equal(await evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='주간 일정 편집').disabled`),true)
    assert.equal(await evaluate(`Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='+ 새 루틴').disabled`),true)
    await tap('article button[aria-haspopup=menu]')
    assert.equal(await evaluate(`document.querySelector('article [role=menu] button').disabled`),true)
    assert.equal(await evaluate(`document.querySelector('article button[aria-label$="상세"]').disabled`),false,'pending writes must not block reading routine details')
    await evaluate('window.listUi.setAttempt(false)');await evaluate(pageSettled)
    const workspace = '.workout-online[aria-label="루틴"]'
    assert.equal(await evaluate(`document.querySelector('${workspace} > .section-heading')`),null,'the accessible routine region has no normal refresh row')
    await click('주간 일정 편집')
    await input('[data-dropdown-label="월요일 루틴"]',first)
    const retrySchedule = 'form[aria-label="주간 일정 편집"] button[data-refresh]'
    const canSaveSchedule = () => evaluate(`document.querySelector('form[aria-label="주간 일정 편집"] button.primary')?.disabled === false`)
    const canRetrySchedule = () => evaluate(`document.querySelector('${retrySchedule}')?.disabled === false`)
    const scheduleGeometry = () => evaluate(`(() => {
      const form=document.querySelector('form[aria-label="주간 일정 편집"]');
      return [form.firstElementChild.getBoundingClientRect().y, form.querySelector('fieldset').getBoundingClientRect().y, scrollY];
    })()`)
    const geometryBeforeError = await scheduleGeometry()
    assert.equal(await canSaveSchedule(),true)
    await evaluate('window.listUi.scheduleReadError=true;window.listUi.refresh()')
    await wait(canRetrySchedule)
    assert.equal(await canSaveSchedule(),false)
    assert.deepEqual(await scheduleGeometry(),geometryBeforeError,'the schedule header, fields, and scroll stay fixed during read failure')
    assert.equal(await evaluate(`document.querySelectorAll('${workspace} [data-tone="error"]').length`),1)
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="월요일 루틴"]').dataset.value`),first)
    await evaluate('window.listUi.scheduleReadError=false')
    await tap(retrySchedule)
    await wait(async()=>!await canRetrySchedule() && await canSaveSchedule())
    assert.deepEqual(await scheduleGeometry(),geometryBeforeError,'recovery keeps the same form geometry')
    assert.equal(await evaluate(`document.querySelector('[data-dropdown-label="월요일 루틴"]').dataset.value`),first)
    for(const day of ['월','화','수','목','금','토','일'])await input(`[data-dropdown-label="${day}요일 루틴"]`,'')
    const beforeRest=await evaluate('window.listUi.requests.filter(r=>r.method==="PUT").length')
    await click('일정 저장');await click('저장','dialog[open] button');await wait(()=>evaluate(`!document.querySelector('form[aria-label="주간 일정 편집"]')`))
    assert.equal(await evaluate('window.listUi.requests.filter(r=>r.method==="PUT").length'),beforeRest+1,'all seven rest choices save in one PUT')
    assert.deepEqual(await evaluate('window.listUi.calendar().assignments'),[])
    const registered=await evaluate('window.listUi.calendar().version')
    await click('주간 일정 편집')
    assert.equal(await evaluate(`document.querySelector('form[aria-label="주간 일정 편집"] button[type=submit], form[aria-label="주간 일정 편집"] > button.primary').disabled`),true)
    await tap('form[aria-label="주간 일정 편집"] button[aria-label="루틴으로"]')
    assert.equal(await evaluate('window.listUi.calendar().version'),registered)
    assert.equal(await evaluate('window.listUi.requests.filter(r=>r.method==="PUT").length'),beforeRest+1,'registered no-op needs no extra PUT')
    await evaluate('window.listUi.holdRead=true;window.listUi.refresh()');await wait(()=>evaluate('typeof window.listUi.releaseRead==="function"'))
    await evaluate('window.listUi.useUnregistered()');await wait(()=>evaluate(`document.querySelector('[aria-label="가로 주간 일정"]').textContent.includes('휴식')`))
    await evaluate('window.listUi.releaseRead()');await new Promise(r=>setTimeout(r,100))
    assert.deepEqual(await evaluate(`[...document.querySelectorAll('[aria-label="가로 주간 일정"] [data-week-info]')].map(node => node.textContent)`), Array(7).fill('휴식'), 'late reads cannot restore an older schedule')
    await click('주간 일정 편집');await click('일정 저장');await click('저장','dialog[open] button');await wait(()=>evaluate(`!document.querySelector('form[aria-label="주간 일정 편집"]')`))
    assert.equal(await evaluate('window.listUi.calendar().version'),'1')
    await wait(()=>evaluate(`document.querySelector('[aria-label="가로 주간 일정"]').textContent.includes('휴식')`))


  }))

test('P-02B preserves the editor position and commits the replacement card after weight and memo resolution', { timeout: 60000 }, () =>
  withRoutineBrowser(async ({ send, evaluate, wait, browserErrors }) => {
    await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true })
    await send('Emulation.setTouchEmulationEnabled', { enabled: true })
    const modal = 'dialog[open]'
    const row = '[aria-label="웨이트 1"]'
    const change = row + ' [aria-haspopup="dialog"]'
    const weight = row + ' button[aria-label="설정 중량"]'
    const search = modal + ' input[type="search"]'
    const cancel = modal + ' button[aria-label="닫기"]'
    const candidate = modal + ' li > button:first-child'
    const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
    const clickText = (selector, label) => evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(node => node.textContent.trim() === ${JSON.stringify(label)}).click()`)
    const closed = () => wait(() => evaluate(`!document.querySelector('dialog[open]') && !history.state?.overloadNavigation?.values.__dialog`))
    const open = async () => {
      const point = await evaluate(`(() => {
        const box = document.querySelector('${change}').getBoundingClientRect();
        return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
      })()`)
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await wait(() => evaluate(`document.querySelector('${modal} h2')?.textContent === '웨이트 종목 변경'`))
    }
    const select = label => evaluate(`[...document.querySelectorAll('${candidate}')].find(button => button.querySelector('strong').textContent === ${JSON.stringify(label)}).click()`)
    const start = (index, label) => select(label).then(() => wait(() => evaluate(`!!window.equipmentReads[${index}] && !!window.replacementMemoReads[${index}]`)))
    const settle = (index, result) => evaluate(`window.equipmentReads[${index}].resolve(${JSON.stringify(result)}); window.replacementMemoReads[${index}].resolve()`)
    const assertScroll = async () => assert.equal(await evaluate('scrollY'), position)
    await wait(() => evaluate(`!!document.querySelector('${change}')`))
    const position = await evaluate(`(() => {
      const row = document.querySelector('${row}'), another = document.querySelector('[aria-label="웨이트 2"] textarea');
      window.originalCard = row;
      window.originalOtherMemo = another;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(another,'다른 카드 메모');
      another.dispatchEvent(new Event('input',{bubbles:true}));
      window.scrollTo(0,scrollY+row.getBoundingClientRect().top-170);
      return scrollY;
    })()`)
    assert.ok(position > 0)
    await open()
    await assertScroll()
    assert.equal(await evaluate(`!!document.querySelector('[aria-label="웨이트 종목 변경 선택"]')`), false)
    assert.equal(await evaluate(`getComputedStyle(document.documentElement).overflowY`), 'hidden')
    await evaluate(`document.querySelector('${search}').focus({preventScroll:true});
      Object.defineProperty(visualViewport,'height',{configurable:true,value:390});
      visualViewport.dispatchEvent(new Event('resize'))`)
    await wait(() => evaluate(`document.querySelector('${modal}').hasAttribute('data-edit-keyboard')`))
    const searchBounds = await evaluate(`document.querySelector('${search}').getBoundingClientRect().bottom`)
    assert.ok(searchBounds <= 390)
    await send('Input.insertText', { text: 'squat' })
    await wait(() => evaluate(`document.querySelectorAll('${candidate}').length === 1`))
    await assertScroll()
    await evaluate(`document.querySelector('${search}').blur(); delete visualViewport.height;
      visualViewport.dispatchEvent(new Event('resize'))`)
    await start(0, '바벨 스쿼트')
    assert.deepEqual(await evaluate(`(() => { const button = document.querySelector('${candidate}'); return [button.disabled, button.hasAttribute('data-button-pending'), getComputedStyle(button).opacity] })()`), [true, true, '1'])
    await select('바벨 스쿼트')
    assert.equal(await evaluate('window.equipmentReads.length'), 1)
    await clickText(modal + ' [aria-label="운동 부위 필터"] button', '하체')
    assert.equal(await evaluate(`document.querySelector('${modal} [aria-pressed="true"]').textContent.trim()`), '하체')
    assert.equal(await evaluate(`document.querySelector('${candidate}').querySelector('strong').textContent`), '바벨 스쿼트')
    await click(cancel)
    await closed()
    await assertScroll()
    assert.equal(await evaluate(`document.activeElement === document.querySelector('${change}')`), true)

    await open()
    await evaluate('history.back()')
    await closed()
    await assertScroll()
    await open()
    await evaluate(`(() => {
      const samples = [], row = document.querySelector('${row}');
      const sample = () => {
        const state = [row.querySelector('h3').textContent, row.querySelector('[data-dropdown-label="제조사 · 선택"]').dataset.value,
          row.querySelector('[data-dropdown-label="부하 방식 · 선택"]').dataset.value, row.querySelector('${weight}').textContent.trim(),
          row.querySelector('textarea').value, row === document.querySelector('${row}')];
        if (JSON.stringify(state) !== JSON.stringify(samples.at(-1))) samples.push(state);
      };
      const observer = new MutationObserver(sample);
      observer.observe(row,{subtree:true,childList:true,attributes:true,characterData:true});
      let frame;
      const tick = () => { sample(); frame = requestAnimationFrame(tick) };
      tick();
      window.replacementTrace = () => { observer.disconnect(); cancelAnimationFrame(frame); sample(); return samples };
    })()`)
    await start(1, '바벨 스쿼트')
    const lookup = await evaluate('window.equipmentReads[1].items[0]')
    assert.deepEqual(lookup, { key: lookup.key, standardExerciseId: '40000000-1111-4222-8333-000000000002',
      manufacturerId: null, loadType: null, sourcePlacementId: null })
    await settle(0, '99')
    await evaluate(`window.equipmentReads[1].resolve('32.123456')`)
    await evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    assert.equal(await evaluate(`document.querySelector('${weight}').textContent.trim()`), '55 kg')
    assert.equal(await evaluate(`!!document.querySelector('${modal} [aria-label="표준 운동 목록"]')`), true)
    await evaluate('window.replacementMemoReads[1].resolve()')
    await closed()
    assert.deepEqual(await evaluate('window.replacementTrace()'), [
      ['벤치프레스', 'd3200000-0000-4000-8000-000000000100', 'PLATE', '55 kg', '', true],
      ['바벨 스쿼트', '', '', '32.123456 kg', '스쿼트 랙 높이 4', true],
    ])
    await assertScroll()
    assert.equal(await evaluate(`window.originalOtherMemo === document.querySelector('[aria-label="웨이트 2"] textarea') && originalOtherMemo.value === '다른 카드 메모'`), true)
    assert.equal(await evaluate(`document.activeElement === document.querySelector('${change}')`), true)

    await open()
    await start(2, '벤치프레스')
    await settle(2, null)
    await closed()
    assert.equal(await evaluate(`document.querySelector('${weight}').textContent.trim()`), '0 kg')
    await open()
    await start(3, '바벨 스쿼트')
    await settle(3, 'failed')
    await closed()
    assert.equal(await evaluate(`document.querySelector('${weight}').textContent.trim()`), '입력')
    await click('form button[type=submit]')
    await wait(() => evaluate('document.body.innerText.includes("이전 중량을 확인하지 못했어요. 설정 중량을 입력해 주세요.")'))
    assert.equal(await evaluate('window.ui.saved.length'), 0)
    await click(weight)
    await clickText(modal + ' button', '직접 입력')
    await wait(() => evaluate(`!!document.querySelector('${modal} input')`))
    await send('Input.insertText', { text: '12.75' })
    await clickText(modal + ' button', '확인')
    await closed()
    await click('form button[type=submit]')
    const update = await wait(() => evaluate('window.ui.saved[0]'))
    assert.notEqual(update.weightPlacements[0].id, lookup.key)
    assert.deepEqual({ ...update.weightPlacements[0], id: undefined }, {
      id: undefined, mode: 'NEW', standardExerciseId: lookup.standardExerciseId, manufacturerId: null, loadType: null,
      setCount: 3, minReps: 6, maxReps: 10, initialWeightKg: '12.75',
    })
    assert.deepEqual(update.weightApprovals, [])
    assert.equal(update.weightPlacements[1].mode, 'EXISTING')
    assert.deepEqual(browserErrors, [])
  }, '?equipment=replacement'))

test('F-52 publishes the selected equipment and resolved weight together', { timeout: 60000 }, () =>
  withRoutineBrowser(async ({ send, evaluate, wait, origin, browserErrors }) => {
    await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true })
    await send('Emulation.setTouchEmulationEnabled', { enabled: true })
    const card = '[aria-label="웨이트 1"]'
    const manufacturer = `${card} [data-dropdown-label="제조사 · 선택"]`
    const load = `${card} [data-dropdown-label="부하 방식 · 선택"]`
    const wheel = `${card} button[aria-label="설정 중량"]`
    const memo = `${card} textarea`
    const brand = number => `d3200000-0000-4000-8000-00000000010${number}`
    const frames = () => evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
    const read = async (index, manufacturerId, loadType) => {
      const items = await wait(() => evaluate(`window.equipmentReads[${index}]?.items`))
      assert.deepEqual(items.map(item => [item.manufacturerId, item.loadType]), [[manufacturerId, loadType]])
    }
    const respond = (index, value) => evaluate(`window.equipmentReads[${index}].resolve(${JSON.stringify(value)})`)
    const tap = async selector => {
      const { x, y } = await evaluate(`(() => {
        const node = document.querySelector(${JSON.stringify(selector)})
        node.scrollIntoView({ block: 'center' })
        const box = node.getBoundingClientRect()
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
      })()`)
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
    const clickText = (selector, label) => evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(node => node.textContent.trim() === ${JSON.stringify(label)}).click()`)
    const change = (selector, value) => chooseDropdown(evaluate, selector, value)
    const field = selector => evaluate(`document.querySelector(${JSON.stringify(selector)})?.value`)
    const enter = (selector, value, kind = 'HTMLInputElement') => evaluate(`(() => {
      const field = document.querySelector(${JSON.stringify(selector)})
      field.focus()
      Object.getOwnPropertyDescriptor(${kind}.prototype, 'value').set.call(field, ${JSON.stringify(value)})
      field.dispatchEvent(new Event('input', { bubbles: true }))
      field.blur()
    })()`)
    const startTrace = () => evaluate(`(() => {
      const snapshots = [], original = document.querySelector(${JSON.stringify(card)})
      const sample = () => {
        const node = document.querySelector(${JSON.stringify(card)})
        const value = node?.querySelector('[aria-label="설정 중량"] button[data-wheel-value]')
        const state = [node?.querySelector(${JSON.stringify(manufacturer)})?.dataset.value,
          node?.querySelector(${JSON.stringify(load)})?.dataset.value,
          value?.textContent.trim(), value?.parentElement.parentElement.querySelector('div > small')?.textContent,
          node === original]
        if (JSON.stringify(snapshots.at(-1)) !== JSON.stringify(state)) snapshots.push(state)
      }
      const observer = new MutationObserver(sample)
      observer.observe(document.querySelector('form[aria-label^="루틴"]'), { subtree: true, attributes: true, childList: true, characterData: true })
      let frame
      const tick = () => { sample(); frame = requestAnimationFrame(tick) }
      tick()
      window.endEquipmentTrace = () => { observer.disconnect(); cancelAnimationFrame(frame); sample(); return snapshots }
    })()`)
    const capture = () => evaluate('window.endEquipmentTrace()')
    const expectWeight = value => wait(() => evaluate(`document.querySelector(${JSON.stringify(wheel)})?.textContent.trim() === ${JSON.stringify(value)}`))
    const displayed = (manufacturerId, loadType, weight, step) => [manufacturerId, loadType, weight, `${step}kg 단위`, true]
    await expectWeight('55 kg')
    await enter(memo, 'A 원판 메모', 'HTMLTextAreaElement')
    await startTrace()
    await change(manufacturer, brand(1))
    await read(0, brand(1), 'PLATE')
    await frames()
    assert.deepEqual(await evaluate(`(() => { const button = document.querySelector(${JSON.stringify(wheel)}); return [button.disabled, getComputedStyle(button).opacity] })()`), [true, '1'])
    assert.equal(await evaluate(`document.querySelector(${JSON.stringify(memo)}).readOnly`), true)
    assert.equal(await field(memo), 'A 원판 메모')
    await click('form[aria-label="루틴 편집"] button[type=submit]')
    await wait(() => evaluate('document.body.innerText.includes("이전 중량을 확인 중이에요")'))
    assert.equal(await evaluate('window.ui.saved.length'), 0)
    await respond(0, null)
    await expectWeight('0 kg')
    const manufacturerTrace = await capture()
    await enter(memo, 'B 원판 메모', 'HTMLTextAreaElement')
    await change(manufacturer, brand(0))
    await expectWeight('55 kg')
    assert.equal(await field(memo), 'A 원판 메모')

    await startTrace()
    await change(load, 'DUMBBELL')
    await expectWeight('55 kg')
    const loadTrace = await capture()
    const original = displayed(brand(0), 'PLATE', '55 kg', 2.5)
    assert.deepEqual({ manufacturerTrace, loadTrace }, {
      manufacturerTrace: [original, displayed(brand(1), 'PLATE', '0 kg', 2.5)],
      loadTrace: [original, displayed(brand(0), 'DUMBBELL', '55 kg', 1)],
    })
    assert.equal(await evaluate('window.equipmentReads.length'), 1)

    await change(load, 'PLATE')
    await expectWeight('55 kg')
    await startTrace()
    await change(manufacturer, brand(1))
    await read(1, brand(1), 'PLATE')
    await change(load, 'STACK')
    await expectWeight('55 kg')
    await respond(1, '95')
    await frames()
    assert.equal(await evaluate('window.equipmentReads.length'), 2)
    assert.deepEqual(await capture(), [original, displayed(brand(0), 'STACK', '55 kg', 2.5)])

    await change(manufacturer, brand(2))
    await read(2, brand(2), 'STACK')
    await respond(2, '42.123456')
    await expectWeight('42.123456 kg')

    await startTrace()
    await change(manufacturer, brand(1))
    await read(3, brand(1), 'STACK')
    await frames()
    await respond(3, 'failed')
    await expectWeight('입력')
    const failed = await capture()
    assert.deepEqual(failed, [displayed(brand(2), 'STACK', '42.123456 kg', 2.5), displayed(brand(1), 'STACK', '입력', 2.5)])
    await click('form[aria-label="루틴 편집"] button[type=submit]')
    await wait(() => evaluate('document.body.innerText.includes("이전 중량을 확인하지 못했어요. 설정 중량을 입력해 주세요.")'))
    assert.equal(await evaluate('window.ui.saved.length'), 0)
    await tap(wheel)
    await wait(() => evaluate('!!document.querySelector("dialog[open]")'))
    await clickText('dialog[open] button', '직접 입력')
    await wait(() => evaluate('!!document.querySelector("dialog[open] input")'))
    await enter('dialog[open] input', '61.25')
    await clickText('dialog[open] button', '확인')
    await expectWeight('61.25 kg')

    await change(load, 'PLATE')
    await expectWeight('62.5 kg')
    assert.equal(await evaluate('window.equipmentReads.length'), 4)
    assert.equal(await field(memo), 'B 원판 메모')
    await click(`${card} button[aria-label="설정 중량 증가"]`)
    await expectWeight('65 kg')
    await click(`${card} button[aria-label="설정 중량 감소"]`)
    await expectWeight('62.5 kg')
    await click('form[aria-label="루틴 편집"] button[type=submit]')
    const update = await wait(() => evaluate('window.ui.saved[0]'))
    const { id, standardExerciseId, ...placement } = update.weightPlacements[0]
    assert.deepEqual(placement, { mode: 'NEW', manufacturerId: brand(1), loadType: 'PLATE', setCount: 3, minReps: 6, maxReps: 10, initialWeightKg: '62.5' })
    assert.notEqual(id, '50000000-1111-4222-8333-000000000001')
    assert.equal(standardExerciseId, '40000000-1111-4222-8333-000000000001')
    assert.deepEqual(update.weightApprovals, [])
    assert.equal(update.weightPlacements[1].mode, 'EXISTING')

    await send('Page.navigate', { url: origin + '/?equipment=create' })
    await wait(() => evaluate(`!!document.querySelector('form[aria-label="루틴 생성"]')`))
    await enter('input[placeholder="나의 루틴"]', 'F-52 생성 검사')
    await clickText('form[aria-label="루틴 생성"] button', '+ 웨이트 종목 추가')
    const search = '[aria-label="표준 운동 목록"] li > button:first-child'
    await wait(() => evaluate(`!!document.querySelector(${JSON.stringify(search)})`))
    await click(search)
    await read(0, null, null)
    await respond(0, '62.5')
    await expectWeight('62.5 kg')
    await startTrace()
    await change(load, 'DUMBBELL')
    await expectWeight('63 kg')
    assert.deepEqual(await capture(), [displayed('', '', '62.5 kg', 1), displayed('', 'DUMBBELL', '63 kg', 1)])
    await evaluate('window.ui.refreshRecords()')
    await frames()
    assert.equal(await evaluate('window.equipmentReads.length'), 1)
    await click('form[aria-label="루틴 생성"] button[type=submit]')
    const created = await wait(() => evaluate('window.ui.saved[0]'))
    assert.equal(created.weightPlacements[0].initialWeightKg, '63')
    assert.equal(created.weightPlacements[0].loadType, 'DUMBBELL')
    assert.deepEqual(browserErrors, [])
  }, '?equipment=edit'))

test('WORK B leaves another card’s pending manufacturer lookup in place after a load change', { timeout: 30000 }, () =>
  withRoutineBrowser(async ({ evaluate, wait }) => {
    const card = index => `[aria-label="웨이트 ${index}"]`
    const selector = (index, label) => `${card(index)} [data-dropdown-label="${label} · 선택"]`
    const maker = 'd3200000-0000-4000-8000-000000000101'
    await wait(() => evaluate(`!!document.querySelector(${JSON.stringify(selector(1, '제조사'))})`))
    await chooseDropdown(evaluate, selector(1, '제조사'), maker)
    await wait(() => evaluate('!!window.equipmentReads[0]'))
    await chooseDropdown(evaluate, selector(2, '제조사'), maker)
    await wait(() => evaluate('window.equipmentReads[1]?.items.length === 2'))
    await chooseDropdown(evaluate, selector(1, '부하 방식'), 'STACK')
    await evaluate('window.equipmentReads[1].resolve("42.123456")')
    const shown = index => evaluate(`document.querySelector(${JSON.stringify(card(index) + ' button[aria-label="설정 중량"]')})?.textContent.trim()`)
    await wait(async () => await shown(2) === '42.123456 kg')
    assert.equal(await shown(1), '55 kg')
    assert.equal(await evaluate('window.equipmentReads.length'), 2)
  }, '?equipment=edit'))

test('WORK B rounds the displayed weight in a temporary routine and preserves direct input', { timeout: 30000 }, () =>
  withRoutineBrowser(async ({ evaluate, wait }) => {
    const card = '[aria-label="웨이트 1"]'
    const wheel = `${card} button[aria-label="설정 중량"]`
    const expectWeight = value => wait(() => evaluate(`document.querySelector(${JSON.stringify(wheel)})?.textContent.trim() === ${JSON.stringify(value + ' kg')}`))
    const select = async (label, value, index, kg) => {
      await chooseDropdown(evaluate, `${card} [data-dropdown-label="${label} · 선택"]`, value)
      await wait(() => evaluate(`!!window.equipmentReads[${index}]`))
      await evaluate(`window.equipmentReads[${index}].resolve(${JSON.stringify(kg)})`)
    }
    await expectWeight('60.123456')
    assert.equal(await evaluate('window.equipmentReads.length'), 0)
    await select('제조사', 'd3200000-0000-4000-8000-000000000101', 0, '11.123456')
    await expectWeight('11.123456')
    await chooseDropdown(evaluate, `${card} [data-dropdown-label="부하 방식 · 선택"]`, 'STACK')
    await expectWeight('10')
    assert.equal(await evaluate('window.equipmentReads.length'), 1)

    const secondWheel = '[aria-label="웨이트 2"] button[aria-label="설정 중량"]'
    const press = label => evaluate(`[...document.querySelectorAll('dialog[open] button')].find(b => b.textContent.trim() === ${JSON.stringify(label)}).click()`)
    await evaluate(`document.querySelector(${JSON.stringify(secondWheel)}).click()`)
    await wait(() => evaluate('!!document.querySelector("dialog[open]")'))
    await press('직접 입력')
    await evaluate(`(() => {
      const field = document.querySelector('dialog[open] input')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, '52.3')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
    await press('확인')
    await evaluate('document.querySelector("form button[type=submit]").click()')
    const saved = await wait(() => evaluate('window.ui.saved[0]'))
    assert.deepEqual(saved.weightPlacements.map(w => [w.loadType, w.initialWeightKg]), [['STACK', '10'], ['STACK', '52.3']])
  }, '?equipment=temporary'))
