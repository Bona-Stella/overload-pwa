import React from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { ClosedWorkout } from '../../src/features/workout-online/ClosedWorkout.tsx'
import { scope, session, OTHER, SESSION_EXERCISE } from './workout-online-data.mjs'
import '../../src/index.css'

const noop = () => {}
const root = createRoot(document.querySelector('#root'), { onUncaughtError: e => checks.push({ name: 'React render', error: e.stack }) })
const checks = [], measurements = {}
const check = (name, actual, expected) => checks.push({ name, actual, expected })
const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
async function until(test) {
  for (let i = 0; i < 100; i++) {
    if (test()) return
    await frame()
  }
  throw Error('Timed out waiting for ' + test)
}
const visible = el => !!el?.checkVisibility()
const article = () => document.querySelector('article')
const skeleton = () => visible(document.querySelector('[data-loading-skeleton="detail"]'))
const heading = () => article()?.querySelector('h2[title]')
const button = label => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === label)
const menu = () => document.querySelector('[aria-label="운동 기록 메뉴"]')
const close = () => flushSync(() => root.render(null))

function sample(name, overrides) {
  const server = session({ status: 'FINISHED', version: '2', closedAt: '2026-10-31T12:30:00Z', endedAt: '2026-10-31T12:30:00Z', ...overrides })
  server.initialPlan.routineName = name
  server.snapshot.state.performedSets = [{ id: OTHER, sessionExerciseId: SESSION_EXERCISE, weightContext: { kind: 'INITIAL_APPROVED', requestId: null }, manufacturerId: null, loadType: 'PLATE', ordinal: 1, reps: 7, weightKg: '60', completedAt: server.endedAt }]
  return server
}
const historyFor = s => ({ userId: s.userId, dataGeneration: s.dataGeneration, sessionId: s.id, version: s.version, events: [] })
const reviewFor = s => ({ ...historyFor(s), frozen: null, current: [], approvals: [], routineVersion: null })

function fixture(server, cached = server) {
  const cache = new Map()
  if (cached) cache.set(server.id, { server: cached, changes: historyFor(cached) })
  const calls = { detail: [], changes: [], weightReview: [] }
  const api = Object.fromEntries(Object.entries(calls).map(([name, requests]) => [name, (_scope, id, signal) => {
    const gate = Promise.withResolvers()
    requests.push({ ...gate, id, signal })
    return gate.promise
  }]))
  const persistence = {
    store: { deviceId: async () => server.editorDeviceId, closedWrite: async () => null, saveSession: async () => {} },
    acquire: async () => ({ held: () => true, release: noop }),
  }
  const props = { scope: { userId: server.userId, dataGeneration: server.dataGeneration }, api, persistence, cache, recordId: server.id,
    session: null, accountReady: true, authorized: () => true, onServer: noop, onRoutineApproved: noop, getListVersion: () => server.version }
  const render = extra => flushSync(() => root.render(<ClosedWorkout key={[server.userId, server.dataGeneration, server.id].join(':')} {...props} {...extra}/>))
  const detail = (value = server) => {
    calls.detail.at(-1).resolve(structuredClone(value))
    calls.changes.at(-1).resolve(historyFor(value))
  }
  return { calls, cache, props, render, detail, server, persistence }
}
function measure() {
  const el = article(), rect = heading()?.getBoundingClientRect()
  return { dom: !!el, visible: visible(el), hidden: !!el?.closest('[hidden]'), skeleton: skeleton(),
    text: heading()?.textContent, value: el?.textContent.includes('60kg × 7회'), top: rect?.top, scroll: scrollY }
}
async function cachedReentry() {
  const f = fixture(sample('캐시 A'), null)
  f.render()
  await until(() => f.calls.detail.length)
  f.detail()
  await until(() => f.calls.weightReview.length)
  f.calls.weightReview[0].resolve(reviewFor(f.server))
  await until(() => visible(article()) && f.cache.has(f.server.id))
  close()
  for (const calls of Object.values(f.calls)) calls.length = 0
  f.render()
  check('T01 first committed frame shows the cached destination', [visible(article()), skeleton()], [true,false])
  await until(() => f.calls.detail.length && f.calls.weightReview.length)
  const node = article(), first = measure()
  measurements.delayed = first
  check('T01 cached body is visible during required reads', [first.dom, first.visible, first.hidden, first.skeleton, first.value], [true,true,false,false,true])
  f.detail()
  await frame()
  if (visible(menu())) {
    menu().click()
    await until(() => button('기록 정정'))
    check('T05 corrections and deletion wait for review', [button('기록 정정').disabled,button('기록 전체 삭제').disabled], [true,true])
    menu().click()
  }
  const intermediate = measure()
  check('T05 pending review keeps values visible without fabricated history', [intermediate.visible, intermediate.value, document.body.innerText.includes('중량 변경 승인 이력')], [true,true,false])
  f.calls.weightReview[0].resolve(reviewFor(f.server))
  await until(() => visible(menu()))
  await frame()
  const last = measure()
  measurements.settled = last
  measurements.calls = Object.fromEntries(Object.entries(f.calls).map(([k,v]) => [k,v.length]))
  check('T02 identical response preserves body, heading position and scroll', [article()===node,last.visible,last.skeleton,last.top,last.scroll], [true,true,false,first.top,first.scroll])
  check('T02 required reads', measurements.calls, { detail:1,changes:1,weightReview:1 })
  menu().click()
  await until(() => button('기록 정정'))
  check('T05 correction unlocks after verification', button('기록 정정').disabled, false)
  close()
}

async function approvalHistoryReentry() {
  const f = fixture(sample('승인 이력이 있는 기록'), null)
  const saved = { ...reviewFor(f.server), approvals:[{ id:OTHER, sessionExerciseId:SESSION_EXERCISE,
    previousWeightKg:'50', nextWeightKg:'60', source:'WORKOUT', occurredAt:f.server.closedAt }] }
  f.render()
  await until(() => f.calls.detail.length)
  f.detail()
  await until(() => f.calls.weightReview.length)
  f.calls.weightReview[0].resolve(saved)
  await until(() => visible(article()))
  close()
  f.render()
  await until(() => f.calls.weightReview.length===2 && f.calls.detail.length===2)
  const performed = () => [...article().querySelectorAll('strong')].find(el => el.textContent === '60kg × 7회')
  const row = performed()
  check('T02 verified approval history is present on reentry', document.body.innerText.includes('중량 변경 승인 이력'), true)
  scrollTo(0,80)
  await frame()
  const position = () => [scrollY, row.getBoundingClientRect().top,article().getBoundingClientRect().height]
  const before = position()
  const transitions = []
  const observer = new MutationObserver(records => {
    for (const r of records) {
      if (r.type === 'attributes' && r.target.contains(row)) transitions.push('visibility')
      for (const n of [...r.addedNodes,...r.removedNodes]) {
        if (n.nodeType===1 && (n.contains(row) || n.matches('[data-loading-skeleton]') || n.querySelector('[data-loading-skeleton]'))) transitions.push('replacement')
      }
    }
  })
  observer.observe(document.querySelector('#root'), {subtree:true,childList:true,attributes:true,attributeFilter:['hidden']})
  f.detail()
  await frame()
  f.calls.weightReview[1].resolve(structuredClone(saved))
  await frame()
  await frame()
  observer.disconnect()
  const after = position()
  measurements.approvalHistory = { before, after, transitions }
  check('T02 same approvals retain scroll, performed row, full height and DOM visibility', [before[0]>0,row===performed(),after,transitions], [true,true,before,[]])
  close()
  scrollTo(0,0)
}

async function newerReview() {
  const f = fixture(sample('이전 버전'))
  const next = sample('최신 버전', { version:'3' })
  f.render()
  await until(() => f.calls.detail.length && f.calls.weightReview.length)
  f.calls.weightReview[0].resolve(reviewFor(next))
  await until(() => !visible(article()))
  check('T04 newer review invalidates old cache while detail is in flight', f.cache.size, 0)
  f.detail(next)
  await until(() => f.calls.weightReview.length===2)
  check('T04 changed version waits for its matching review', visible(article()), false)
  f.calls.weightReview[1].resolve(reviewFor(next))
  await until(() => visible(article()) && heading()?.textContent === '최신 버전')
  check('T04 current detail and review reconcile without duplicate detail GET', f.calls.detail.length, 1)
  close()
}

async function noAuthority() {
  const f = fixture(sample('권한이 없는 기록'))
  f.render({ authorized: () => false })
  await frame()
  check('T09 cached record requires active route and account authority', [article(),f.calls.weightReview.length,f.calls.detail.length], [null,0,0])
  close()
}

async function coldOrInvalid(label, invalidate) {
  const f = fixture(sample('현재 기록'), sample('이전 기록'))
  invalidate(f)
  f.render()
  await until(() => f.calls.detail.length)
  check(label + ' excludes stale DOM while loading', [skeleton(), article(), f.calls.weightReview.length], [true,null,0])
  f.detail()
  await until(() => f.calls.weightReview.length)
  check(label + ' waits for the first complete read', [skeleton(), visible(article())], [true,false])
  f.calls.weightReview[0].resolve(reviewFor(f.server))
  await until(() => visible(article()))
  check(label + ' opens current record', heading().textContent, '현재 기록')
  close()
}

async function failedRead() {
  const f = fixture(sample('다시 확인할 기록'))
  f.render()
  await until(() => f.calls.detail.length && f.calls.weightReview.length)
  const node = article()
  f.calls.weightReview[0].resolve(reviewFor(f.server))
  f.calls.detail[0].reject(new TypeError('offline'))
  f.calls.changes[0].resolve(historyFor(f.server))
  await until(() => visible(button('새로고침')) && !button('새로고침').disabled)
  menu().click()
  await until(() => button('기록 정정'))
  check('T06 ordinary failure keeps body, retry and write lock', [article()===node, visible(node), skeleton(), button('기록 정정').disabled], [true,true,false,true])
  menu().click()
  button('새로고침').click()
  await until(() => f.calls.detail.length===2)
  check('T06 retry preserves visible body', [visible(node), skeleton()], [true,false])
  const changed = sample('재조회한 기록', {version:'3'})
  f.detail(changed)
  await until(() => f.calls.weightReview.length===2)
  f.calls.weightReview[1].resolve(reviewFor(changed))
  await until(() => heading()?.textContent === '재조회한 기록' && !button('새로고침'))
  menu().click()
  await until(() => button('기록 정정') && !button('기록 정정').disabled)
  check('T06 recovered read updates data in place', [article()===node,f.cache.get(changed.id)?.server.version], [true,'3'])
  close()
}

async function denied(source, reason) {
  const f = fixture(sample('보호된 기록'))
  f.render()
  await until(() => f.calls.detail.length && f.calls.weightReview.length)
  f.calls[source][0].reject(reason)
  await until(() => !article() && button('다시 시도'))
  for (const [name,calls] of Object.entries(f.calls)) {
    calls[0].resolve(name==='detail' ? f.server : name==='changes' ? historyFor(f.server) : reviewFor(f.server))
  }
  await frame()
  check('T07 ' + source + ' ' + (reason.code ?? reason.status) + ' evicts cache and bars late responses',
    [article(), menu(), f.cache.size, visible(button('다시 시도'))], [null,null,0,true])
  close()
}

async function deletedRead() {
  const f = fixture(sample('삭제 전 기록'))
  f.render()
  await until(() => f.calls.detail.length)
  f.detail({ ...f.server, version:'3', deletedAt:f.server.closedAt })
  await until(() => document.body.innerText.includes('삭제된 운동이에요.'))
  check('T07 confirmed soft deletion hides the old body and evicts cache', [article(),menu(),f.cache.size], [null,null,0])
  close()
}

async function lateResponse(label, change) {
  const a = fixture(sample('기록 A'))
  let observed = 0
  a.render({ onServer: () => observed++ })
  await until(() => a.calls.detail.length && a.calls.weightReview.length)
  const b = fixture(sample('기록 B', change))
  b.render()
  check(label + ' first frame is B', heading()?.textContent, '기록 B')
  await until(() => b.calls.detail.length)
  const signals = Object.values(a.calls).map(calls => calls[0].signal.aborted)
  a.detail()
  a.calls.weightReview[0].resolve(reviewFor(a.server))
  await frame()
  check(label + ' late A reads cannot reach B', [signals,observed,heading()?.textContent,visible(article())], [[true,true,true],0,'기록 B',true])
  close()
}

async function draftAndPending() {
  const f = fixture(sample('정정 중인 기록'))
  let pending = null, submitted = null
  const ack = Promise.withResolvers()
  f.props.api.records = async (_scope,_id,body) => { submitted = structuredClone(body); return ack.promise }
  f.persistence.store.closedWrite = async () => pending
  f.persistence.store.saveClosedWrite = async next => { pending = structuredClone(next) }
  f.render()
  await until(() => f.calls.detail.length && f.calls.weightReview.length)
  f.detail()
  f.calls.weightReview[0].resolve(reviewFor(f.server))
  menu().click()
  await until(() => button('기록 정정') && !button('기록 정정').disabled)
  button('기록 정정').click()
  const edit = () => document.querySelector('[aria-label="벤치프레스 1세트 정정"]')
  await until(edit)
  edit().click()
  const increment = () => document.querySelector('[aria-label="실제 반복 횟수 증가"]')
  await until(increment)
  increment().click()
  await until(() => button('변경사항 저장') && !button('변경사항 저장').disabled)
  const unload = () => !window.dispatchEvent(new Event('beforeunload', { cancelable:true }))
  check('T10 dirty draft protects leaving and keeps input local', [unload(),submitted], [true,null])
  button('변경사항 저장').click()
  await until(() => submitted)
  check('T10 pending write freezes one exact correction', [pending.status,submitted.setCorrections[0].reps,button('변경사항 저장').disabled,unload()], ['PENDING',8,true,true])
  ack.reject(new TypeError('response lost'))
  await until(() => f.calls.detail.length===2)
  f.detail()
  await until(() => button('저장 결과 확인'))
  check('T10 revalidation preserves the draft and unconfirmed write', [pending.status, button('변경사항 저장').disabled, unload(),article().textContent.includes('60kg × 8회')], ['PENDING',true,true,true])
  close()
}

async function finishSummary() {
  const f = fixture(sample('종료 요약'))
  const settled = []
  f.render({ session:f.server, summary:true, onSettled: value => settled.push(value) })
  await until(() => f.calls.changes.length)
  check('T11 cached detail cannot settle a FINISH summary', [visible(article()),settled.length], [false,0])
  f.calls.changes[0].resolve(historyFor(f.server))
  await until(() => f.calls.weightReview.length)
  check('T11 confirmed server still waits for weight review', [visible(article()),settled.length], [false,0])
  f.calls.weightReview[0].resolve(reviewFor(f.server))
  await until(() => visible(article()) && settled.length)
  check('T11 hands prepared summary to caller once', [settled,document.body.innerText.includes('운동 기록 요약'),f.calls.detail.length], [[true],true,0])
  close()
}

const scenarios = [
  cachedReentry,
  approvalHistoryReentry,
  newerReview,
  noAuthority,
  () => coldOrInvalid('T03 no cache', f => f.cache.clear()),
  () => coldOrInvalid('T04 stale list version', f => { f.cache.get(f.server.id).server.version='1' }),
  () => coldOrInvalid('T04 history reentry without a list row', f => { f.props.getListVersion=() => undefined }),
  () => coldOrInvalid('T04 mismatched history', f => { f.cache.get(f.server.id).changes.version='1' }),
  failedRead,
  () => denied('detail', {status:401}),
  () => denied('changes', {status:403}),
  () => denied('weightReview', {status:403}),
  () => denied('detail', {status:404}),
  () => denied('detail', {code:'RESPONSE_INVALID'}),
  deletedRead,
  () => lateResponse('T08 other record', { id:OTHER }),
  () => lateResponse('T09 other account', { userId:OTHER }),
  () => lateResponse('T09 new generation', { dataGeneration:'12' }),
  () => coldOrInvalid('T09 foreign cache', f => { f.cache.get(f.server.id).server.userId=OTHER }),
  draftAndPending,
  finishSummary,
]
for (const run of scenarios) {
  try { await run() }
  catch (error) { checks.push({ name:run.name || String(run), error:error.stack }) }
  finally { close() }
}
await fetch('/result', {method:'POST', body:JSON.stringify({ checks, measurements })})
