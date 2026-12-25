import { chooseDropdown, dropdownOptions } from './fixtures/dropdown-driver.mjs'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spawn } from 'node:child_process'
import { chromeExecutable } from './fixtures/chrome-executable.mjs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve, relative, isAbsolute } from 'node:path'
import { createReviewFixtureServer } from './fixtures/review-server.mjs'

test('real React reconciliation respects workout, settings, account, generation and late-response boundaries', { timeout: 60000 }, t => workspaceBoundary(t))

test('IndexedDB restores a sealed deload without accepting different session ownership', { timeout: 60000 }, t => workspaceBoundary(t, 'indexeddb'))

test('an automatic close explains why this device returned to HOME', { timeout: 60000 }, t => workspaceBoundary(t, 'auto-close'))

test('automatic start waits, pauses, extends and starts only a prepared weight exercise', { timeout: 60000 }, t => workspaceBoundary(t, 'auto-start'))

test('the device switch hides weight advice only while a workout is active', { timeout: 60000 }, t => workspaceBoundary(t, 'weight-guide'))

async function workspaceBoundary(t, scenario) {
  const indexedDBOnly = scenario === 'indexeddb'
  // Chromium adds nested CacheStorage paths under the profile, so keep it independent of checkout depth.
  const directory = resolve(tmpdir())
  const profile = await mkdtemp(resolve(directory, 'overload-workspace-'))
  const stub = `import {createElement, useEffect, useState} from 'react';
    import {HomePanel as LiveHomePanel} from '/src/features/home/HomePanel.tsx';
    import {StatisticsApi as LiveStatisticsApi} from '/src/features/statistics/api.ts';
    import {WorkoutSummary} from '/src/features/workout-flow/WorkoutSummary.tsx';
    import {ClosedWorkout as LiveClosedWorkout} from '/src/features/workout-online/ClosedWorkout.tsx';
    import {SavedWeightReview} from '/src/features/workout-online/SavedWeightReview.tsx';
    import {summaryData} from '/src/features/workout-online/summary-data.ts';
    import {previewClosedPage} from '/tests/fixtures/review/closed-records.ts';
    import {dateInZone} from '/src/features/home/model.ts';
    export {offlineStore} from '/src/features/workout-local/offline.ts';
    export {WorkoutApiError} from '/src/features/workout-online/api.ts';
    const reviewApi = {weightReview: (...args) => window.boundaryWeightReview(...args)};
    export class WorkoutApi {
      cardioChoices=async()=>[];closed=async (scope,query)=>{
        const zone=Intl.DateTimeFormat().resolvedOptions().timeZone;
        return previewClosedPage(scope,new URLSearchParams(Object.entries(query).filter(([,value])=>value!==undefined)),
          dateInZone(new Date(),zone),zone,window.recordScenario?[window.recordScenario]:[]);
      };detail=async()=>window.recordScenario;
      weeklyMusclePlan=(...args)=>window.graphBoundary.plan(...args);
      routine=(...args)=>window.graphBoundary.routine(...args);exerciseDetail=(...args)=>window.graphBoundary.exerciseDetail(...args);
      publicCatalog=async()=>[];
    };
    export class WorkoutOnlineController {
      getSnapshot=()=>window.boundaryState;
      subscribe=listener=>{ const scenario=window.startScenario; scenario?.listeners.add(listener); return ()=>scenario?.listeners.delete(listener); };
      connect=()=>()=>{}; invalidateScope=()=>{}; select=async()=>{}; refreshWorkoutSettings=async()=>{};
      observeSession=()=>{}; showDetail=async()=>window.handoffRead ? window.handoffRead() : window.boundaryState.detail;
      start=()=>new Promise(resolve=>{
        const scenario=window.startScenario;
        scenario.posts++;
        scenario.commit=()=>{
          window.boundaryState={...window.boundaryState,active:scenario.session,detail:scenario.session,copySaved:true};
          scenario.listeners.forEach(fn=>fn()); resolve();
        };
      });
    }
    export class StatisticsApi {
      live=new LiveStatisticsApi({workoutRequest:(...args)=>window.overviewProbe.request(...args)});
      overview=(scope,period,signal,revision,sessionScope)=>window.overviewProbe
        ? this.live.overview(scope,period,signal,window.overviewProbe.independent?undefined:revision,sessionScope)
        : window.boundaryOverview(scope,period,signal);
      get growth(){return window.graphBoundary?.growth}
    }
    export function useTrainingSchedule(){return {loading:false,canWrite:!!window.startScenario,schedule:window.overviewProbe?.schedule??window.graphBoundary?.schedule,refresh:()=>{}}};
    export const PresetAssignmentEditor=()=>null,WorkoutHistory=()=>null;
    export const HomeStartup=()=>createElement('section',{'aria-label':'홈'});
    export const HomePanel=props=>window.overviewProbe ? createElement(LiveHomePanel,props) : stubHome(props);
    const stubHome=({active,onStart,onResume,onOpen,action})=>createElement('section',{'aria-label':'홈'},window.startScenario &&
      createElement('button',{disabled:!!action,onClick:()=>active?onResume():onStart(window.startScenario.routine)},active?'운동 이어가기':'운동 시작'),
      window.recordScenario && createElement('div',{style:{minHeight:'200vh'}},
        createElement('button',{id:'test-home-record',onClick:()=>onOpen(window.recordScenario.id)},'최근 운동')));
    export function LocalWorkoutScreen({server,onOpened,visible,sync}) {
      const [opened,setOpened]=useState(!window.startScenario);
      useEffect(()=>{
        window.commitBoundaryFinish=result=>sync.onServer(result,{originalCombinationChanged:false});
        return ()=>{window.commitBoundaryFinish=null};
      },[sync]);
      useEffect(()=>{ if(window.startScenario) window.startScenario.open=()=>{
        setOpened(true);
        onOpened?.(server);
      }; },[server,onOpened]);
      return createElement('section',{hidden:!visible,'data-boundary-editor':true,style:{minHeight:'200vh'}},opened?createElement('button',null,'준비운동 완료'):
        createElement('div',{'data-loading-skeleton':'workout'}));
    }
    export function ClosedWorkout(props) {
      if (window.recordCacheProbe) return createElement(LiveClosedWorkout, {...props, ...window.recordCacheProbe});
      return createElement(BoundarySummary, props);
    }
    function BoundarySummary({session = window.recordScenario, summary, onBack, onSettled}) {
      const [loaded, setLoaded] = useState(false);
      const [reviewAttempt, setReviewAttempt] = useState(0);
      return createElement('section', {'data-boundary-summary': String(summary), style: {minHeight: '200vh'}}, loaded
        ? createElement(WorkoutSummary, {...summaryData(session ?? window.recordScenario), manufacturers: [], detail: !summary, onBack,
          reviewContent: createElement('div', {'data-boundary-review': true}, createElement(SavedWeightReview, {
            key: reviewAttempt, api: reviewApi, session: session ?? window.recordScenario, readOnly: !summary, disabled: false, authorized: () => true, onReadSettled: () => onSettled?.(true)}))},
          createElement('button', {id: 'test-reopen-weight-review', onClick: () => setReviewAttempt(n => n + 1)}, '검토 다시 열기'))
        : createElement('button', {id: 'test-load-finished-record', onClick: () => setLoaded(true)}, '종료 기록 로드'));
    }
    export const offlineAccess={scope:async()=>{},source:async()=>null};`
  const replaced = new Set(['./api.ts', './controller.ts', '../statistics/api.ts', './useTrainingSchedule.ts', '../statistics/WeeklySchedulePanel.tsx', '../workout-local/LocalWorkoutScreen.tsx', './ClosedWorkout.tsx', '../workout-local/offline.ts', '../home/HomePanel.tsx'])
  const server = await createReviewFixtureServer('/tests/fixtures/workspace-entry.jsx', {
    extraHtml: ['tests/fixtures/standard-catalog.html'],
    plugins: [{ name: 'workspace-component-only', enforce: 'pre',
    resolveId(id, importer) { if (importer?.endsWith('/WorkoutWorkspace.tsx') && replaced.has(id)) return '\0workspace-boundary-stub' },
    load(id) { if (id === '\0workspace-boundary-stub') return stub },
    }],
  })
  let browser, ws, next = 0
  const pending = new Map()
  const browserErrors = []
  const wait = async fn => { const until = Date.now() + 12000; while (Date.now() < until) { const r = await fn(); if (r) return r; await new Promise(r => setTimeout(r, 30)) } throw Error('Component DOM transition timeout') }
  const send = (method, params = {}) => new Promise((resolve, reject) => { const id = ++next; pending.set(id, { method, resolve, reject }); ws.send(JSON.stringify({ id, method, params })) })
  const evaluate = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? 'Component error'); return r.result.value }
  const navigate = async url => {
    const response = await send('Page.navigate', { url })
    assert.ok(!response.errorText, response.errorText)
    // A successful Page.navigate can precede creation of the new renderer execution context.
    await wait(async () => {
      try {
        return await evaluate(`location.href === ${JSON.stringify(url)} && document.readyState !== 'loading'`)
      } catch (error) {
        if (/Inspected target navigated or closed|Execution context was destroyed|Cannot find context with specified id/.test(error.message)) return false
        throw error
      }
    })
  }
  const accessible = async (role, name) => (await send('Accessibility.getFullAXTree')).nodes.some(node =>
    !node.ignored && node.role?.value === role && node.name?.value === name)
  const count = () => evaluate('document.querySelectorAll(".statistics").length')
  const activity = async () => {
    await evaluate("[...document.querySelectorAll('[aria-label=\"운동 분석 메뉴\"] button')].find(b=>b.getAttribute('aria-label')==='운동 현황')?.click()")
  }
  const render = async (owner = 'A', generation = '0', active = false) => { await evaluate(`window.renderBoundary(${JSON.stringify(owner)},${JSON.stringify(generation)},${active})`); await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))'); await activity() }
  try {
    await server.listen()
    const origin = `http://127.0.0.1:${server.httpServer.address().port}`
    browser = spawn(chromeExecutable(), ['--headless', '--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--user-data-dir=' + profile, 'about:blank'], { windowsHide: true, stdio: 'ignore' })
    const port = await wait(async () => { try { return Number((await readFile(resolve(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]) } catch { return false } })
    const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(t => t.type === 'page')
    ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
    ws.onmessage = e => { const m = JSON.parse(e.data), p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.reject(Error(p.method + ': ' + m.error.message)) : p.resolve(m.result) }
      if (m.method === 'Runtime.exceptionThrown') browserErrors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
    }
    ws.onclose = () => { for (const p of pending.values()) p.reject(Error('Browser closed')); pending.clear() }
    await send('Runtime.enable'); await send('Page.enable'); await navigate(origin + '/boundary' + (indexedDBOnly ? '?indexeddb' : ''))
    if (indexedDBOnly) {
      await wait(() => evaluate("document.title === 'IndexedDB test'"))
      const result = await evaluate(`(async () => {
        const [{ WorkoutStore }, { OfflineAccess }, { applyLocalChange, editDraft, completeSet },
          { rememberWorkoutGeneration }, { deloadSession, session, SESSION_EXERCISE }] = await window.loadBoundaryModules()
        const writer = new WorkoutStore()
        const device = await writer.deviceId(true)
        const scope = { userId: crypto.randomUUID(), dataGeneration: '1' }
        const server = deloadSession({ ...scope, editorDeviceId: device })
        await writer.saveSession(scope, server)
        const local = await writer.openLocal(server, () => true)
        const edited = applyLocalChange(local, draft => {
          editDraft(draft, SESSION_EXERCISE, 1, { reps: '8' })
          completeSet(draft, SESSION_EXERCISE, 1, Date.parse(server.startedAt) + 1000)
        })
        await writer.saveLocal(edited, local.editVersion, () => true)
        const access = new OfflineAccess(writer)
        await access.identity(scope.userId)
        access.scope(scope)
        await access.grant(edited, () => true)
        await writer.close()
        const reader = new WorkoutStore()
        const restored = await new OfflineAccess(reader).source()
        const sameIdGeneral = session({ ...scope, id: server.id, editorDeviceId: device, version: '2' })
        const conflictingSaved = await reader.saveSession(scope, sameIdGeneral)
        const stillLocal = await reader.readLocal(edited)
        const recovery = { ...scope, dataGeneration: '2', resetGeneration: '0' }
        rememberWorkoutGeneration(recovery)
        await reader.discardEarlierGenerations(recovery)
        const preservedAfterRestore = (await reader.readLocal(edited))?.localRevision === edited.localRevision
        const retired = await new OfflineAccess(reader).source()
        const retiredWriteBlocked = await reader.saveSession(scope, server).then(() => false, error => error.name === 'LocalWriteBlocked')
        await reader.close()
        return {
          preservedAfterRestore,
          routineId: restored?.server.initialPlan.routineId,
          periodId: restored?.workout.initialPlan.deloadOrigin.periodId === server.deloadPeriodId,
          weight: restored?.workout.snapshot.performedSets[0].weightKg,
          revision: stillLocal?.localRevision,
          conflictingSaved,
          retired: retired === null,
          retiredWriteBlocked,
        }
      })()`)
      assert.deepEqual(result, { preservedAfterRestore: true, routineId: null, periodId: true, weight: '50', revision: '1', conflictingSaved: false, retired: true, retiredWriteBlocked: true })
      return
    }
    if (scenario === 'auto-close') {
      const closeNotice = 'document.body.innerText.includes("운동이 자동 마감됐어요. 서버에 저장된 기록까지만 남았어요.")'
      for (const [owner, expected] of [['window.boundaryState.deviceId', true], ['crypto.randomUUID()', false]]) {
        await navigate(origin + '/boundary')
        await wait(() => evaluate('typeof window.startBoundary === "function"'))
        await evaluate('window.closeActiveBoundary(' + owner + ')')
        await wait(() => evaluate('history.state?.overloadNavigation?.values["boundary-tab"] === "home"'))
        if (expected) await wait(() => evaluate(closeNotice))
        else {
          await evaluate('new Promise(r => setTimeout(r, 200))')
          assert.equal(await evaluate(closeNotice), false, 'another editor closing must not show this device a notice')
        }
        assert.equal(await evaluate('!!document.querySelector("dialog[open], [data-boundary-summary]")'), false)
      }
      const cancelNotice = 'document.body.innerText.includes("운동을 취소했어요. 기록은 남지 않아요.")'
      await navigate(origin + '/boundary')
      await wait(() => evaluate('typeof window.startBoundary === "function"'))
      await evaluate('window.closeActiveBoundary(window.boundaryState.deviceId, true)')
      await wait(() => evaluate(cancelNotice))
      assert.equal(await evaluate(closeNotice), false)
      assert.equal(await evaluate('history.state?.overloadNavigation?.values["boundary-tab"]'), 'home')
      assert.deepEqual(browserErrors, [])
      return
    }
    if (scenario === 'auto-start') {
      const setting = value => evaluate(`localStorage.setItem('overload.auto-start.v1:10000000-1111-4222-8333-000000000001', '${value}'); window.dispatchEvent(new Event('overload:auto-start'))`)
      const buttons = () => evaluate(`[...document.querySelectorAll('[data-workout-frame] footer button')].map(button => button.textContent)`)
      const seconds = async () => {
        const match = (await buttons()).join('|').match(/^\+30초\|운동 시작하기 · 자동 시작까지 (\d+):(\d\d)$/)
        return match ? Number(match[1]) * 60 + Number(match[2]) : null
      }
      const near = async expected => {
        const actual = await seconds()
        assert.ok(actual !== null && actual <= expected && actual >= expected - 4, `${actual} is close to ${expected}`)
      }
      // The countdown reads the clock, so the test can move time instead of waiting for minutes.
      const pass = async value => {
        await evaluate(`window.clockSkew += ${value} * 1000`)
        await evaluate('new Promise(resolve => setTimeout(resolve, 350))')
      }
      const started = () => evaluate('window.workoutAccess.read().then(w => Object.keys(w.startedWeights ?? {}).length)')
      const press = selector => evaluate(`document.querySelector('${selector}').click()`)
      await setting('off:2')
      await navigate(origin + '/boundary?access=complete-auto')
      await wait(async () => (await buttons()).join() === '운동 시작하기')
      await evaluate('window.clockSkew = 0; { const real = Date.now; Date.now = () => real() + window.clockSkew }')
      const previous = '[data-swipe-current] nav[aria-label="운동 종목 이동"] button:first-of-type', next = 'header[aria-label="운동 종목 이동"] button:last-of-type'
      await setting('on:2')
      await pass(400)
      assert.deepEqual(await buttons(), ['운동 시작하기'], 'cardio waits for the user')
      await setting('off:2')
      await press(previous)
      await wait(() => evaluate(`!!document.querySelector('${next}')`))
      await pass(400)
      assert.deepEqual(await buttons(), ['운동 시작하기'])
      assert.equal(await started(), 0, 'OFF never starts an exercise')
      await setting('on:3')
      await wait(async () => await seconds() !== null)
      await near(180)
      await setting('on:2')
      await wait(async () => await seconds() <= 120)
      await near(120)
      await press('[data-workout-frame] footer button')
      await wait(async () => await seconds() > 120)
      await near(150)
      await pass(60)
      await near(90)
      await evaluate(`{ const input = document.createElement('textarea'); document.querySelector('[data-workout-frame]').append(input); input.focus() }`)
      await pass(0)
      await pass(600)
      assert.equal(await started(), 0, 'typing pauses the countdown')
      await evaluate('document.activeElement.remove()')
      await wait(async () => await seconds() !== null)
      await near(90)
      await evaluate(`[...document.querySelectorAll('[data-swipe-current] button')].find(button => button.textContent.includes('종목 보기/변경')).click()`)
      await wait(() => evaluate(`!!document.querySelector('dialog[open]')`))
      await pass(0)
      await pass(600)
      assert.equal(await started(), 0, 'an open dialog pauses the countdown')
      await evaluate(`document.querySelector('dialog[open] button[aria-label="닫기"]').click()`)
      await wait(() => evaluate(`!document.querySelector('dialog[open]')`))
      await wait(async () => await seconds() !== null)
      await near(90)
      await press(next)
      await wait(async () => (await buttons()).join() === '운동 시작하기')
      await wait(() => evaluate(`!!document.querySelector('${previous}')`))
      await press(previous)
      await wait(async () => await seconds() !== null)
      await near(120)
      await evaluate(`window.startFrames = []; { const sample = () => {
        const button = document.querySelector('[data-workout-frame] footer button')
        window.startFrames.push([button?.textContent, !!button?.disabled]); requestAnimationFrame(sample) }; sample() }`)
      await pass(121)
      await wait(async () => (await buttons()).join() === '1세트 완료')
      assert.equal(await started(), 1)
      assert.equal(await evaluate('window.workoutAccess.read().then(w => w.snapshot.performedSets.length)'), 0)
      assert.deepEqual(await evaluate(`window.startFrames.find(([text]) => text === '1세트 완료')`), ['1세트 완료', true], 'a late tap cannot complete the first set')
      await wait(() => evaluate(`!document.querySelector('[data-workout-frame] footer button').disabled`))
      assert.deepEqual(browserErrors, [])
      return
    }
    if (scenario === 'weight-guide') {
      const guideKey = JSON.stringify('overload.weight-guide.v1:10000000-1111-4222-8333-000000000001')
      const saveGuide = value => evaluate(`localStorage.setItem(${guideKey}, '${value}'); window.dispatchEvent(new Event('overload:weight-guide'))`)
      const guideShown = () => evaluate(`document.querySelector('[data-workout-frame] footer').textContent.includes('증량 가능')`)
      await saveGuide('off')
      await navigate(origin + '/boundary?access=complete-guide')
      await wait(() => evaluate(`window.workoutAccess?.phase==='complete-guide' && window.workoutAccess.state().syncStatus==='SAVED'
        && document.querySelector('[data-workout-frame] footer button:enabled')?.textContent==='1세트 완료'`))
      await evaluate(`document.querySelector('[data-workout-frame] footer button').click()`)
      await wait(() => evaluate('window.workoutAccess.completionWrites===1'))
      await evaluate('window.workoutAccess.commitCompletion()')
      await wait(() => evaluate(`document.querySelector('[data-workout-frame] footer').textContent.includes('운동 종료 및 요약') && window.workoutAccess.state().syncStatus==='SAVED'`))
      await evaluate('new Promise(resolve => setTimeout(resolve, 300))')
      assert.equal(await guideShown(), false)
      assert.equal(await evaluate('window.workoutAccess.assessmentReads ?? 0'), 0, 'hidden advice is never requested')
      await saveGuide('on')
      await wait(guideShown)
      await saveGuide('off')
      await wait(async () => !await guideShown())
      assert.equal(await evaluate('window.workoutAccess.read().then(w => w.snapshot.performedSets.length)'), 1)
      assert.deepEqual(browserErrors, [])
      return
    }
    await wait(() => evaluate(`typeof window.renderBoundary==="function"&&!!document.querySelector('[aria-label="운동 분석 메뉴"]')`))
    await evaluate(`window.loadedRecordCard=document.querySelector('.record-statistics-body');window.renderBoundary('A','0',false,false,'home')`)
    await wait(() => evaluate("!!document.querySelector('[aria-label=홈]')"))
    await evaluate(`window.renderBoundary('A','0',false,false,'history',true);new Promise(requestAnimationFrame)`)
    assert.equal(await evaluate("document.querySelector('.record-statistics-body') === window.loadedRecordCard && document.body.innerText.includes('이번 주 요약')"), true,
      'returning to Records during a same-account refresh keeps the existing cards mounted and visible')
    await evaluate(`window.renderBoundary('A','0');new Promise(requestAnimationFrame)`)
    await activity()
    await wait(() => evaluate('document.querySelector(".statistics")?.innerText.includes("7세트")'))
    for (let i = 0; i < 3; i++) {
      await render('A', '0', true); assert.equal(await count(), 0, 'ACTIVE must remove the statistics DOM')
      await render(); await wait(() => evaluate('document.querySelector(".statistics")?.innerText.includes("7세트")'))
      assert.equal(await count(), 1, 'FINISH must mount exactly one statistics panel')
    }
    await render('logout'); assert.equal(await count(), 0, 'logout must remove every old statistics node')
    await render('B'); await wait(() => evaluate('document.querySelector(".statistics")?.innerText.includes("0세트")'))
    assert.equal(await count(), 1); assert.equal(await evaluate('document.body.innerText.includes("7세트")'), false)
    await render(); await wait(() => evaluate('document.querySelector(".statistics")?.innerText.includes("7세트")'))
    await evaluate('window.holdBoundaryRequest=true'); await render('A', '0', true); await render()
    await wait(() => evaluate('window.boundaryRequests.at(-1).held===true'))
    await render('B'); await evaluate('window.releaseBoundaryResponses()'); await wait(() => evaluate('document.querySelector(".statistics")?.innerText.includes("0세트")'))
    assert.equal(await evaluate('window.boundaryRequests.findLast(r=>r.held).signal.aborted'), true)
    assert.equal(await evaluate('document.body.innerText.includes("7세트")'), false)
    await render('A', '1'); await wait(() => evaluate('document.querySelector(".statistics")?.innerText.includes("0세트")'))
    assert.equal(await count(), 1); await render('expired'); assert.equal(await count(), 0)
    await send('Page.reload'); await wait(() => evaluate('document.querySelector(".statistics")?.innerText.includes("7세트")')); assert.equal(await count(), 1)
    await evaluate("window.renderBoundary('A','0',true,true)")
    await wait(() => evaluate('!!document.querySelector("#test-open-workout")'))
    await evaluate('document.querySelector("#test-open-workout").click()')
    await wait(() => evaluate("!!document.querySelector('[data-boundary-editor]')?.getClientRects().length"))
    await evaluate('window.scrollTo(0,180)')
    await evaluate(`window.finishFrames=[];window.watchFinish=true;requestAnimationFrame(function sample(){
      if(!window.watchFinish)return;
      window.finishFrames.push({home:!!document.querySelector('[aria-label="홈"]')?.getClientRects().length,
        tabs:!!document.querySelector('nav[aria-label="기본 탐색"]'),skeleton:!!document.querySelector('[data-loading-skeleton="detail"]'),
        editor:!!document.querySelector('[data-boundary-editor]')?.getClientRects().length,scroll:window.scrollY});
      requestAnimationFrame(sample);
    })`)
    await evaluate("window.renderBoundary('A','0','finished',true)")
    await wait(() => evaluate('!!document.querySelector("[data-boundary-summary=true]")'))
    assert.equal(await evaluate('document.querySelector("[data-boundary-summary=true]").closest("[hidden]") !== null'), true)
    assert.equal(await evaluate('document.querySelector("[aria-label=홈]").closest("[hidden]") !== null'), true)
    await wait(() => evaluate('!!document.querySelector(".statistics")'))
    assert.equal(await evaluate('window.scrollY'), 180, 'the hidden records panel must not reset the visible workout scroll')
    await evaluate('document.querySelector("#test-load-finished-record").click()')
    const review = '[data-boundary-review]'
    const reviewText = () => evaluate(`document.querySelector('${review}').textContent`)
    const finishReview = async scenario => {
      await wait(() => evaluate('typeof window.finishBoundaryWeightReview === "function"'))
      await evaluate(`window.finishBoundaryWeightReview(${JSON.stringify(scenario)})`)
    }
    await wait(async () => (await reviewText()).includes('당시 중량 검토 확인 중'))
    assert.equal(await evaluate("document.querySelector('[data-boundary-review]').closest('[hidden]') !== null"), true,
      'core content must stay hidden until the review read settles')
    await wait(() => evaluate('window.finishFrames.some(frame => frame.editor)'))
    await finishReview('error')
    await wait(() => evaluate('history.state.overloadNavigation.values["boundary-tab"] === "history"'))
    const finishedEntry = await evaluate('history.state.overloadNavigation')
    assert.equal(finishedEntry.values['boundary-tab'], 'history')
    assert.equal(Object.keys(finishedEntry.values).some(key => key.startsWith('workout-view:')), false)
    await wait(() => evaluate('document.querySelector("[data-boundary-summary=true] h1")?.textContent === "운동 기록 요약" && document.scrollingElement.scrollTop === 0'))
    const finishFrames = await evaluate('window.watchFinish=false;window.finishFrames')
    assert.deepEqual(finishFrames.filter(frame => frame.home || frame.tabs || frame.skeleton || (frame.editor && frame.scroll !== 180)), [])
    assert.equal(await evaluate('document.scrollingElement.scrollTop'), 0, 'the summary resets the inherited scroll after asynchronous record loading')
    await wait(() => evaluate(`!!document.querySelector('${review} [role="alert"]')`))
    assert.match(await reviewText(), /승인 이력을 불러오지 못했어요.*새로고침/)
    await evaluate(`document.querySelector('${review} button').click()`)
    await finishReview('empty')
    await wait(async () => (await reviewText()) === '')
    for (const scenario of ['maintain', 'unavailable', 'blocked', 'candidate']) {
      await evaluate('document.querySelector("#test-reopen-weight-review").click()')
      await wait(async () => (await reviewText()).includes('당시 중량 검토 확인 중'))
      await finishReview(scenario)
      if (scenario === 'candidate') await wait(async () => /중량 변경 검토 사항.*벤치프레스.*25kg → 30kg/.test(await reviewText()))
      else await wait(async () => (await reviewText()) === '')
    }
    assert.equal(await evaluate("[...document.querySelectorAll('[data-boundary-summary] button')].some(button => button.textContent.trim() === '운동 기록 상세')"), false)
    await evaluate('document.querySelector("[data-boundary-summary] button").click()')
    await wait(() => evaluate('!document.querySelector("[data-boundary-summary]")&&!!document.querySelector("[aria-label=홈]")'))
    assert.equal(await evaluate('document.body.innerText.includes("운동 이어가기")'), false)
    await evaluate('history.forward()')
    await wait(() => evaluate('!!document.querySelector("[data-boundary-summary=true]")'))
    await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 540, deviceScaleFactor: 1, mobile: false })
    for (const [tab, card] of [['home', '#test-home-record'], ['history', 'button.session-record-card']]) {
      await evaluate(`window.openRecordBoundary(${JSON.stringify(tab)})`)
      await wait(() => evaluate(`!!document.querySelector('${card}')?.getClientRects().length`))
      const sourceScroll = await evaluate(`(()=>{const card = document.querySelector('${card}'); window.scrollTo(0,180); const before=scrollY;
        card.focus({preventScroll:true}); window.recordTrigger=card; window.recordOrigin=history.state.overloadNavigation.index; card.click(); return before})()`)
      assert.ok(sourceScroll >= 100, 'the source view must be scrollable')
      await wait(() => evaluate('!!document.querySelector("#test-load-finished-record")'))
      await evaluate('document.querySelector("#test-load-finished-record").click()')
      await wait(async () => (await reviewText()).includes('당시 중량 검토 확인 중'))
      const visible = selector => evaluate(`!!document.querySelector('${selector}')?.getClientRects().length`)
      assert.equal(await visible(card), true)
      assert.equal(await evaluate('scrollY'), sourceScroll, 'scroll is preserved while waiting for review')
      assert.equal(await visible('[data-boundary-summary=false]'), false)
      assert.equal(await evaluate('history.state.overloadNavigation.index === window.recordOrigin'), true)
      await finishReview('candidate')
      await wait(() => visible('[data-boundary-summary=false]'))
      assert.equal(await evaluate('scrollY'), 0)
      assert.match(await reviewText(), /중량 변경 승인 이력/)
      await evaluate('history.back()')
      await wait(() => visible(card))
      assert.equal(await evaluate('scrollY'), 0, 'Back returns to the top of the originating screen')
      assert.equal(await evaluate('document.activeElement === window.recordTrigger'), true, 'Back restores the selected record')
    }
    await t.test('record row version gates real detail cache on selection and browser Forward', async () => {
      await evaluate(`window.openRecordBoundary('history')
        window.recordCacheProbe = {
          api: {
            detail: async () => structuredClone(window.recordScenario),
            changes: (scope,id) => new Promise(resolve => {
              window.releaseRecordChanges = () => {
                window.releaseRecordChanges = null
                resolve({...scope,sessionId:id,version:window.recordScenario.version,events:[]})
              }
            }),
            weightReview: window.boundaryWeightReview
          },
          persistence: {
            store: { deviceId:async () => window.recordScenario.editorDeviceId, closedWrite:async () => null, saveSession:async () => {} },
            acquire:async () => ({held:() => true,release:() => {}})
          },
          onServer:() => {}, onRoutineApproved:() => {}
        }`)
      const row = 'button.session-record-card'
      const shown = selector => evaluate(`!!document.querySelector(${JSON.stringify(selector)})?.getClientRects().length`)
      const article = 'article:has(button[aria-label="운동 기록 메뉴"])'
      await wait(() => shown(row))
      await evaluate(`document.querySelector('${row}').click()`)
      await wait(() => evaluate('!!window.releaseRecordChanges'))
      assert.equal(await shown(row), true)
      await evaluate('window.releaseRecordChanges()')
      await finishReview('empty')
      await wait(() => shown(article))
      await evaluate('history.back()')
      await wait(() => shown(row))
      await evaluate(`document.querySelector('${row}').click()`)
      await wait(() => evaluate('!!window.releaseRecordChanges'))
      assert.equal(await shown(article), true)
      assert.equal(await shown('[data-loading-skeleton="detail"]'), false)
      await evaluate('history.back()')
      await wait(() => shown(row))
      await evaluate(`window.releaseRecordChanges = null
        window.recordScenario.version='1'
        document.querySelector('${row}').dataset.sessionVersion='1'
        history.forward()`)
      await wait(() => evaluate('!!window.releaseRecordChanges'))
      assert.equal(await shown(article), false)
      assert.equal(await shown('[data-loading-skeleton="detail"]'), true)
      await evaluate('window.releaseRecordChanges()')
      await wait(() => evaluate(`!!document.querySelector('${article}')`))
      await finishReview('empty')
      await wait(() => shown(article))
      await evaluate('window.recordCacheProbe=null')
    })
    await evaluate('window.openGraphBoundary()')
    const graphMenu = '[aria-label="운동 분석 메뉴"]'
    const plan = '[aria-label="계획 세트 분포"]'
    const plot = '.growth-graph .recharts-surface'
    const visible = selector => evaluate(`!!document.querySelector(${JSON.stringify(selector)})?.getClientRects().length`)
    const click = selector => evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`)
    await wait(() => visible(graphMenu))
    await click(graphMenu+' button[aria-label="주간 근육 계획"]')
    await wait(() => evaluate('typeof window.releasePlan === "function"'))
    assert.equal(await visible(graphMenu), true)
    assert.equal(await visible(plan), false)
    await evaluate('window.releasePlan()')
    await wait(() => visible(plan+' .analysis-row'))
    await evaluate('history.back()')
    await wait(() => visible(graphMenu))
    await click(graphMenu+' button[aria-label="주간 근육 계획"]')
    await wait(() => visible(plan+' .analysis-row'))
    assert.equal(await evaluate('window.graphBoundary.routineReads'), 0, 'plan reentry does not read routine details')
    const planPreset = '[aria-label="주간 근육 계획"] [data-dropdown-label="분석 대상 프리셋"]'
    await chooseDropdown(evaluate, planPreset, (await dropdownOptions(evaluate, planPreset))[1].id)
    await wait(() => evaluate('document.querySelector("[aria-label=\\"주간 계획 요약\\"] strong")?.textContent==="0세트"'))
    assert.equal(await evaluate('window.graphBoundary.routineReads'), 0, 'an empty preset does not read routine details')
    await evaluate('history.back()')
    await wait(() => visible(graphMenu))
    await click(graphMenu+' button[aria-label="성장 추적"]')
    await wait(() => visible('.growth-screen [aria-label="검색 목록 열기"]'))
    await click('.growth-screen [aria-label="검색 목록 열기"]')
    await wait(() => visible('.growth-screen ul[aria-label="검색 결과"] li button'))
    await click('.growth-screen ul[aria-label="검색 결과"] li button')
    await wait(() => evaluate('typeof window.releaseGrowth === "function"'))
    assert.equal(await visible(plot), false, 'the first chart waits for its approved history')
    await evaluate('window.releaseGrowth()')
    const selectedGrowthPeriod = () => evaluate(`document.querySelector('[aria-label="성장 추적 기간"] [aria-pressed="true"]').textContent`)
    const latestGrowthWeight = () => evaluate(`document.querySelector('.growth-latest')?.textContent`)
    await wait(() => visible(plot))
    assert.equal(await latestGrowthWeight(), '25kg')
    assert.equal(await selectedGrowthPeriod(), '3개월')
    await evaluate(`[...document.querySelectorAll('[aria-label="성장 추적 기간"] button')].find(b=>b.textContent==='전체').click()`)
    await wait(() => evaluate('typeof window.releaseGrowth === "function"'))
    assert.equal(await visible(plot), true, 'the published chart stays visible while another period loads')
    assert.equal(await latestGrowthWeight(), '25kg')
    assert.equal(await selectedGrowthPeriod(), '3개월')
    await evaluate('window.releaseGrowth(true)')
    await wait(() => visible('.growth-screen [role="alert"]'))
    assert.equal(await latestGrowthWeight(), '25kg')
    assert.equal(await selectedGrowthPeriod(), '3개월')
    await evaluate("[...document.querySelectorAll('.growth-screen button')].find(b=>b.textContent==='새로고침').click()")
    await wait(() => evaluate('typeof window.releaseGrowth === "function"'))
    await evaluate('window.releaseGrowth()')
    await wait(async () => await visible(plot) && await latestGrowthWeight() === '30kg')
    assert.equal(await selectedGrowthPeriod(), '전체')
    await evaluate('window.graphBoundary=null')
    await send('Emulation.clearDeviceMetricsOverride')
    await evaluate("window.renderBoundary('A','0',false,false,'settings')")
    const restPage = 'section[aria-label="세트 사이 휴식"]'
    const openSettings = title => evaluate(`Array.from(document.querySelectorAll('button')).find(button=>button.textContent===${JSON.stringify(title)}).click()`)
    const catalogVisible = () => evaluate(`Array.from(document.querySelectorAll('h1')).some(heading=>heading.textContent==='운동 종목 보기' && heading.getClientRects().length)`)
    await wait(() => evaluate(`document.body.innerText.includes('카탈로그 화면 열기')`))
    await openSettings('카탈로그 화면 열기')
    await wait(catalogVisible)
    assert.ok(await accessible('heading', '운동 종목 보기'))
    for (let visit = 0; visit < 3; visit++) {
      await evaluate('history.back()')
      await wait(async () => !(await catalogVisible()))
      await openSettings('휴식 화면 열기')
      await wait(() => evaluate(`!!document.querySelector('${restPage}')`))
      await evaluate(`window.restPage=document.querySelector('${restPage}');window.restPage.querySelector('form button').click()`)
      await wait(() => evaluate('typeof window.settingsExitGuard === "function"'))
      await evaluate('history.back()')
      await wait(() => evaluate(`!history.state.overloadNavigation.values['boundary-settings']`))
      await evaluate('new Promise(requestAnimationFrame)')
      assert.equal(await evaluate('window.restPage.isConnected'), false, 'leaving Rest Settings must disconnect its DOM even when the catalog is retained')
      assert.equal(await evaluate('window.settingsExitGuard'), null, 'an unmounted Rest Settings page must release its edit guard')
      await openSettings('카탈로그 화면 열기')
      await wait(catalogVisible)
      assert.equal(await evaluate(`document.querySelectorAll('${restPage}').length`), 0)
    }
    await evaluate('window.startBoundary()')
    await wait(() => evaluate('document.body.innerText.includes("운동 시작")'))
    await evaluate(`window.startFrames=[];window.watchStart=true;requestAnimationFrame(function sample(){
      if(!window.watchStart)return;
      window.startFrames.push({home:!!document.querySelector('[aria-label="홈"]')?.getClientRects().length,
        tabs:!!document.querySelector('nav[aria-label="기본 탐색"]'),
        resume:document.body.innerText.includes('운동 이어가기'),warmup:document.body.innerText.includes('준비운동 완료'),
        skeleton:!!document.querySelector('[data-loading-skeleton="workout"]')?.getClientRects().length});
      requestAnimationFrame(sample);
    });const button=document.querySelector('[aria-label="홈"] button');button.click();button.click()`)
    await wait(() => evaluate('typeof window.startScenario.commit === "function"'))
    await evaluate('window.startScenario.commit()')
    await wait(() => evaluate('typeof window.startScenario.open === "function"'))
    await evaluate('new Promise(resolve=>setTimeout(resolve,350))')
    assert.equal(await evaluate('document.body.innerText.includes("운동 시작") && !!document.querySelector("nav")'),true)
    await evaluate('window.startScenario.open()')
    await wait(() => evaluate('document.body.innerText.includes("준비운동 완료")'))
    await evaluate('new Promise(requestAnimationFrame)')
    assert.equal(await evaluate('window.watchStart=false;window.startFrames.some(f=>f.home)&&window.startFrames.some(f=>f.warmup)&&window.startFrames.every(f=>!f.resume&&!f.skeleton&&(!f.warmup||!f.home&&!f.tabs))&&window.startScenario.posts===1'),true)

    const access = phase => navigate(origin + '/boundary?access=' + phase)
    const dialog = 'dialog[open][data-message-tone="critical"]'
    const confirm = `${dialog} [data-dialog-actions] button`
    const modalReady = () => wait(() => evaluate(`!!document.querySelector('${dialog}')`))
    await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
    await access('retry')
    await modalReady()
    assert.deepEqual(await evaluate(`(() => {
      const d=document.querySelector('${dialog}'), button=d.querySelector('[data-dialog-actions] button');
      return [d.querySelector('h2').textContent,d.querySelector('[data-dialog-description]').textContent,
        button.textContent,getComputedStyle(d).borderRadius,getComputedStyle(d).padding,document.activeElement===d.querySelector('h2')];
    })()`),['운동을 불러오지 못했습니다','현재 운동 상태를 다시 확인해 주세요.','다시 확인','5px','16px',true])
    await evaluate(`const button=document.querySelector('${confirm}');button.click();button.click()`)
    await wait(() => evaluate(`!!document.querySelector('${confirm}:disabled')`))
    assert.equal(await evaluate('window.workoutAccess.reads'),1)
    assert.equal(await evaluate(`document.querySelector('${dialog} button[aria-label="닫기"]').disabled`),true)
    await evaluate(`(() => {
      for (const state of ['hidden','visible']) {
        Object.defineProperty(document,'visibilityState',{value:state,configurable:true});
        document.dispatchEvent(new Event('visibilitychange'));
      }
      delete document.visibilityState;
    })()`)
    assert.equal(await evaluate(`window.workoutAccess.reads===1 && document.querySelector('${confirm}').disabled`),true)
    await evaluate('window.workoutAccess.failRead()')
    await wait(() => evaluate(`document.querySelector('${dialog}')?.textContent.includes('연결을 확인해 주세요.')`))
    await evaluate(`{
      const node=document.querySelector('${dialog}');
      window.workoutAccess.holdRetryRead=true;
      window.previousOpenError = [node, node.offsetHeight, node.querySelector('[data-dialog-description]').textContent];
      document.querySelector('${confirm}').click()
    }`)
    await wait(() => evaluate(`!!document.querySelector('${confirm}:disabled')`))
    assert.equal(await evaluate(`(() => {
      const node=document.querySelector('${dialog}'), [previous,height,message]=window.previousOpenError;
      return node===previous && node.offsetHeight===height && node.querySelector('[data-dialog-description]').textContent===message;
    })()`), true)
    await evaluate('window.workoutAccess.completeRead()')
    await wait(() => evaluate(`!!document.querySelector('[data-workout-frame]') && !document.querySelector('${dialog}')`))
    assert.equal(await evaluate(`document.querySelector('[data-workout-frame] .timer-bar, [data-workout-frame] .rest-clock')`), null)
    assert.equal(await evaluate('window.workoutAccess.reads'),2)
    assert.deepEqual(await evaluate(`window.workoutAccess.read().then(w=>[w.serverRevision,w.snapshot.performedSets.length])`),['1',1])

    await access('conflict')
    await modalReady()
    assert.equal(await evaluate(`document.querySelector('${dialog}').textContent.includes('운동 데이터는 보존되어 있습니다.')`),false)
    await evaluate(`document.querySelector('${confirm}').click()`)
    await wait(() => evaluate(`window.workoutAccess.reads===1 && !document.querySelector('${confirm}').disabled`))
    assert.equal(await evaluate('window.workoutAccess.state().writable'),false)
    assert.equal(await evaluate(`document.querySelector('${dialog}').textContent.includes('운동 상태가 바뀌었습니다.')`),true)
    assert.equal(await evaluate('window.workoutAccess.read()'),null)
    await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
    await wait(() => evaluate(`!document.querySelector('${dialog}')`))
    await evaluate(`document.querySelector('button[aria-label="홈으로"]').click()`)
    await wait(() => evaluate("document.querySelector('main button')?.textContent==='운동 이어가기'"))

    await access('finish')
    await wait(() => evaluate('window.workoutAccess?.finish && !!document.querySelector("[data-workout-frame]")'))
    const frozen = await evaluate('window.workoutAccess.original.finish.requestJson')
    assert.ok(frozen)
    assert.equal(await evaluate('window.workoutAccess.rejectOrdinaryWrite()'),true)
    assert.equal(await evaluate('window.workoutAccess.read().then(w=>JSON.stringify(w)===JSON.stringify(window.workoutAccess.original))'),true)
    const beforeReload = await evaluate('performance.timeOrigin')
    await send('Page.reload')
    await wait(() => evaluate(`performance.timeOrigin !== ${beforeReload} && window.workoutAccess?.finish && !!document.querySelector('[data-workout-frame]')`))
    assert.equal(await evaluate('window.workoutAccess.original.finish.requestJson'),frozen)
    assert.equal(await evaluate('window.workoutAccess.original.snapshot.performedSets.length'),1)

    const findButton = label => `[...document.querySelectorAll('main button')].find(button=>button.textContent.trim()===${JSON.stringify(label)}&&button.getClientRects().length)`
    await access('finish-lock')
    const finishRetry = `document.querySelector('[data-workout-frame] footer button[data-click-action$=":finish"]')`
    await wait(() => evaluate(`window.workoutAccess?.phase==='finish-lock' && !!(${finishRetry}) && !(${finishRetry}).disabled`))
    assert.equal(await evaluate(`!(${finishRetry}).closest('[inert]') && (${finishRetry}).getBoundingClientRect().height>0`),true)
    assert.equal(await evaluate('window.workoutAccess.state().writable'),false)
    await evaluate(`(${finishRetry}).click()`)
    await wait(() => evaluate('window.workoutAccess.reads===1 && !window.workoutAccess.state().loading'))
    assert.equal(await evaluate('window.workoutAccess.requests.length'),0)
    assert.equal(await evaluate('window.workoutAccess.read().then(w=>JSON.stringify(w)===JSON.stringify(window.workoutAccess.original))'),true)
    await evaluate('window.workoutAccess.release()')
    await evaluate(`{const button=${finishRetry};button.click();button.click()}`)
    await wait(() => evaluate('window.workoutAccess.requests.length===1'))
    assert.equal(await evaluate(`(${finishRetry})?.disabled!==false`),true)
    await evaluate('window.workoutAccess.completeRequest()')
    await wait(() => evaluate('document.querySelector("main h1")?.textContent==="운동 기록 요약" && window.workoutAccess?.closed?.()?.writable && !window.workoutAccess.closed().busy'))
    assert.equal(await evaluate('window.workoutAccess.requests[0]===window.workoutAccess.original.finish.requestJson'),true)
    assert.equal(await evaluate('window.workoutAccess.read()'),null)

    for (const closedStatus of ['FINISHED', 'AUTO_CLOSED']) {
      await navigate(origin + '/boundary')
      await wait(() => evaluate('typeof window.startBoundary === "function"'))
      const continueButton = findButton('운동 이어가기')
      const handoff = 'document.querySelector(\'[aria-label="운동 세션 상태"]\')'
      await evaluate(`window.startBoundary();
        const remote = { ...window.startScenario.session, editorDeviceId: crypto.randomUUID() };
        const publish = detail => {
          window.boundaryState = { ...window.boundaryState, active: detail.status === 'ACTIVE' ? detail : null, detail, copySaved: true };
          window.startScenario.listeners.forEach(fn => fn());
          return detail;
        };
        publish(remote);
        window.handoffReads = [];
        window.handoffRead = async () => {
          window.handoffReads.push(window.handoffOffline ? 'unavailable' : window.handoffClosed?.status ?? 'ACTIVE');
          return window.handoffOffline ? null : publish(window.handoffClosed ?? remote);
        };
      `)
      await wait(() => evaluate('!!(' + continueButton + ')'))
      assert.equal(await evaluate('!!(' + handoff + ')'), false)
      await evaluate('(' + continueButton + ').click()')
      await wait(() => evaluate('!!(' + handoff + ')'))
      await evaluate(`window.handoffOffline = true; window.dispatchEvent(new Event('online'))`)
      await wait(() => evaluate('window.handoffReads.includes("unavailable")'))
      await evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))')
      assert.equal(await evaluate('!!(' + handoff + ')'), true, await evaluate(`JSON.stringify({
        session: window.boundaryState.detail?.status, reads: window.handoffReads, route: history.state?.overloadNavigation?.values,
        headings: [...document.querySelectorAll('main h1')].map(heading => heading.textContent)
      })`))
      await evaluate(`window.handoffOffline = false; window.handoffClosed = { ...window.boundaryState.detail, status: ${JSON.stringify(closedStatus)},
        version: '1', closedAt: new Date().toISOString() }; window.dispatchEvent(new Event('online'))`)
      const startButton = findButton('운동 시작')
      await wait(() => evaluate('!(' + handoff + ') && !!(' + startButton + ')'))
      assert.equal(await evaluate("!!document.querySelector('dialog[open], [data-boundary-summary]')"), false)
    }

    await access('closed-finish')
    await wait(() => evaluate('window.workoutAccess?.phase==="closed-finish" && window.workoutAccess.closed?.()?.server?.status==="FINISHED"'))
    assert.equal(await evaluate('window.workoutAccess.requests.length'),0)
    assert.equal(await evaluate('window.workoutAccess.read()'),null)
    assert.equal(await evaluate(`!(${findButton('종료 결과 확인')})`),true)

    await access('finish-revoked')
    const recheckFinish = finishRetry
    await wait(() => evaluate(`window.workoutAccess?.phase==='finish-revoked' && !!(${recheckFinish}) && !(${recheckFinish}).disabled`))
    await evaluate('window.workoutAccess.revoke()')
    assert.equal(await evaluate('window.workoutAccess.state().writable'),true, 'the view has not yet observed the revoked lock')
    const elapsed = 'document.querySelector("[data-workout-frame] [data-keyboard-header] strong")?.textContent'
    const stoppedTime = await evaluate(elapsed)
    assert.ok(stoppedTime)
    const tapFinish = async () => {
      const point = await evaluate(`(() => {
        const {x,y,width,height}=(${recheckFinish}).getBoundingClientRect()
        return {x:x+width/2,y:y+height/2}
      })()`)
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    await tapFinish()
    const openFinishDetails = async () => {
      await wait(() => evaluate(`!!document.querySelector('[data-workout-save-status="failed"]')`))
      assert.equal(await evaluate(`!!document.querySelector('dialog[open]')`),false)
      await evaluate(`document.querySelector('button[aria-label$="· 데이터 상태 확인"]').click()`)
    }
    await openFinishDetails()
    await wait(() => evaluate('window.workoutAccess.requests.length===2 && document.body.innerText.includes("기기 날짜·시간과 입력을 확인해 주세요")'))
    await evaluate(`document.querySelector('[data-workout-save-details] button').click()`)
    assert.equal(await evaluate('window.workoutAccess.reads'),1)
    assert.equal(await evaluate('window.workoutAccess.requests.length'),2)
    assert.equal(await evaluate('window.workoutAccess.read().then(w=>w.finish.requestJson===window.workoutAccess.original.finish.requestJson && w.snapshot.performedSets.length===1)'),true)
    await evaluate('new Promise(resolve=>setTimeout(resolve,1100))')
    assert.equal(await evaluate(elapsed),stoppedTime)
    await evaluate('window.workoutAccess.rejectFinish=false')
    await tapFinish()
    await wait(() => evaluate('typeof window.workoutAccess.completeRequest==="function"'))
    await evaluate('window.workoutAccess.completeRequest()')
    await wait(() => evaluate('document.querySelector("main h1")?.textContent==="운동 기록 요약" && window.workoutAccess?.closed?.()?.writable && !window.workoutAccess.closed().busy'))
    assert.equal(await evaluate('new Set(window.workoutAccess.requests).size'),1)
    assert.equal(await evaluate('window.workoutAccess.read()'),null)

    await access('finish-rejected')
    await wait(() => evaluate(`window.workoutAccess?.phase==='finish-rejected' && !!(${recheckFinish}) && !(${recheckFinish}).disabled`))
    assert.equal(await evaluate('window.workoutAccess.requests.length'),1)
    assert.equal(await evaluate('window.workoutAccess.original.pendingSnapshot.rejected && !window.workoutAccess.original.finish.request'),true)
    await tapFinish()
    const detail = '[data-workout-save-details]'
    await openFinishDetails()
    await wait(() => evaluate(`window.workoutAccess.requests.length===2 && !(${recheckFinish})?.disabled &&
      document.querySelector('${detail}')?.innerText.includes('기기 날짜·시간과 입력을 확인해 주세요')`))
    assert.equal(await evaluate('window.workoutAccess.requests.length'),2)
    assert.equal(await evaluate(`!document.querySelector('${detail}').innerText.includes('앞선 저장이 거절되었습니다.')`),true)
    await evaluate(`window.workoutAccess.rejectFinish=false;(${recheckFinish}).click()`)
    await wait(() => evaluate('typeof window.workoutAccess.completeRequest==="function"'))
    await evaluate('window.workoutAccess.completeRequest()')
    await wait(() => evaluate('document.querySelector("main h1")?.textContent==="운동 기록 요약" && window.workoutAccess?.closed?.()?.writable && !window.workoutAccess.closed().busy'))
    assert.equal(await evaluate('window.workoutAccess.requests.length'),3)
    assert.equal(await evaluate('new Set(window.workoutAccess.requests).size'),1)
    assert.equal(await evaluate('window.workoutAccess.read()'),null)
    assert.equal(await evaluate('window.workoutAccess.closed().server.snapshot.state.performedSets.length'),1)
    const completionChecks = []
    for (const phase of ['complete-weight', 'complete-cardio']) {
      await access(phase)
      const action = phase === 'complete-weight' ? '1세트 완료' : '유산소 기록 확정'
      const final = ['+ 유산소 추가', '운동 종료 및 요약']
      await wait(() => evaluate(`window.workoutAccess?.phase===${JSON.stringify(phase)} && window.workoutAccess.state().syncStatus==='SAVED'
        && document.querySelector('[data-workout-frame] footer button:enabled')?.textContent===${JSON.stringify(action)}`)).catch(async error => {
        const state = await evaluate(`(() => { const current = window.workoutAccess?.state();
          return { syncStatus: current?.syncStatus, issue: current?.issue, syncIssue: current?.syncIssue,
            footer: document.querySelector('[data-workout-frame] footer')?.innerText };
        })()`)
        throw new Error(phase + ': ' + JSON.stringify({ state, browserErrors }), {cause:error})
      })
      const point = await evaluate(`(() => {
        const frame = document.querySelector('[data-workout-frame]')
        const footer = frame.querySelector('footer')
        const original = footer.querySelector('button')
        window.completionTransitions = []
        footer.addEventListener('transitionrun', event => {
          if (event.target===original) window.completionTransitions.push(event.propertyName)
        })
        window.sampleCompletion = () => {
          const buttons = [...footer.querySelectorAll('button')]
          const {x, y, width, height, bottom} = footer.getBoundingClientRect()
          return {same: footer===frame.querySelector('footer'), x, y, width, height, bottom, background:getComputedStyle(footer).backgroundColor,
            reserved:frame.style.getPropertyValue('--workout-footer-height'), labels:buttons.map(button=>button.textContent),
            inheritedAction:original.isConnected && original.textContent!==${JSON.stringify(action)},
            sameCompletion:buttons[0]===original,
            spinner:!!footer.querySelector('[data-button-spinner]')}
        }
        window.completionFrames = [window.sampleCompletion()]
        window.recordCompletion = true
        const sample = () => {if(window.recordCompletion){window.completionFrames.push(window.sampleCompletion());requestAnimationFrame(sample)}}
        requestAnimationFrame(sample)
        const {x,y,width,height}=original.getBoundingClientRect()
        return {x:x+width/2,y:y+height/2}
      })()`)
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      await wait(() => evaluate('window.workoutAccess.completionWrites===1'))
      assert.equal(await evaluate(`document.querySelector('[data-workout-frame] footer button')?.disabled`),true)
      await evaluate(`document.querySelector('[data-workout-frame] footer button').click()`)
      await evaluate('new Promise(resolve=>setTimeout(resolve,350))')
      await evaluate('window.workoutAccess.failCompletion()')
      await wait(() => evaluate('!!document.querySelector(\'[data-workout-frame] footer button:enabled\') && !!window.workoutAccess.state().issue'))
      assert.equal(await evaluate('window.workoutAccess.read().then(w=>w.localRevision===window.workoutAccess.original.localRevision)'),true)
      await evaluate(`window.workoutAccess.holdSnapshot=true;document.querySelector('[data-workout-frame] footer button').click()`)
      await wait(() => evaluate('window.workoutAccess.completionWrites===2'))
      await evaluate('window.workoutAccess.commitCompletion()')
      await wait(() => evaluate('typeof window.workoutAccess.releaseSnapshot==="function"'))
      assert.equal(await evaluate(`document.querySelector('[data-workout-save-status]')?.dataset.workoutSaveStatus`),'saving')
      await wait(() => evaluate(`window.sampleCompletion().labels.join()===${JSON.stringify(final.join())}`))
      if (phase === 'complete-cardio') {
        await evaluate('window.workoutAccess.holdSnapshot=false;window.workoutAccess.rejectSnapshotReplay=true;window.workoutAccess.failSnapshot()')
        await wait(() => evaluate('window.workoutAccess.state().syncStatus==="RECOVERING"'))
        assert.equal(await evaluate("document.querySelector('[data-workout-save-status]').dataset.workoutSaveStatus"),'recovering')
        assert.equal(await evaluate('window.workoutAccess.read().then(w=>w.snapshot.cardioResults.length)'),1)
      }
      await evaluate('new Promise(resolve=>setTimeout(resolve,180))')
      const frames = await evaluate('window.recordCompletion=false;window.completionFrames')
      const before = frames[0], after = frames.at(-1)
      assert.ok(frames.length > 4)
      assert.deepEqual([...new Set(frames.map(frame => frame.labels.join()))], [action, final.join()])
      assert.ok(frames.every(frame => frame.same && frame.bottom===before.bottom && frame.x===before.x &&
        frame.width===before.width && frame.background===before.background && frame.reserved===frame.height+'px'))
      assert.ok(frames.every(frame => frame.labels.length===1
        ? frame.y===before.y && frame.height===before.height && frame.sameCompletion
        : frame.y===after.y && frame.height===after.height))
      completionChecks.push({phase, reused:frames.some(frame => frame.inheritedAction),
        spinner:frames.some(frame => frame.spinner), transitions:await evaluate('window.completionTransitions')})
      assert.equal(await evaluate('window.workoutAccess.completionWrites'),2)
      if (phase === 'complete-cardio') {
        await evaluate("window.workoutAccess.rejectSnapshotReplay=false;document.querySelector('button[aria-label^=\"동기화 중\"]').click()")
        await evaluate(`[...document.querySelectorAll('[data-workout-save-details] button')].find(button=>button.textContent==='저장 결과 확인').click()`)
      } else await evaluate('window.workoutAccess.releaseSnapshot()')
      await wait(() => evaluate('window.workoutAccess.state().syncStatus==="SAVED"'))
      assert.deepEqual(await evaluate('window.workoutAccess.read().then(w=>[w.snapshot.performedSets.length, w.snapshot.cardioResults.length])'),
        [1, phase === 'complete-cardio' ? 1 : 0])
    }
    assert.deepEqual(completionChecks, ['complete-weight', 'complete-cardio'].map(phase => ({phase, reused:false, spinner:false, transitions:[]})))

    for (const phase of ['footer-weight', 'footer-cardio']) {
      await access(phase)
      const finishButton = 'footer button[data-click-action$=":finish"]'
      await wait(() => evaluate(`window.workoutAccess?.phase===${JSON.stringify(phase)} && window.workoutAccess.state().syncStatus==='SAVED' && !!document.querySelector('${finishButton}:enabled')`))
      await evaluate(`{
        const footer = document.querySelector('[data-workout-frame] footer')
        const finish=footer.querySelector('${finishButton}')
        window.sampleFooter = () => ({same: footer===document.querySelector('[data-workout-frame] footer'),
          sameButton:finish===footer.querySelector('${finishButton}'), height:footer.offsetHeight,
          color:getComputedStyle(finish).backgroundColor, labels:[...footer.querySelectorAll('button')].map(button=>button.textContent), locked:footer.inert})
        window.footerFrames = []
        window.recordFooter = true
        const sample = () => {if(window.recordFooter){window.footerFrames.push(window.sampleFooter());requestAnimationFrame(sample)}}
        requestAnimationFrame(sample)
        window.workoutAccess.dropFinishResponse=${phase === 'footer-weight'}
        finish.click(); finish.click()
      }`)
      await wait(() => evaluate('window.workoutAccess.requests.length===1'))
      await evaluate('new Promise(resolve=>setTimeout(resolve,320))')
      assert.equal(await evaluate(`document.querySelector('${finishButton}').textContent`),'운동 종료 중')
      assert.equal(await evaluate(`!!document.querySelector('${finishButton} [data-button-spinner]')`),true)
      if (phase === 'footer-cardio') {
        await evaluate('window.workoutAccess.failRequest()')
        await wait(() => evaluate(`(${finishRetry})?.innerText.trim()==='운동 종료 상태 확인'`))
        assert.equal(await evaluate(`!!document.querySelector('dialog[open]')`),false)
        assert.equal(await evaluate(`document.querySelector('${finishButton}:enabled')?.textContent`),'운동 종료 상태 확인')
        assert.deepEqual(await evaluate(`(() => {const f=window.sampleFooter();return [f.same,f.height===window.footerFrames[0].height,f.locked]})()`),[true,true,false])
        assert.equal(await evaluate('window.workoutAccess.read().then(w=>!w.finish.ack && w.snapshot.cardioResults.length===1)'),true)
        await evaluate(`{
          window.footerFrames=[];
          const retry=${finishRetry};retry.click();retry.click();
        }`)
        await wait(() => evaluate('window.workoutAccess.requests.length===2'))
        await evaluate('new Promise(resolve=>setTimeout(resolve,320))')
        assert.equal(await evaluate(`!!(${finishRetry}).querySelector('[data-button-spinner]')`),true)
        assert.equal(await evaluate(`!!document.querySelector('dialog[open]')`),false)
      }
      await evaluate('window.workoutAccess.completeRequest()')
      await wait(() => evaluate('typeof window.workoutAccess.beginSummary==="function"'))
      await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
      await evaluate('window.workoutAccess.beginSummary()')
      await evaluate('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
      const frames = await evaluate('window.recordFooter=false;window.footerFrames')
      assert.ok(frames.length > 4)
      assert.ok(frames.every(frame=>frame.same && frame.sameButton && frame.locked && frame.height===frames[0].height && frame.color===frames[0].color &&
        ['+ 유산소 추가,운동 종료 중', '+ 유산소 추가,운동 종료 및 요약'].includes(frame.labels.join())),
        JSON.stringify([...new Set(frames.map(frame=>JSON.stringify(frame)))]))
      assert.equal(await evaluate('window.workoutAccess.requests.length'),phase === 'footer-cardio' ? 2 : 1)
      assert.equal(await evaluate('new Set(window.workoutAccess.requests).size'),1)
      assert.equal(await evaluate('window.workoutAccess.read()'),null)
      assert.equal(await evaluate('JSON.parse(window.workoutAccess.requests[0]).snapshot.performedSets.length'),1)
      await evaluate('window.workoutAccess.showSummary()')
      await wait(() => evaluate('document.querySelector("main h1")?.textContent==="운동 기록 요약" && !document.querySelector("[data-workout-frame]")'))
    }
    assert.ok(await accessible('heading', '운동 기록 요약'))

    await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 565, deviceScaleFactor: 1, mobile: true })
    await navigate(origin + '/boundary?surface=cardio')
    await wait(() => evaluate('!!window.cardioSurface'))
    const topDialog = 'dialog[open]:not(:has(dialog[open]))'
    const clickInDialog = label => evaluate(`[...document.querySelectorAll('${topDialog} button')].find(b=>b.textContent.trim()===${JSON.stringify(label)}).click()`)
    const dialogLayout = () => evaluate(`(() => {
      const d=document.querySelector('${topDialog}'),s=getComputedStyle(d);
      return [s.borderRadius,s.padding,getComputedStyle(d.firstElementChild).marginBottom,
        d.getBoundingClientRect().width<=innerWidth,d.clientHeight<=innerHeight];
    })()`)
    for (const phase of ['add','replace']) {
      await evaluate(`window.cardioSurface.setModal('${phase}')`)
      await wait(() => evaluate(`!!document.querySelector('${topDialog} [data-search-state="EDITING"] [role="list"] li')`))
      assert.deepEqual(await dialogLayout(),['5px','16px','16px',true,true])
      assert.equal(await evaluate(`(() => {const list=document.querySelector('${topDialog} [role="list"]');list.scrollTop=60;return list.scrollTop>0})()`),true)
      await evaluate(`document.querySelector('${topDialog} [role="list"] li button').click()`)
      await wait(() => evaluate(`!document.querySelector('${topDialog}') && !!window.cardioSurface.selected`))
    }
    const rowStyle = selector => evaluate(`(() => {
      const rows=[...document.querySelectorAll(${JSON.stringify(selector)})];
      return rows.map(button => {const row=button.parentElement,s=getComputedStyle(row);return [s.backgroundColor,s.borderRadius,s.minHeight,s.alignItems]});
    })()`)
    const actualRows = await rowStyle('button[aria-label="실제 활동 시간 수정"], button[aria-label="실제 거리 수정"]')
    for (const phase of ['cardio-add','cardio-edit']) {
      await evaluate(`window.cardioSurface.setModal('${phase}')`)
      await wait(() => evaluate(`!!document.querySelector('${topDialog}')`))
      if (phase==='cardio-add') await evaluate(`document.querySelector('${topDialog} [aria-label="표준 유산소 목록"] li button').click()`)
      const targetButtons = `${topDialog} button[aria-label="목표 시간 수정"], ${topDialog} button[aria-label="목표 거리 수정"]`
      await wait(() => evaluate(`document.querySelectorAll(${JSON.stringify(targetButtons)}).length===2`))
      assert.deepEqual(await rowStyle(targetButtons),actualRows)
      assert.deepEqual(await evaluate(`(() => {
        const d=document.querySelector('${topDialog}'), card=getComputedStyle(d.querySelector('.app-card')), actions=d.querySelector('[data-dialog-actions]');
        return [card.borderRadius,card.padding,getComputedStyle(actions).gap,...Array.from(actions.children,b=>[getComputedStyle(b).borderRadius,b.getBoundingClientRect().height])];
      })()`),['5px','12px','8px',['999px',48],['999px',48]])
      await clickInDialog(phase==='cardio-add'?'취소':'유산소 변경 적용')
      await wait(() => evaluate(`!document.querySelector('${topDialog}')`))
    }
    assert.equal(await evaluate('window.cardioSurface.plan.targetDistanceKm'),'3.234567')
    await evaluate(`document.querySelector('button[aria-label="실제 거리 수정"]').click()`)
    await wait(() => evaluate(`!!document.querySelector('${topDialog}')`))
    assert.deepEqual((await dialogLayout()).slice(0,3),['5px','23px','22px'])
    await clickInDialog('직접 입력')
    const editDecimal = async value => {
      await wait(() => evaluate(`!!document.querySelector('${topDialog} input')`))
      await evaluate(`{const field=document.querySelector('${topDialog} input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(field,${JSON.stringify(value)});field.dispatchEvent(new Event('input',{bubbles:true}))}`)
      await clickInDialog('확인')
      await wait(() => evaluate(`!document.querySelector('${topDialog}')`))
    }
    await editDecimal('3.345678')
    assert.equal(await evaluate('window.cardioSurface.draft.distance'),'3.345678')
    assert.equal(await evaluate(`(() => {
      const row=document.querySelector('button[aria-label="실제 거리 수정"]').parentElement;
      const number=row.querySelector('strong [data-numeric-value="modified"]');
      return number.textContent==='3.3' && number.parentElement.textContent==='3.3 km' &&
        getComputedStyle(number).color!==getComputedStyle(number.parentElement).color && !row.textContent.includes('수정');
    })()`),true)
    const speedStyle = () => evaluate(`(() => {const b=document.querySelector('button[aria-label="실제 평균 속도 (km/h)"]');
      return [getComputedStyle(b).color,getComputedStyle(b.querySelector('small')).color,getComputedStyle(b.closest('div').parentElement.querySelector('span')).color];})()`)
    const originalSpeedStyle = await speedStyle()
    await evaluate(`document.querySelector('button[aria-label="실제 평균 속도 (km/h)"]').click()`)
    await wait(() => evaluate(`!!document.querySelector('${topDialog}')`))
    await clickInDialog('직접 입력')
    await editDecimal('0')
    assert.equal(await evaluate('window.cardioSurface.draft.speed'),'0')
    assert.deepEqual(await speedStyle(),originalSpeedStyle)
    assert.equal(await evaluate(`(() => {const b=document.querySelector('button[aria-label="실제 평균 속도 (km/h)"]');
      const speed=b.querySelector('[data-numeric-value="modified"]'),distance=document.querySelector('button[aria-label="실제 거리 수정"]').parentElement.querySelector('[data-numeric-value="modified"]');
      return b.textContent==='0.0 km/h' && speed.textContent==='0.0' && getComputedStyle(speed).color===getComputedStyle(distance).color &&
        getComputedStyle(speed).color!==getComputedStyle(b.querySelector('small')).color &&
        !document.querySelector('button[aria-label="평균 심박수 (BPM)"] [data-numeric-value="modified"]') && !document.body.innerText.includes('수정됨');})()`),true)
    const actualGrid = '[aria-label="실제 완료 기록"]'
    {
      const view = 'completed'
      await evaluate(`window.cardioSurface.setView('${view}')`)
      await wait(() => evaluate(`!!document.querySelector('${actualGrid}')`))
      assert.equal(await evaluate(`(() => {const grid=document.querySelector('${actualGrid}');const values=grid.querySelectorAll('[data-numeric-value="modified"]');
        return values.length===1 && values[0].textContent==='20:30' && grid.querySelector('dt [data-kind="corrected"]').textContent==='(수정됨)' && !/자동 기록|자동 측정 원본/.test(grid.textContent)})()`),true)
      assert.deepEqual(await evaluate(`(() => {const card = document.querySelector('${actualGrid}').parentElement;
        return [getComputedStyle(card).borderRadius, getComputedStyle(card).padding];})()`), ['5px','12px'])
    }
    for (const view of ['summary','detail']) {
      await evaluate(`window.cardioSurface.setView('${view}')`)
      const recordGrid = `[aria-label="유산소 수행"] ${actualGrid}`
      await wait(() => evaluate(`!!document.querySelector('${recordGrid}')`))
      const measurements = await evaluate(`document.querySelector('${recordGrid}').textContent`)
      assert.match(measurements, /실제 활동 시간20:30실제 거리3\.234567 km.*평균 속도6\.1 km\/h실제 경사도—/)
      assert.doesNotMatch(measurements, /자동 기록|자동 측정 원본|직접 입력 거리|수정됨|평균 심박수|BPM/)
    }
    await evaluate(`document.querySelector('button[aria-label="운동 기록 메뉴"]').click()`)
    await evaluate(`(${findButton('기록 정정')}).click()`)
    await evaluate(`document.querySelector('[aria-label="유산소 수행"] button[aria-expanded="false"]').click()`)
    await evaluate(`document.querySelector('button[aria-label="실제 활동 시간 편집"]').click()`)
    await wait(() => evaluate('!!document.querySelector(".duration-wheels")'))
    assert.ok(await accessible('button', '실제 활동 시간 편집'))
    assert.match(await evaluate('document.querySelector(\'[aria-label="수행 정정"]\').textContent'), /자동 측정 원본 00:20:00.*자동 기록으로 복원/)
    assert.match(await evaluate('document.querySelector(".duration-wheels").textContent'), /30 초/)
    assert.equal(await evaluate(`(() => {
      const bpm = document.querySelector('button[aria-label="평균 심박수 (BPM)"]')
      return bpm?.disabled && !bpm.textContent.includes('142')
    })()`), true)
    await evaluate(`document.querySelector('button[aria-label="평균 심박수 (BPM)"]').click()`)
    assert.equal(await evaluate(`!!document.querySelector('${topDialog}')`), false)
    await evaluate(`document.querySelector('button[aria-label="실제 경사도 (%)"]').click()`)
    await clickInDialog('직접 입력')
    await editDecimal('3.125')
    await evaluate(`(${findButton('적용')}).click()`)
    assert.equal(await evaluate('!!window.cardioSurface.correction'),false)
    await evaluate(`(${findButton('변경사항 저장')}).click()`)
    await wait(() => evaluate('!!window.cardioSurface.correction'))
    assert.deepEqual(await evaluate(`(({activeMs,distanceKm,averageBpm,measurement})=>({activeMs,distanceKm,averageBpm,measurement}))(window.cardioSurface.correction)`),
      {measurement:{actualInclinePercent:'3.125'}}, 'an incline correction omits disabled BPM and preserves untouched precise measurements')
    await t.test('actual cardio fields fit all three record views and restore only inside the time editor', async () => {
      for (const width of [320, 393, 430]) {
        await send('Emulation.setDeviceMetricsOverride', { width, height: 852, deviceScaleFactor: 1, mobile: true })
        assert.equal(await evaluate(`window.cardioSurface.checkCardioRecord(${width})`), 24)
      }
      await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      assert.equal(await evaluate('window.cardioSurface.checkCardioTimeEditing()'), true)
      if (process.env.OVERLOAD_CAPTURE_CARDIO_GRID === '1') {
        const evidence = resolve('logs/b04-cardio')
        await mkdir(evidence, { recursive: true })
        const capture = async (view, scenario, width) => {
          await evaluate(`(async () => {
            window.cardioSurface.setView('${view}'); window.cardioSurface.setScenario('${scenario}');
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
            await document.fonts.ready;
            document.querySelector('${actualGrid}').scrollIntoView({block:'nearest'});
            await new Promise(requestAnimationFrame);
          })()`)
          const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false })
          await writeFile(resolve(evidence, `${view}-${scenario}-${width}.png`), Buffer.from(shot.data, 'base64'))
        }
        for (const view of ['completed', 'summary', 'detail']) {
          for (const scenario of ['default', 'bike', 'outdoor', 'stairs', 'other']) await capture(view, scenario, 393)
        }
        await send('Emulation.setDeviceMetricsOverride', { width: 320, height: 852, deviceScaleFactor: 1, mobile: true })
        for (const view of ['completed', 'summary', 'detail']) await capture(view, 'long', 320)
        await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 1, mobile: true })
      }
    })
    await t.test('fixed IndexedDB snapshot survives another completion and FINISH', async () => {
      const frozen = await evaluate(`window.loadFrozenCardio().then(m => m.checkFrozenCardio())`)
      assert.deepEqual(frozen, { times: [[1124,1000,false], [1500,2000,false]], snapshotActiveMs: 1000, exactFinish: true, otherEpoch: null, otherGeneration: null })
    })
    await t.test('home and record requests track different session scopes while overlapping', async () => {
      await navigate(origin + '/boundary')
      await wait(() => evaluate('typeof window.startOverviewProbe === "function"'))
      for (const independent of [true, false]) {
        await evaluate(`window.startOverviewProbe(${independent})`)
        await wait(() => evaluate('window.overviewProbe.requests.length === 1'))
        await evaluate('window.overviewProbe.showRecords()')
        await wait(() => evaluate(`!!document.querySelector('[aria-label="운동 기록·분석"]')?.getClientRects().length`))
        await wait(() => evaluate('window.overviewProbe.requests.length === 2'))
        await evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
        const requests = await evaluate('window.overviewProbe.requests.map(({path,userId,method,body,signal})=>({path,userId,method,body,aborted:signal.aborted}))')
        assert.equal(requests.length, 2)
        assert.match(requests[0].path, /^\/api\/v1\/statistics\/overview\?fromDate=.+&toDateExclusive=/)
        assert.equal(requests[0].method, 'GET')
        assert.equal(requests[0].aborted, false)
        assert.deepEqual(requests[1], { ...requests[0], path: requests[0].path + '&sessionScope=GENERAL' })
        await evaluate('window.overviewProbe.requests.forEach(request=>request.resolve())')
        await wait(() => evaluate('document.querySelector(".statistics")?.innerText.includes("7세트")'))
      }
    })
    await t.test('real IndexedDB preserves current scoped workouts and the catalog keeps distinct alias choices', async () => {
      await navigate(origin + '/tests/fixtures/standard-catalog.html')
      const result = await wait(async () => {
        const state = await evaluate('window.catalogResult')
        return state && state.status !== 'RUNNING' ? state : null
      })
      assert.equal(result.status, 'UI_READY', result.error)
      const search = '.exercise-search input[type=search]'
      await wait(() => evaluate(`!!document.querySelector('${search}')`))
      await evaluate(`(() => {
        const input = document.querySelector('${search}');
        input.focus();
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '공통 별칭');
        input.dispatchEvent(new Event('input', {bubbles:true}));
      })()`)
      const items = 'ul[aria-label="표준 운동 목록"] li'
      await wait(() => evaluate(`document.querySelectorAll('${items}').length === 2`))
      await evaluate(`document.querySelector('${search}').dispatchEvent(new KeyboardEvent('keydown', {
        key:'Enter', keyCode:229, isComposing:true, bubbles:true,
      }))`)
      assert.equal(await evaluate('document.querySelector("#selected").textContent'), '')
      await evaluate(`[...document.querySelectorAll('${items} button:first-child')].find(button=>button.textContent.includes('덤벨 벤치프레스')).click()`)
      await wait(() => evaluate(`document.querySelector('#selected').textContent === '40000000-1111-4222-8333-000000000002'`))
    })
  } catch(error){if(ws?.readyState===1){try{console.error('Boundary DOM:',await evaluate('document.body.innerText'));console.error('Boundary requests:',await evaluate('window.boundaryRequests'))}catch{}}throw error} finally {
    if (ws?.readyState === 1) { try { await send('Browser.close') } catch { /* closed */ } }
    if (browser?.exitCode === null) await new Promise(r => browser.once('exit', r))
    ws?.close(); await server.close()
    const own = relative(directory, profile)
    assert(!isAbsolute(own) && /^overload-workspace-[a-zA-Z0-9]+$/.test(own))
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  }
}
