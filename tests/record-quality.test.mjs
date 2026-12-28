import { chooseDropdown, dropdownOptions } from './fixtures/dropdown-driver.mjs'
import {verifyNinthUi} from './fixtures/ninth-ui-checks.mjs'
import {verifyEighthUi} from './fixtures/eighth-ui-checks.mjs'
import {verifySeventhUi} from './fixtures/seventh-ui-checks.mjs'
import {verifySixthUi} from './fixtures/sixth-ui-checks.mjs'
import {verifyFifthUi} from './fixtures/fifth-ui-checks.mjs'
import {verifyFourthUi} from './fixtures/fourth-ui-checks.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { chromeExecutable, headless } from './fixtures/chrome-executable.mjs'
import { mkdir, mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { createReviewFixtureServer } from './fixtures/review-server.mjs'
import { auditMessageDialog } from './fixtures/review/modal-audit.mjs'

test('record wireframe quality: navigation, complete isolated preview, responsive layout', {timeout:180000}, async t=>{
 const captureEvidence=process.env.OVERLOAD_CAPTURE_RECORD_QUALITY === '1'
 const root=resolve('logs/record-quality');await mkdir(root,{recursive:true})
 const profile=await mkdtemp(resolve(root,'browser-'))
 const vite=await createReviewFixtureServer()
 let browser,socket,serial=0;const pending=new Map(),errors=[],api=[],report={navigation:[],interactions:[],screens:[],dialogs:[]}
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}))})
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});assert.ok(!r.exceptionDetails,r.exceptionDetails ? r.exceptionDetails.exception?.description + ' while evaluating ' + expression.slice(0,160) : undefined);return r.result.value}
 const wait=async(fn,label)=>{const end=Date.now()+15000;while(Date.now()<end){const r=await fn();if(r)return r;await delay(40)}assert.fail('Timed out: '+label)}
 const click=async(text,selector='button')=>wait(()=>evaluate(`(() => {
   const label = ${JSON.stringify(text.replace(/ ›$/, ''))}
   const button = [...document.querySelectorAll(${JSON.stringify(selector)})].find(element =>
     element.getClientRects().length && !element.disabled
     && (element.textContent.trim().replace(/ ›$/, '') === label || element.getAttribute('aria-label') === label))
   if (!button) return false
   button.click()
   return true
 })()`),text)
 const set=async(selector,value)=>{
  if(selector==='.record-search select'&&!await evaluate('!!document.querySelector(".record-search select")')){
   const trigger='.record-search button[aria-haspopup="listbox"]'
   if(!await evaluate(`!!document.querySelector(${JSON.stringify(trigger)})`))await evaluate('document.querySelector(".record-search input").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))')
   await evaluate(`document.querySelector(${JSON.stringify(trigger)}).click()`)
   const history = await evaluate(`!!document.querySelector('.record-feed[aria-label="전체 운동 이력"]')`)
   const option=`.record-search [role="option"][data-value="${history ? value.toUpperCase() : value}"]`
   await wait(()=>evaluate(`!!document.querySelector(${JSON.stringify(option)})`),'scope option '+value)
   await evaluate(`document.querySelector(${JSON.stringify(option)}).click()`)
   return
  }
  await evaluate('(()=>{const e=document.querySelector('+JSON.stringify(selector)+');if(!e)throw Error("missing field");Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),"value").set.call(e,'+JSON.stringify(value)+');e.dispatchEvent(new Event(e.tagName==="SELECT"?"change":"input",{bubbles:true}))})()')
 }
 const body=()=>evaluate('document.body.innerText')
 const tab=async name=>{
  const navigation='nav[aria-label="기본 탐색"]'
  // The bottom menu belongs to the main screens, so a sub screen is left through its back button.
  if(!await evaluate(`!!document.querySelector('${navigation}')`)){
   await evaluate(`[...document.querySelectorAll('header button:is([aria-label$="으로"], [aria-label$="돌아가기"])')].find(e=>e.getClientRects().length).click()`)
   await wait(()=>evaluate(`!!document.querySelector('${navigation}')`),'bottom menu after leaving a sub screen')
  }
  if(await evaluate(`document.querySelector('${navigation}')?.dataset.collapsed === 'true'`)){
   await click('하단 메뉴 펼치기',navigation+' button:not([inert])')
  }
  await click(name,navigation+' button:not([inert])')
 }
 const title=async name=>wait(()=>evaluate('[...document.querySelectorAll("h1,h2")].some(e=>e.getClientRects().length&&e.textContent==='+JSON.stringify(name)+')'),name)
  const width=async (w,side)=>{await send('Emulation.setDeviceMetricsOverride',{width:w,height:844,deviceScaleFactor:1,mobile:w<500});if(side!=='html'){await wait(()=>evaluate('innerWidth==='+w),'viewport width '+w);assert.ok(await evaluate('document.documentElement.scrollWidth<=innerWidth'),'horizontal overflow')}}
 const capture=async(name,side,w)=>{
  await width(w,side)
  if(side==='react'){
    assert.deepEqual(await evaluate('[...document.querySelectorAll("main button")].filter(e=>{const r=e.getBoundingClientRect();return !["운동 부위 필터","근육 분류 필터"].includes(e.closest("[role=group]")?.getAttribute("aria-label"))&&r.width>0&&(r.left<-.5||r.right>innerWidth+.5)}).map(e=>e.textContent)'),[],'button bounds at '+w+' '+name)
  }
  await evaluate('window.scrollTo(0,0)')
  if(captureEvidence){
   const shotHeight=await evaluate((name.startsWith('fifth-search')||name==='fifth-growth-selection')?'innerHeight':'document.querySelector("dialog[open]")?innerHeight:Math.min(5500,document.documentElement.scrollHeight)')
   const shot=await send('Page.captureScreenshot',{format:'jpeg',quality:85,captureBeyondViewport:true,clip:{x:0,y:0,width:w,height:shotHeight,scale:1}})
   await writeFile(resolve(root,name+'-'+side+'-'+w+'.jpg'),Buffer.from(shot.data,'base64'))
  }
  const cards=await evaluate('[...document.querySelectorAll(".record-screen .app-card,#viewer .wire,.muscle-analysis .app-card")].filter(e=>e.getClientRects().length).map(e=>({text:e.textContent.slice(0,45),width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height}))')
  report.screens.push({name,side,width:w,cards,overflow:await evaluate('document.documentElement.scrollWidth>screen.width')})
 }
 let visit = 0
 const go = async path => {
  const url = new URL(path, origin)
  if (url.pathname === '/routine-preview') url.searchParams.set('testVisit', String(++visit))
  await send('Page.navigate', { url: url.href })
  await wait(() => evaluate(`location.href === ${JSON.stringify(url.href)} && document.readyState === "complete"`), 'page load')
 }
 let origin
 try{
  await vite.listen();origin='http://127.0.0.1:'+vite.httpServer.address().port
  browser=spawn(chromeExecutable(),[...headless,'--remote-debugging-address=127.0.0.1','--remote-debugging-port=0','--no-first-run','--disable-background-networking','--no-proxy-server','--disable-extensions','--no-default-browser-check','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'})
  const port=await wait(async()=>{try{return Number((await readFile(resolve(profile,'DevToolsActivePort'),'utf8')).split('\n')[0])}catch{return false}},'Chrome')
  const pages=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();socket=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl)
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject})
  socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result)}if(m.method==='Page.javascriptDialogOpening'){errors.push(m.params.type);void send('Page.handleJavaScriptDialog',{accept:false})}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);if(m.method==='Network.requestWillBeSent'&&new URL(m.params.request.url).pathname.startsWith('/api/'))api.push(m.params.request.url)}
  socket.onclose=()=>{for(const p of pending.values())p.reject(Error('Chrome closed'));pending.clear()}
  await send('Page.enable');await send('Page.addScriptToEvaluateOnNewDocument',{source:`{const BaseDate=Date,offset=Date.parse('2026-11-11T03:00:00Z')-BaseDate.now();window.Date=class extends BaseDate{constructor(...args){super(...(args.length?args:[BaseDate.now()+offset]))}static now(){return BaseDate.now()+offset}}}`});await send('Runtime.enable');await send('Network.enable')
  await go('/routine-preview?tab=home')
  const homeCard = '[aria-label="홈"] [data-session-id]'
  await wait(() => evaluate(`document.querySelector('[aria-label="홈"] header img[alt="OVERLOAD"]')?.naturalWidth > 0`), 'home wordmark')
  for (const w of [320, 375, 393, 430, 1280]) {
   await width(w)
   assert.ok(await evaluate(`(() => {
    const logo = document.querySelector('[aria-label="홈"] header img[alt="OVERLOAD"]')
    const logoBox = logo.getBoundingClientRect(), statusBox = logo.nextElementSibling.getBoundingClientRect()
    const card = document.querySelector(${JSON.stringify(homeCard)})
    return logoBox.left >= 0 && logoBox.right < statusBox.left && statusBox.right <= innerWidth
      && Math.abs(logoBox.height - logoBox.width * logo.naturalHeight / logo.naturalWidth) < 1
      && getComputedStyle(card).borderRadius === '5px'
   })()`), 'home logo and recent card at ' + w)
  }
  await send('Emulation.setDeviceMetricsOverride', {width:393,height:600,deviceScaleFactor:1,mobile:true})
  const recent = await evaluate(`(() => {
   const card = document.querySelector(${JSON.stringify(homeCard)}), name = card.querySelector('strong').textContent
   card.scrollIntoView({block:'center'})
   const box = card.getBoundingClientRect()
   return {id:card.dataset.sessionId,name,scroll:scrollY,x:box.left+12,y:box.top+box.height/2}
  })()`)
  assert.ok(recent.scroll > 0)
  await send('Input.dispatchMouseEvent', {type:'mousePressed',x:recent.x,y:recent.y,button:'left',clickCount:1})
  await send('Input.dispatchMouseEvent', {type:'mouseReleased',x:recent.x,y:recent.y,button:'left',clickCount:1})
  await title('운동 기록 상세')
  assert.equal(await evaluate('history.state.overloadNavigation.values["review-record"].id'), recent.id)
  await title(recent.name)
  const compactSummary = detail => evaluate(`(() => {
   const columns=document.querySelector('article [aria-label="운동 기록 요약"]')
   const card=columns.parentElement, info=card.querySelector('h2').parentElement, menu=info.querySelector('summary')
   const title=info.querySelector('h2'), box=e=>e.getBoundingClientRect(), css=e=>getComputedStyle(e)
   const date=info.querySelector('p'), status=info.querySelector('[data-state]')
   const center=e=>(box(e).top+box(e).bottom)/2
   const original=title.firstChild.data
   title.firstChild.data='세로 여백 검증을 위한 아주 긴 운동 루틴 이름을 여러 단어로 작성한 시험용 이름'.repeat(3)
   const clamped=title.scrollHeight>title.clientHeight&&Math.abs(box(title).height-2*parseFloat(css(title).lineHeight))<1
   title.firstChild.data=original
   return css(card).paddingTop==='10px'&&css(card).paddingBottom==='14px'&&css(info).rowGap==='4px'
     &&css(columns).paddingTop==='12px'&&css(columns).marginTop==='0px'&&Math.abs(box(columns).top-box(info).bottom-8)<.5
     &&columns.children.length===3&&[...columns.children].every(col=>col.querySelectorAll('strong').length===2)
     &&(!status||Math.abs(center(date)-center(status))<.5)
     &&clamped&&(!menu||${detail}&&box(menu).height>=44&&box(menu).right<=box(card).right&&box(title).right<=box(menu).left+.5)
  })()`)
  for(const w of [320,375,393,430,1280]){
   await width(w,'react')
   assert.ok(await compactSummary(true),'compact detail summary at '+w)
  }
  await send('Emulation.setDeviceMetricsOverride',{width:393,height:600,deviceScaleFactor:1,mobile:true})
  assert.equal(await evaluate('document.querySelector("dialog[open]") === null'), true)
  await click('홈으로')
  const restoredHome = () => wait(() => evaluate(`document.querySelector(${JSON.stringify(homeCard)})?.getClientRects().length && scrollY === 0`), 'home visible at the top')
  await restoredHome()
  await evaluate('history.forward()'); await title('운동 기록 상세')
  assert.deepEqual(await evaluate('[scrollY, history.state.overloadNavigation.values["review-record"].id]'), [0, recent.id])
  await evaluate('history.back()'); await restoredHome()
  await evaluate('history.forward()'); await title('운동 기록 상세')
  const verifyRecordReturnButton = async label => {
   for (const w of [320, 393]) {
    await send('Emulation.setDeviceMetricsOverride', {width:w,height:600,deviceScaleFactor:1,mobile:true})
    assert.ok(await evaluate(`(() => {
     const button = [...document.querySelectorAll('article > button')].find(e => e.textContent === ${JSON.stringify(label)} && e.getClientRects().length)
     if (!button) return false
     const box = button.getBoundingClientRect(), article = button.parentElement.getBoundingClientRect()
     return getComputedStyle(button).borderRadius === '999px' && box.height >= 44
       && Math.abs(box.left - article.left) < 1 && Math.abs(box.right - article.right) < 1
       && box.left >= 0 && box.right <= innerWidth
    })()`), label + ' at ' + w)
   }
  }
  await verifyRecordReturnButton('홈으로 돌아가기')
  await click('홈으로 돌아가기'); await restoredHome()
  await click('전체 보기', '[aria-label="최근 운동"] button')
  await title('전체 운동 이력')
  report.navigation.push('home recent card/session detail/top and bottom return/browser back and forward/home scroll/all history')
  await go('/routine-preview?tab=history');await title('이번 주 요약')
  await click('운동 현황 ›');await title('운동 현황');assert.equal(await evaluate('!!document.querySelector(\'nav[aria-label="기본 탐색"]\')'),false);await tab('홈');await tab('기록');await title('이번 주 요약');report.navigation.push('records/activity/home/records/root')
  await click('주간 근육 계획 ›');await title('주간 근육 계획');await tab('루틴');await tab('기록');await title('이번 주 요약');report.navigation.push('records/plan/routines/records/root')
  await click('전체 보기', '.recent-records button');await title('전체 운동 이력');await wait(() => evaluate('!!document.querySelector("button.session-record-card[data-session-id]")'),'first server record card');await click((await evaluate('document.querySelector("button.session-record-card[data-session-id]").textContent.trim()')),'button.session-record-card[data-session-id]');await title('운동 기록 상세');assert.doesNotMatch(await body(),/중량 검토/);await click('기록으로');await title('전체 운동 이력');report.navigation.push('history/detail/back/history')
  await evaluate('history.forward()'); await title('운동 기록 상세')
  await verifyRecordReturnButton('기록으로 돌아가기')
  await click('기록으로 돌아가기'); await title('전체 운동 이력')
  await tab('기록');await click('운동 현황 ›');await title('운동 현황');await click('기록으로');await title('이번 주 요약');report.navigation.push('activity/back/root')
  await send('Runtime.evaluate',{expression:'history.forward()'});await title('운동 현황')
  const activityEntry = await evaluate('history.state.overloadNavigation.index')
  const historyLength = await evaluate('history.length')
  await tab('기록');await title('이번 주 요약')
  assert.equal(await evaluate('history.state.overloadNavigation.index'), activityEntry - 1)
  assert.equal(await evaluate('history.length'), historyLength)
  await evaluate('history.forward()');await title('운동 현황');await tab('기록');await title('이번 주 요약')
  report.navigation.push('browser forward and same tab root without duplicate history')
  const captures=[]
  async function reactCapture(name){for(const w of [320,375,390,430])await capture(name,'react',w);captures.push(name)}
  await reactCapture('records-main')
  await click('운동 현황 ›');await title('운동 현황');await reactCapture('activity')
  await tab('기록');await title('이번 주 요약')
  await send('Emulation.setDeviceMetricsOverride', {width:1280,height:860,deviceScaleFactor:1,mobile:false})
  const desktopTabBar = await evaluate(`(() => {
    const root = document.documentElement;
    const main = document.querySelector('main');
    const nav = document.querySelector('nav[aria-label="기본 탐색"]');
    const active = nav.querySelector('[aria-current="page"]');
    const measure = () => {
      const {left, right} = nav.getBoundingClientRect();
      return {layoutWidth: root.getBoundingClientRect().width, left, right, hit: active.getBoundingClientRect().left};
    };
    const filled = measure();
    const scrollable = root.scrollHeight > root.clientHeight;
    main.style.display = 'none';
    try {
      return { scrollable, short: root.scrollHeight === root.clientHeight, filled, waiting: measure() };
    } finally { main.style.removeProperty('display'); }
  })()`)
  assert.equal(desktopTabBar.scrollable && desktopTabBar.short, true, JSON.stringify(desktopTabBar))
  assert.deepEqual(desktopTabBar.waiting, desktopTabBar.filled, 'desktop tab bar and active hit area keep their position across document overflow changes')
  await click('운동 현황 ›');await title('운동 현황')
  const selectableResult = '.record-search:not([aria-busy="true"]) li > button:first-child:not(:disabled)'
  for(const scope of ['all','exercise','group','muscle']){
   await set('.record-search select',scope);await evaluate('document.querySelector(".record-search input").focus()');await set('.record-search input',scope==='all'?'프레스':'')
   await wait(()=>evaluate(`!!document.querySelector(${JSON.stringify(selectableResult)})`),'ready search candidates '+scope)
   await reactCapture('search-'+scope)
   const targetName=await wait(()=>evaluate(`(() => {
     const option = document.querySelector(${JSON.stringify(selectableResult)})
     const name = option?.querySelector('strong')?.textContent
     if (!name) return false
     option.click()
     return name
   })()`),'selectable graph candidate '+scope)
   await wait(()=>evaluate(`document.querySelector(".record-pair span")?.textContent === ${JSON.stringify(targetName + ' · 선택한 기간')}
     && !!document.querySelector(".record-chart[data-chart-kind=bar]")`),'selected graph '+scope)
   assert.doesNotMatch(await body(),/이 항목의 날짜별 운동량은 준비 중/)
   const selectedText=await evaluate('document.querySelector(".record-pair").textContent')
   await evaluate('document.querySelector(".record-search input").click();document.querySelector(".record-search input").focus()')
   await wait(()=>evaluate('document.querySelectorAll(".record-search li button").length>0'),'reopened candidates')
   await evaluate('document.querySelector(".record-search input").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))')
   assert.equal(await evaluate('document.querySelectorAll(".record-search li").length'),0)
   assert.equal(await evaluate('document.querySelector(".record-pair").textContent'),selectedText,'closing search keeps the applied graph filter')
   await evaluate('document.querySelector(".record-search input").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}));document.querySelector(".search-disclosure").click()')
  }
  await click('총중량');await click('월간');await wait(()=>evaluate(`document.querySelector('.record-period button[aria-pressed="true"]').textContent === '월간' && (()=>{const points=document.querySelectorAll('.activity-trend-canvas [data-activity-point]');return points.length>0 && points.length<=5})()`),'monthly chart')
  await evaluate('document.querySelector('+JSON.stringify('button[aria-label="달력 열기"]')+').click()')
  await wait(()=>evaluate('!!document.querySelector(".record-calendar-grid")'),'calendar')
  await evaluate('document.querySelector(".record-calendar-grid button").click()');assert.equal(await evaluate('!!document.querySelector(".record-calendar-grid")'),false)
  report.interactions.push('all four search scopes; select/clear; metric/month/calendar')
  await tab('기록');await click('주간 근육 계획 ›');await title('주간 근육 계획');await reactCapture('plan-groups')
  await click('근육별');await reactCapture('plan-muscles')
  const subtotals=await evaluate('[...document.querySelectorAll(".analysis-group")].map(h=>({label:h.querySelector(".analysis-subtotal").textContent,sum:[...h.parentElement.querySelectorAll(".analysis-row > div:first-child > span")].reduce((n,e)=>n+Number(e.textContent.split(" / ")[0].replace("세트","")),0)}))')
  assert.ok(subtotals.length>0);for(const row of subtotals)assert.equal(row.label,'합계 '+row.sum+'세트')
  await click('분류별');assert.equal(await evaluate('document.querySelectorAll(".analysis-subtotal").length'),3);await click('근육별')
  const planSection = 'section[aria-label="주간 근육 계획"]'
  const switchState = name => evaluate(`document.querySelector(${JSON.stringify(planSection + ' [role="switch"][aria-label="' + name + '"]')})?.getAttribute("aria-checked")`)
  const zeroRows = () => evaluate(`[...document.querySelectorAll(${JSON.stringify(planSection + ' .analysis-row > div:first-child > span')})].filter(e=>['0세트','0 /'].some(value=>e.textContent.startsWith(value))).length`)
  const guides = () => evaluate(`document.querySelectorAll(${JSON.stringify(planSection + ' .record-gauge-guide')}).length`)
  const planButton = name => click(name, planSection + ' button')
  assert.equal(await switchState('0세트 포함'), 'false')
  assert.equal(await switchState('근성장 추천'), 'false')
  assert.equal(await zeroRows(), 0)
  assert.equal(await guides(), 0)
  await planButton('0세트 포함')
  await wait(async () => await switchState('0세트 포함') === 'true' && await zeroRows() > 0, 'zero rows shown')
  assert.equal(await switchState('근성장 추천'), 'false')
  await planButton('근성장 추천')
  await wait(async () => await switchState('근성장 추천') === 'true' && await guides() > 0, 'growth guides enabled')
  const defaultGuide = await evaluate(`[...document.querySelectorAll(${JSON.stringify(planSection + ' .analysis-row p')})].map(row=>row.textContent)`)
  assert.equal(await switchState('0세트 포함'), 'true')
  await planButton('집중 성장')
  await wait(() => evaluate(`document.querySelector(${JSON.stringify(planSection + ' [aria-label="성장 모드"] button[aria-pressed="true"]')})?.textContent === '집중 성장'`), 'focus growth selected')
  assert.notDeepEqual(await evaluate(`[...document.querySelectorAll(${JSON.stringify(planSection + ' .analysis-row p')})].map(row=>row.textContent)`), defaultGuide)
  assert.equal(await switchState('0세트 포함'), 'true')
  await planButton('근성장 추천')
  await wait(async () => await switchState('근성장 추천') === 'false' && await guides() === 0, 'growth guides disabled')
  assert.equal(await switchState('0세트 포함'), 'true')
  await planButton('분류별')
  const planPreset = '.muscle-analysis [data-dropdown-label="분석 대상 프리셋"]'
  await chooseDropdown(evaluate, planPreset, (await dropdownOptions(evaluate, planPreset))[1].id)
  assert.equal(await switchState('0세트 포함'), 'true')
  await planButton('근육별')
  assert(await zeroRows() > 0)
  const openPlan = async () => { await tab('기록'); await click('주간 근육 계획 ›'); await title('주간 근육 계획') }
  await openPlan()
  assert.equal(await switchState('0세트 포함'), 'true')
  await evaluate('document.documentElement.dataset.beforePlanReload="true"')
  await send('Page.reload')
  await wait(() => evaluate('document.readyState==="complete" && !document.documentElement.dataset.beforePlanReload'), 'plan page reload')
  await title('주간 근육 계획')
  assert.equal(await switchState('0세트 포함'), 'true')
  await planButton('근육별')
  assert(await zeroRows() > 0)
  await evaluate(`(async()=>{
    const {mountMusclePlanAccountSwitch} = await window.loadMusclePlanAccounts()
    const container = document.body.appendChild(document.createElement('div'))
    container.id = 'plan-accounts'
    window.planAccounts = mountMusclePlanAccountSwitch(container)
    window.planAccounts.show('A')
  })()`)
  const isolatedZero = () => evaluate(`document.querySelector('#plan-accounts [aria-label="0세트 포함"]')?.getAttribute('aria-checked')`)
  await wait(async () => await isolatedZero() === 'true', 'account A keeps its preference')
  await evaluate("window.planAccounts.show('B')")
  await wait(async () => await isolatedZero() === 'false', 'account B starts with its own preference')
  await evaluate("window.planAccounts.show('A')")
  await wait(async () => await isolatedZero() === 'true', 'return to account A restores its preference')
  await evaluate("window.planAccounts.close(); document.querySelector('#plan-accounts').remove()")
  await planButton('0세트 포함')
  await wait(async () => await switchState('0세트 포함') === 'false' && await zeroRows() === 0, 'zero rows hidden again')
  report.interactions.push('plan zero rows and growth guides stay independent across modes, presets, reentry and reload')
  await tab('기록');await click('주간 근육 통계 ›');await title('주간 근육 통계');await reactCapture('stats-groups');await click('근육별');await reactCapture('stats-muscles');await click('총중량')
  await tab('기록');await click('성장 추적 ›');await title('성장 추적');await reactCapture('growth')
  await evaluate('document.querySelector(".record-search li button").click()')
  await wait(() => evaluate('!!document.querySelector(".growth-graph circle")'), 'chosen growth chart')
  await click('1개월');assert.ok(await evaluate('!!document.querySelector(".growth-graph circle")'))
  await click('6개월')
  await evaluate('document.querySelector(".record-search input").focus()')
  await set('.record-search input','랫')
  await wait(async () => (await body()).includes('검색 결과가 없어요'), 'exercise without approvals is excluded')
  assert.equal(await evaluate('document.querySelectorAll(".record-search li button").length'), 0)
  await set('.record-search input','벤치')
  await wait(() => evaluate('document.querySelector(".record-search li strong")?.textContent.includes("벤치")'), 'approved growth candidate')
  await evaluate('document.querySelector(".record-search li button").click()')
  await wait(() => evaluate('!!document.querySelector(".growth-graph circle")'), 'approved growth chart')
  await click('선택 해제', '.record-search button')
  await wait(async () => (await body()).includes('분석할 운동을 선택해 주세요'), 'empty card after clearing')
  report.interactions.push('weekly actuals sets/volume; growth period, approved-only search, empty approval history')
  await tab('기록');await click('운동 현황 ›');await title('운동 현황')
  await click('주간')
  await click('달력 열기')
  await click('2026-11-11', 'button[aria-label="2026-11-11"]')
  await wait(()=>evaluate('document.querySelectorAll("[data-week-day] [data-week-info]").length===7'),'activity day evidence')
  await wait(()=>evaluate('!!document.querySelector(".record-statistics-body")'),'current weekly achievement loaded')
  const activityMarks=await evaluate('[...document.querySelectorAll("[data-week-day] [data-week-info]")].map(e=>e.querySelector("svg")?.dataset.glyph ?? e.textContent)')
  await tab('홈')
  const homeWeekMarks = '[aria-label="이번 주 일정"] button strong'
  await wait(() => evaluate(`document.querySelectorAll('${homeWeekMarks}').length === 7`), 'Home publishes its weekly marks')
  // Home shows outcomes up to today and only the weekday from then on.
  const homeWeek = await evaluate(`[...document.querySelectorAll('${homeWeekMarks}')].map(mark => ({
    today: mark.closest('button').ariaCurrent === 'date',
    mark: /^[월화수목금토일]$/.test(mark.textContent) ? 'dot' : mark.querySelector('svg')?.dataset.glyph ?? mark.textContent }))`)
  const todayIndex = homeWeek.findIndex(day => day.today)
  assert.ok(todayIndex > 0)
  assert.deepEqual(homeWeek.map(day => day.mark), activityMarks.map((mark, index) => index < todayIndex ? mark : 'dot'))
  report.interactions.push('home and activity share identical date status glyphs')
  await tab('기록');await click('전체 보기', '.recent-records button');await title('전체 운동 이력');await reactCapture('history')
  await evaluate('document.querySelector('+JSON.stringify('button[aria-label="이전 기간"]')+').click()');await wait(()=>evaluate('document.querySelector(".record-period-row b").textContent.includes("2026/10")'),'October')
  await set('.record-search select','exercise')
  await set('.record-search input','벤치')
  await wait(()=>evaluate('!!document.querySelector(".record-search li button")'),'past exercise candidates')
  await evaluate('document.querySelector(".record-search li button").click()')
  await wait(()=>evaluate('!!document.querySelector("button.session-record-card[data-session-id]")'),'past exercise results')
  await click('선택 해제', '.record-search button')
  assert.match(await evaluate('document.querySelector(".record-period-row b").textContent'),/2026\/10/)
  await wait(()=>evaluate(`(()=>{const rows=[...document.querySelectorAll('button.session-record-card[data-session-id]')];return rows.length>0 && rows.every(e=>e.querySelector('time').textContent.startsWith('10.'))})()`),'restored October records')
  report.interactions.push('history routine/exercise all-past search; clear restores month; occupied week headers')
  await tab('홈');await reactCapture('home-week')
  await tab('루틴');await click('+ 새 루틴');await set('form[aria-label="루틴 생성"] input[placeholder="나의 루틴"]','초안 이탈 보호')
  const editorIndex=await evaluate('history.state.overloadNavigation.index')
  await send('Runtime.evaluate',{expression:'history.back()'})
  await wait(()=>evaluate('document.querySelector("dialog[open] h2")?.textContent === "루틴 변경을 버릴까요?"'),'draft exit prompt')
  await click('취소','dialog[open] button')
  await wait(()=>evaluate('history.state.overloadNavigation.index === '+editorIndex),'editor history restored after cancel')
  assert.equal(await evaluate('document.querySelector(\'form[aria-label="루틴 생성"] input[placeholder="나의 루틴"]\').value'),'초안 이탈 보호')
  await send('Runtime.evaluate',{expression:'history.back()'})
  await click('버리기','dialog[open] button')
  await wait(()=>evaluate('!document.querySelector(\'form[aria-label="루틴 생성"]\')'),'accepted back to routine root')
  await send('Runtime.evaluate',{expression:'history.forward()'})
  await wait(()=>evaluate('!!document.querySelector(\'form[aria-label="루틴 생성"]\')'),'forward restores editor')
  assert.equal(await evaluate('document.querySelector(\'form[aria-label="루틴 생성"] input[placeholder="나의 루틴"]\').value'),'')
  await click('취소')
  report.interactions.push('browser back with dirty draft: cancel preserves; accept returns parent; forward reopens clean editor')

  assert.deepEqual(api,[]);assert.equal(await evaluate('indexedDB.databases().then(x=>x.length)'),0);assert.deepEqual(errors,[])

  await go('/routine-preview?tab=history&review=approval');await title('운동 기록 요약')
  await reactCapture('approval-normal');assert.deepEqual(await evaluate('[...document.querySelectorAll(".approval-toolbar button")].map(e=>[e.textContent,e.disabled])'),[['승인 보류',false],['전체 승인',false]])
  assert.equal(await evaluate('document.querySelectorAll(".approval-item input:checked").length'),3)
  assert.equal(await evaluate('document.querySelector(".approval-toolbar h2").textContent'),'중량 변경 검토 사항')
  const normal = await evaluate(`[...document.querySelectorAll('[data-weight-review] .approval-values')].map(e=>{
    const previous=e.firstElementChild,next=e.querySelector('strong')
    return [getComputedStyle(previous).fontSize,getComputedStyle(next).fontSize,getComputedStyle(next).color,next.parentElement.dataset.approvalDirection]
  })`)
  assert.ok(normal.some(([, , color, direction])=>color==='rgb(116, 166, 138)'&&direction==='increase'))
  assert.ok(normal.every(([previous,next])=>previous==='11px'&&next==='13px'))
  let truncatedAtNarrowWidth=false
  for(const w of [320,375,393,430,1280]){
   await width(w,'react')
   const layout=await evaluate(`(()=>{
    const rect=e=>e.getBoundingClientRect()
    const center=e=>(e.top+e.bottom)/2
    const h=document.querySelector('.approval-toolbar'),titleElement=h.querySelector('h2'),title=rect(titleElement)
    const card=h.parentElement, titleStyle=getComputedStyle(titleElement), cardStyle=getComputedStyle(card)
    const control=getComputedStyle(h.querySelector('button:last-child'))
    const rows=[...document.querySelectorAll('.approval-item')]
    const sections=rows.map(row=>row.parentElement), first=rect(sections[0]), last=rect(sections.at(-1))
    return { aligned:[...h.querySelectorAll('button')].every(b=>rect(b).left>=title.right&&rect(b).right<=rect(h).right+.5&&rect(b).height===36&&Math.abs(center(rect(b))-center(title))<.5),
      approval:[control.backgroundColor,control.color,control.borderTopColor,control.borderRadius,control.padding],
      typography:[titleStyle.fontSize,titleStyle.fontWeight,titleStyle.lineHeight,titleStyle.color],
      spacing:[cardStyle.paddingTop,cardStyle.paddingBottom,cardStyle.rowGap,first.top-rect(h).bottom,rect(card).bottom-last.bottom],
      headerFits:rect(h).height===Math.max(44,title.height),
      firstInset:rect(rows[0]).top-first.top-parseFloat(getComputedStyle(sections[0]).borderTopWidth),
      separated:sections.slice(1).every((section,i)=>Math.abs(rect(section).top-rect(sections[i]).bottom-6)<.5&&getComputedStyle(section).paddingTop==='8px'),
      truncated:rows.some(e=>{const name=e.querySelector('h3');return name.scrollWidth>name.clientWidth}),
      rows:rows.every(e=>{
        const n=e.querySelector('h3'),name=rect(n),line=e.lastElementChild,values=line.querySelector('.approval-values'),value=rect(values)
        const input=e.querySelector('input'),box=rect(input),mark=input.nextElementSibling
        const editButton=e.querySelector('button'),edit=rect(editButton),editStyle=getComputedStyle(editButton)
        const evidence=line.lastElementChild, count=evidence.firstElementChild
        const type=node=>{const s=getComputedStyle(node);return [s.fontSize,s.fontWeight,s.lineHeight].join('/')}
        const previous=values.firstElementChild, arrow=values.children[1]
        const color=node=>getComputedStyle(node).color
        const plain=[values.firstElementChild,values.children[1]].every(node=>color(node)===color(line))
        const direction=values.querySelector('b'),result=values.querySelector('strong')
        const sameStateColor=!direction||color(direction)===color(result)&&color(result)!==color(line)
        const hitTarget=document.elementFromPoint(box.right-1,center(box))===input
        return box.width===44&&box.height===44&&rect(mark).width===17&&rect(mark).height===17&&getComputedStyle(mark).borderRadius==='50%'
          &&getComputedStyle(mark).borderTopWidth==='1px'&&getComputedStyle(mark).fontSize==='11px'
          &&Math.abs(rect(mark).left-rect(e).left)<.5
          &&type(n)==='14px/650/22.4px'&&getComputedStyle(n).textOverflow==='ellipsis'&&getComputedStyle(n).whiteSpace==='nowrap'
          &&n.title===n.textContent&&input.ariaLabel===n.textContent+' 승인 선택'
          &&type(previous)==='11px/400/17.6px'&&type(arrow)===type(previous)&&type(result)==='13px/700/20.8px'
          &&(!direction||type(direction)==='11px/700/17.6px')&&plain&&sameStateColor&&type(count)==='12px/400/19.2px'
          &&[name,edit].every(bounds=>Math.abs(center(bounds)-center(box))<=.5)
          &&edit.height===36&&editStyle.borderRadius==='999px'&&editStyle.padding==='4px 6px'
          &&editStyle.backgroundColor==='rgba(0, 0, 0, 0)'&&editStyle.borderTopColor==='rgb(53, 57, 65)'
          &&Math.abs(rect(mark).right+6-name.left)<.5&&Math.abs(name.left-rect(values.firstElementChild).left)<.5
          &&hitTarget&&box.right<edit.left&&name.right<=edit.left&&value.right<=rect(evidence).left
          &&values.scrollWidth<=values.clientWidth+1&&Math.abs(edit.right-rect(e).right)<=.5
          &&box.bottom<=rect(line).top&&e.scrollWidth<=e.clientWidth+1
      })
    }
   })()`)
   assert.ok(layout.aligned&&layout.rows&&layout.separated&&layout.headerFits,'approval layout '+w)
   assert.deepEqual(layout.approval,['rgb(116, 166, 138)','rgb(17, 24, 32)','rgb(116, 166, 138)','999px','4px 6px'])
   assert.deepEqual(layout.typography,['16px','700','22.4px','rgb(240, 241, 244)'])
   assert.deepEqual(layout.spacing,['8px','8px','6px',6,9])
   assert.equal(layout.firstInset,4)
   assert.ok(await compactSummary(false),'compact completion summary at '+w)
   if(w===320)truncatedAtNarrowWidth=layout.truncated||await evaluate(`(()=>{
    const name=document.querySelector('.approval-item h3'),node=name.firstChild,original=node.data
    node.data='매우 긴 운동명 검증을 위한 슈퍼 버티컬 체스트 프레스'
    try{return name.scrollWidth>name.clientWidth}finally{node.data=original}
   })()`)
    if(w===320)assert.ok(await evaluate(`(()=>{
     const line=document.querySelector('.approval-item').lastElementChild
     const [values,evidence]=line.children, previous=values.firstElementChild.firstChild, next=values.querySelector('strong').firstChild
     const original=[previous.data,next.data]
     previous.data='12345678901234.123456kg';next.data='12345678901235.123456kg'
     try{return values.getBoundingClientRect().right<=evidence.getBoundingClientRect().left
       &&values.scrollHeight<=values.clientHeight+1&&line.scrollWidth<=line.clientWidth+1
       &&document.documentElement.scrollWidth<=innerWidth}
     finally{[previous.data,next.data]=original}
    })()`),'long decimal weights stay on one line without widening the card')
  }
  assert.ok(truncatedAtNarrowWidth,'long names shorten at 320px')
  await evaluate('document.querySelector(".approval-item input").focus()')
  await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:' ',code:'Space',windowsVirtualKeyCode:32})
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32})
  assert.equal(await evaluate('document.querySelector(".approval-item input").checked'),false)
  assert.deepEqual(await evaluate(`(()=>{
    const [off,on]=document.querySelectorAll('.approval-item input')
    return [off,on].map(input=>getComputedStyle(input.nextElementSibling).borderTopColor)
  })()`),['rgb(169, 173, 183)','rgb(116, 166, 138)'])
  assert.equal(await evaluate('document.querySelector(".approval-toolbar button:last-child").textContent'),'선택 승인')
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".approval-toolbar button:last-child")).backgroundColor'),'rgb(116, 166, 138)')
  const before=await evaluate('document.querySelector(".approval-values").textContent')
  await click('무게 수정');await wait(()=>evaluate('!!document.querySelector("dialog[open]")'),'weight modal')
  await click('+2.5');await click('취소');assert.equal(await evaluate('document.querySelector(".approval-values").textContent'),before)
  await click('무게 수정');await click('+2.5');await click('확인')
  assert.equal(await evaluate('document.querySelector(".approval-item input").checked'),false)
  await click('선택 승인');await click('취소');await click('선택 승인');assert.match(await body(),/실제 루틴에는 저장되지 않아요/)
  report.dialogs.push(await auditMessageDialog({send,evaluate}, '운동 요약 중량 승인 시연', 'info'))
  await click('시연 확인');assert.doesNotMatch(await body(),/실제 승인/)
  await evaluate('[...document.querySelectorAll(".approval-item input:checked")].forEach(e=>e.click())')
  await evaluate(`Promise.all(document.querySelector('.approval-toolbar button:last-child').getAnimations().map(animation => animation.finished)).then(() => true)`)
  assert.deepEqual(await evaluate(`(() => {
    const button = document.querySelector('.approval-toolbar button:last-child')
    const style = getComputedStyle(button)
    return { label: button.textContent, disabled: button.disabled, background: style.backgroundColor, opacity: style.opacity }
  })()`), { label: '선택 승인', disabled: true, background: 'rgba(0, 0, 0, 0)', opacity: '0.42' })
  await evaluate('[...document.querySelectorAll(".approval-item input:not(:checked)")].forEach(e=>e.click())')
  assert.equal(await evaluate('document.querySelector(".approval-toolbar button:last-child").textContent'),'전체 승인')
  await evaluate('window.__beforeSeventhReload=true');await send('Page.reload');await wait(()=>evaluate('!window.__beforeSeventhReload'),'new document');await title('운동 기록 요약');assert.ok(await evaluate('[...document.querySelectorAll(".approval-toolbar button")].some(e=>e.textContent==="전체 승인"&&!e.disabled)'));assert.equal(await evaluate('!!document.querySelector(\'[aria-label="중량 검토 카드"]\')'),true);assert.match(await body(),/WEIGHT/)
  assert.equal(await evaluate('document.querySelectorAll("[data-weight-review]").length'),3)
  await click('승인 보류', '.approval-toolbar button')
  await wait(() => evaluate(`!document.querySelector('[aria-label="중량 검토 카드"]')
    && [...document.querySelectorAll('summary h2')].some(heading => heading.textContent === '중량 변경 승인 이력')`), 'defer to read-only approval history')
  assert.match(await body(), /미승인/)
  assert.deepEqual(api,[]);assert.equal(await evaluate('indexedDB.databases().then(x=>x.length)'),0)
  report.interactions.push('full approval simulation, reload reset, no writes')
  report.interactions.push('finish-only weight review; selected/zero approval; weight modal cancel/confirm; memory-only approval')
  const recordChecks = {go,title,click,set,evaluate,send,wait,width,capture,tab,body,report}
  await t.test('record navigation and period publication', () => verifyFourthUi(recordChecks))
  await t.test('weight approval and history interactions', () => verifyFifthUi(recordChecks))
  await t.test('search selection and cached records', () => verifySixthUi(recordChecks))
  await t.test('search tags and filtering', () => verifySeventhUi(recordChecks))
  await t.test('recent records and exercise details', () => verifyEighthUi(recordChecks))
  await t.test('pointer search interactions', () => verifyNinthUi(recordChecks))
  // The reference authoring shell is removed only inside this isolated test page.
  // The original HTML, its phone contents, styles and data remain unchanged on disk.
  await go('/docs/product/Overload_UI_Baseline_Wireframe_v0.9.html')
  await evaluate('(()=>{const style=document.createElement("style");style.textContent="body{padding:0}.head,.footer,#notes,.topnote{display:none!important}.layout{display:block!important}.phone{width:100%!important;max-width:none!important;border:0;border-radius:0;box-shadow:none}.scroll{padding:20px 21px 8px}";document.head.append(style)})()')
  const reference=async(screen)=>{await set('#screen',screen);await delay(50)}
  await reference('recorddash');for(const w of [320,375,390,430])await capture('records-main','html',w)
  await reference('activity');for(const w of [320,375,390,430])await capture('activity','html',w)
  for(const scope of ['all','exercise','group','muscle']){
   await evaluate(`document.querySelector('#recordTabScope').click();document.querySelector('[data-act="recordtab-scope-${scope}"]').click()`)
   await set('#recordTabSearch',scope==='all'?'프레스':'');for(const w of [320,375,390,430])await capture('search-'+scope,'html',w)
  }
  await reference('plananalysis');await set('#analysisPreset',await evaluate('document.querySelector("#analysisPreset").options[1].value'));for(const w of [320,375,390,430])await capture('plan-groups','html',w)
  await click('근육별');for(const w of [320,375,390,430])await capture('plan-muscles','html',w)
  await reference('muscles');for(const w of [320,375,390,430])await capture('stats-groups','html',w)
  await click('근육별');for(const w of [320,375,390,430])await capture('stats-muscles','html',w)
  await reference('growth');for(const w of [320,375,390,430])await capture('growth','html',w)
  await reference('history');for(const w of [320,375,390,430])await capture('history','html',w)
  await reference('home');for(const w of [320,375,390,430])await capture('home-week','html',w)
  await reference('result')
  await evaluate('document.querySelector("#notes [data-act=review-sample-eligible]").click()')
  await title('운동 기록 상세')
  await title('중량 변경 승인 이력')
  const historyRows=await evaluate('document.querySelectorAll("#viewer [data-wd-review]").length')
  assert.ok(historyRows>0,'the approval sample populates the record detail')
  assert.equal(await evaluate('!!document.querySelector("#viewer [data-act=review-edit], #viewer [data-review-check]")'),false,'historical approvals are read-only')
  await reference('result')
  await title('운동 기록 요약')
  const editButton='#viewer button[data-act="review-edit"]'
  assert.equal(await evaluate('document.querySelectorAll("#viewer [data-wd-review]").length'),historyRows)
  for(const w of [320,375,390,430])await capture('approval-normal','html',w)
  await click('수정',editButton)
  await wait(()=>evaluate('document.querySelector("#viewer [data-act=review-edit]")?.textContent.trim()==="수정 완료"'),'summary approval edit mode')
  assert.equal(await evaluate('document.querySelectorAll("#viewer input[data-review-check]:checked").length'),historyRows)
  assert.equal(await evaluate('document.querySelectorAll("#viewer button[data-act^=review-weight-]:not(:disabled)").length'),historyRows)
  for(const w of [320,375,390,430])await capture('approval-edit','html',w)
  report.apiRequests=api;report.errors=errors;if(captureEvidence)await writeFile(resolve(root,'verification.json'),JSON.stringify(report,null,2))
 }catch(error){if(socket?.readyState===1)console.error((await body()).slice(0,1800));throw error}
 finally{
  if(socket?.readyState===1){try{await send('Browser.close')}catch{/* exited */}}
  if(browser?.exitCode===null)browser.kill()
  if(browser)await wait(()=>browser.exitCode!==null||browser.signalCode!==null,'browser exit')
  await vite.close();assert.equal(dirname(profile),root);await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100})
 }
})
