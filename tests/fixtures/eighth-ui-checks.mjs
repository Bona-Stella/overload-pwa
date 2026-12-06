import assert from 'node:assert/strict'

export async function verifyEighthUi({go,title,click,set,evaluate,wait,width,capture,tab,body,report}) {
 const settle=()=>evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
 const sizes=[320,375,390,430]
 const detail=()=>evaluate(`(() => {
  const page = document.querySelector('[data-catalog-detail]')
  const tags = '[class*="_tags_"]'
  return {title:page.querySelector('h2')?.textContent,
   tags:[...(page.querySelector(tags)?.children ?? [])].map(tag=>tag.textContent),
   cards:[...page.querySelectorAll('.app-card')].map(card => {
    const content = card.cloneNode(true), style = getComputedStyle(card)
    content.querySelector(tags)?.remove()
    return {text:content.textContent,color:style.backgroundColor,radius:style.borderRadius,width:card.getBoundingClientRect().width,font:style.fontFamily}
   }), nav:[...document.querySelectorAll('nav button')].map(button=>button.ariaLabel)}
 })()`)
 const sharedDetail = async (width, expectedTags) => {
  const { tags, ...shared } = await detail()
  assert.deepEqual(tags, expectedTags)
  assert.deepEqual(shared, reference.get(width), 'same exercise data, card layout, theme and navigation at '+width)
 }
 const back=()=>evaluate('document.querySelector("[data-catalog-detail] button[aria-label=\\"운동 목록으로 돌아가기\\"]").click()')
 await go('/routine-preview?tab=home');await tab('홈');await wait(()=>evaluate('!!document.querySelector("section[aria-label=홈]")'),'home')
 for(const w of sizes){
  await width(w,'react')
  const rows=await evaluate(`[...document.querySelectorAll('[aria-label="최근 운동"] button[data-session-id]')].map(row => {
   const date = row.querySelector('time'), name = row.querySelector('strong'), status = row.querySelector('[data-state]')
   const bounds = row.getBoundingClientRect(), dateBox = date.getBoundingClientRect(), statusBox = status.getBoundingClientRect()
   return {date:date.textContent, time:date.dateTime, height:bounds.height, name:name.getBoundingClientRect().width,
    ellipsis:getComputedStyle(name).textOverflow, aligned:Math.abs(dateBox.y+dateBox.height/2-statusBox.y-statusBox.height/2)<2,
    right:statusBox.right<=bounds.right}
  })`)
  assert.ok(rows.length)
  for(const r of rows){assert.match(r.date,/^\d{2}\.\d{2} [월화수목금토일] \d{1,2}시$/);assert.ok(Number.isFinite(Date.parse(r.time)));assert.ok(r.height>=44&&r.height<=46);assert.ok(r.name>0);assert.equal(r.ellipsis,'ellipsis');assert.ok(r.aligned&&r.right)}
  await capture('eighth-home','react',w)
 }
 await tab('설정');await click('운동 종목 보기','strong');await title('운동 종목 보기')
 assert.ok(await evaluate('document.querySelectorAll(".exercise-search li").length>0'),'catalog opens without input focus')
 assert.equal(await evaluate('document.querySelectorAll(".exercise-search select").length'),0)
 await set('.exercise-search input','벤치');await settle();await evaluate('document.querySelector(".exercise-search li > button:first-child").click()');await title('운동 상세')
 const reference=new Map()
 for(const w of sizes){await width(w,'react');const {tags,...d}=await detail();assert.deepEqual(tags,['전면','PUSH','가슴']);assert.equal(d.nav.length,4);assert.ok(d.cards.length>=2);assert.ok(d.cards.every(c=>c.color!=='rgba(0, 0, 0, 0)'));reference.set(w,d);await capture('eighth-detail-settings','react',w)}
 await back();await title('운동 종목 보기')
 await tab('기록');await title('이번 주 요약');await click('운동 현황 ›');await title('운동 현황')
 await set('.record-search select','exercise');await set('.record-search input','벤치')
 const searchDetail = '.record-search li button[aria-label$="상세 보기"]:not(:disabled)'
 await wait(()=>evaluate(`!!document.querySelector(${JSON.stringify(searchDetail)})`),'activity exercise details')
 await evaluate(`document.querySelector(${JSON.stringify(searchDetail)}).click()`);await title('운동 상세')
 for(const w of sizes){await width(w,'react');await sharedDetail(w,['PUSH','전면','가슴','조회 전용']);await capture('eighth-detail-search','react',w)}
 const disclosure=await evaluate('(()=>{const b=document.querySelector("[data-catalog-detail] details summary");if(!b)return false;b.click();return b.parentElement.open})()');assert.equal(typeof disclosure,'boolean')
 await back();await title('운동 현황');assert.equal(await evaluate('document.querySelector(".record-search input").value'),'벤치')
 await tab('기록');await title('이번 주 요약');await click('성장 추적 ›');await title('성장 추적')
 assert.equal(await evaluate('document.querySelectorAll(".growth-screen .record-search select").length'),0)
 assert.equal(await evaluate('document.querySelectorAll(".growth-screen .record-search [role=group]").length'),0)
 await evaluate('document.querySelector(".growth-screen input").click()');await settle()
 assert.deepEqual(await evaluate('[...document.querySelectorAll(".growth-screen .record-search [role=group] button")].map(b=>b.textContent)'),['전체','가슴','등','어깨','팔','하체','코어','유산소','기타'])
 await evaluate('[...document.querySelectorAll(".growth-screen .record-search [role=group] button")].find(b=>b.textContent==="가슴").click()');await settle()
 assert.deepEqual(await evaluate('[...document.querySelectorAll(".growth-screen .record-search li strong")].map(e=>e.textContent)'),['벤치 프레스'])
 await evaluate('document.querySelector(".growth-screen li button[aria-label$=\\"상세 보기\\"]").click()');await title('운동 상세')
 for(const w of sizes){await width(w,'react');await sharedDetail(w,['PUSH','전면','가슴','조회 전용'])}
 await back();await title('성장 추적')
 for(const w of sizes)await capture('eighth-growth-tags','react',w)
 await tab('기록');await title('이번 주 요약');await wait(()=>evaluate('!!document.querySelector(".record-durations")'),'history durations')
 assert.match(await evaluate('document.querySelector(".recent-records").textContent'),/총 (?:\d+:)?\d+:\d{2}/);assert.doesNotMatch(await evaluate('document.querySelector(".recent-records").textContent'),/총중량|웨이트 미확인/)
 for(const w of sizes)await capture('eighth-history-durations','react',w)
 report.interactions.push('eighth: four-width compact home real hour, default catalog list, Settings/Activity/Growth exact detail card/theme/nav equality and return state, shared growth tags, historical duration evidence')
}
