import assert from 'node:assert/strict'

export async function verifyFifthUi({go,title,click,set,evaluate,send,wait,width,capture,tab,body,report}){
 const byLabel=label=>label==='검색 목록 닫기'?evaluate('document.querySelector(".record-search input").dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))'):label==='검색 목록 열기'?evaluate('document.querySelector(".record-search input").click();document.querySelector(".record-search input").focus()'):evaluate('document.querySelector('+JSON.stringify('button[aria-label="'+label+'"]')+').click()')
 await go('/routine-preview?tab=history&review=approval');await title('운동 기록 요약')
 for(const w of [320,375,390,430]){
  await width(w,'react')
  const sizes=await evaluate('[...document.querySelectorAll(".approval-toolbar button:last-child,.approval-item > button")].map(b=>{const c=getComputedStyle(b);return [b.getBoundingClientRect().height,c.padding,c.fontSize,c.fontWeight,c.borderTopWidth,c.borderRadius]})')
  assert(sizes.length>1);for(const size of sizes)assert.deepEqual(size,sizes[0])
 }
 await click('홈으로 돌아가기');assert(await evaluate('!!document.querySelector("section[aria-label=홈]")'))
 for(const w of [320,375,390,430]){
  await width(w,'react')
  const icons=await evaluate('[...document.querySelectorAll("section[aria-label=홈] [class*=recordFacts] img,section[aria-label=홈] [class*=recordState]")].map(e=>({w:e.getBoundingClientRect().width,h:e.getBoundingClientRect().height,fit:e.tagName==="IMG"?getComputedStyle(e).objectFit:"contain"}))')
  assert(icons.length);for(const icon of icons){assert.equal(icon.w,18);assert.equal(icon.h,18);assert.equal(icon.fit,'contain')}
 }
 await tab('기록');await click('운동 현황 ›');await title('운동 현황')
 for(const w of [320,375,390,430]){
  await width(w,'react')
  const before=await evaluate('(()=>{const s=document.querySelector(".record-search"),input=s.querySelector("input"),select=s.querySelector(":is(select,button[aria-haspopup=listbox])"),b=s.querySelector(".search-disclosure"),r=b.getBoundingClientRect();return {input:input.getBoundingClientRect().width,scope:select.getBoundingClientRect().width,outer:!input.parentElement.parentElement.contains(b),size:[r.width,r.height],height:[input.getBoundingClientRect().height,select.getBoundingClientRect().height],top:[r.top,input.getBoundingClientRect().top],expanded:b.getAttribute("aria-expanded")}})()')
  assert(before.outer);assert.deepEqual(before.size,[42,42]);assert.deepEqual(before.height,[44,42]);assert.equal(before.top[0]+21,before.top[1]+22);assert.equal(before.expanded,'false');assert(before.scope>0)
  await capture('fifth-search-closed','react',w)
  const inputPoint=await evaluate(`(() => {
    const input = document.querySelector('.record-search input')
    input.scrollIntoView({ block: 'center', behavior: 'instant' })
    const rect = input.getBoundingClientRect()
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
  })()`)
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...inputPoint })
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...inputPoint })
  const after=await wait(() => evaluate(`(() => {
    const search = document.querySelector('.record-search')
    const input = search.querySelector('input')
    if (document.activeElement !== input) return false
    if (search.querySelector('button.search-disclosure').getAttribute('aria-expanded') !== 'true') return false
    const scope = search.querySelector(':is(select,button[aria-haspopup=listbox])').getBoundingClientRect()
    return scope.width === 0 ? input.getBoundingClientRect().width : false
  })()`), 'focused search opens its options')
  assert(after > before.input, 'focused search uses the space of the hidden scope picker')
  await capture('fifth-search-expanded','react',w);await byLabel('검색 목록 닫기')
  const position=await evaluate('(()=>{const b=document.querySelector(".search-disclosure");b.scrollIntoView({block:"center"});const r=b.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()')
  await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...position});await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...position})
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".search-disclosure")).outlineStyle'),'none')
  await byLabel('검색 목록 닫기')
 }
 for(const scope of ['all','exercise','group','muscle']){
  await set('.record-search select',scope)
  const selected=await wait(()=>evaluate(`(() => {
    const option = document.querySelector('.record-search:not([aria-busy="true"]) li > button:first-child:not(:disabled)')
    const name = option?.querySelector('strong')?.textContent
    if (!name) return false
    option.click()
    return name
  })()`),'actionable scope candidate '+scope)
  await wait(()=>evaluate(`document.querySelector('.record-search[data-search-state="SELECTED"] input')?.value === ${JSON.stringify(selected)}`),'selected filter '+scope)
  await byLabel('검색 목록 열기');await byLabel('검색 목록 닫기')
  assert.equal(await evaluate('document.querySelector(".record-search input").value'),selected)
  await byLabel('선택 해제')
 }
 await byLabel('달력 열기')
 await wait(() => evaluate('!!document.querySelector(".record-calendar-grid small[data-state=complete]")'), 'calendar publishes completed-day markers')
 const marks=await evaluate('[...document.querySelectorAll(".record-calendar-grid small[data-state=complete]")].map(e=>({text:e.querySelector("svg")?.dataset.glyph,color:getComputedStyle(e).color}))')
 assert(marks.length>0);assert(marks.every(m=>m.text==='check'&&m.color==='rgb(116, 166, 138)'))
 await byLabel('닫기');assert.doesNotMatch(await body(),/선택 기간 갱신 중/)
 await tab('기록');await click('주간 근육 계획 ›');await title('주간 근육 계획');await click('근육별')
 const planSwitch = label => 'button[role="switch"][aria-label="' + label + '"]'
 const includeZero = planSwitch('0세트 포함'), recommendGrowth = planSwitch('근성장 추천')
 const switchOn = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).getAttribute('aria-checked') === 'true'`)
 const restoreZeroOff = !await switchOn(includeZero), restoreRecommendationsOff = !await switchOn(recommendGrowth)
 if (restoreZeroOff) await click('0세트 포함', includeZero)
 if (restoreRecommendationsOff) await click('근성장 추천', recommendGrowth)
 await click('기본 성장')
 for(const w of [320,375,390,430]){
  await width(w,'react')
  const gauges=await evaluate('[...document.querySelectorAll(".analysis-row")].map(e=>{const track=e.querySelector(".record-gauge-track"),fill=track.querySelector(".record-gauge-fill"),guide=e.querySelector(".record-gauge-guide"),r=track.getBoundingClientRect();return {value:Number(e.querySelector(".record-chart li").textContent.split(": ")[1].split("세트")[0]),track:r.width,fill:fill.getBoundingClientRect().width,height:r.height,radius:getComputedStyle(track).borderRadius,fillRadius:getComputedStyle(fill).borderRadius,guide:guide.querySelector("svg")?.dataset.glyph,left:guide.getBoundingClientRect().x+guide.getBoundingClientRect().width/2-r.x}})')
  assert(gauges.length>=12);assert(gauges.some(g=>g.value===0));assert(gauges.some(g=>g.value>0))
  for(const g of gauges){assert(g.track>0);assert.equal(g.height,8);assert.equal(g.radius,'4px');assert.equal(g.fillRadius,'4px');assert.equal(g.guide,'guide');assert(Math.abs(g.left-g.track/3)<1);g.value===0?assert.equal(g.fill,0):assert(g.fill>0)}
  await capture('fifth-plan-gauges','react',w)
 }
 if (restoreZeroOff) await click('0세트 포함', includeZero)
 if (restoreRecommendationsOff) await click('근성장 추천', recommendGrowth)
 await tab('기록');await click('성장 추적 ›');await title('성장 추적');await evaluate('document.querySelector(".record-search li button").click()')
 for(const w of [320,375,390,430]){
  await width(w,'react');const size=await evaluate('(()=>{const input=document.querySelector(".record-search input");return{height:input.getBoundingClientRect().height,value:input.value,extra:!!document.querySelector(".search-selected")}})()');assert.equal(size.height,44);assert(size.value);assert.equal(size.extra,false);await capture('fifth-growth-selection','react',w)
 }
 report.interactions.push('fifth UI: external 42px search, scope collapse/input expansion, all scopes/filter retention, trusted pointer focus, compact selection, identical review buttons, home CTA, green calendar checks, rounded 0/nonzero tracks and guide positions at 320/375/390/430')
}
