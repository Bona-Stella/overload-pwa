import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { SpotlightReveal } from '../../../src/components/spotlight/SpotlightGuide.tsx'
import { GuideRun } from '../../../src/features/guides/GuideRun.tsx'
import { prepareGuide } from '../../../src/features/guides/guide-run.ts'
import type { ExampleProps, GuideKind, GuideResult } from '../../../src/features/guides/guide-run.ts'
import { AppShell } from '../../../src/app/AppShell.tsx'
import { Button, Card } from '../../../src/components/ui.tsx'

const names = { home: '홈', routine: '루틴 및 주간 일정', workout: '운동 수행', records: '운동 기록' }
const counts = { home: 3, routine: 5, workout: 6, records: 4 }
const guides = Object.keys(names) as GuideKind[]
const cases = {
  module: '모듈 로드 실패', before: '표시 전 오류', after: '표시 후 오류', delay: '대상 일시 소실',
  replace: '대상 교체', missing: '대상 영구 소실', cancel: '호출자 취소', unmount: '언마운트',
}
type Run = { guide: GuideKind; step: number; test?: string; controller: AbortController }
function request(guide: GuideKind, step = 1, test?: string): Run {
  return { guide, step, test, controller: new AbortController() }
}
function fromAddress() {
  const query = new URLSearchParams(location.search)
  const name = guides.find(key => query.get('guide') === key)
  const step = Number(query.get('step')) || 1
  if (name && Number.isInteger(step) && step > 0 && step <= counts[name]) return request(name, step, query.get('test') ?? '')
}

function loader({ step, test }: Run) {
  return async (guide: GuideKind) => {
    if (test === 'module') throw Error('Synthetic module failure')
    const Screen = await prepareGuide(guide)
    return function Entry(props: ExampleProps) {
      const [entered, enter] = useState(step === 1)
      const [broken, fail] = useState(false)
      useLayoutEffect(() => {
        if (!entered) { props.move(step); enter(true) }
      }, [entered, props])
      useEffect(() => {
        if (!test) return
        const timer = setTimeout(() => {
          if (test === 'after') fail(true)
          const target = document.querySelector<HTMLElement>('[data-guide-step] [data-click-action="start"]')
          if (test === 'replace' && target) {
            const replacement = target.cloneNode(true) as HTMLElement
            replacement.dataset.replaced = 'true'
            target.replaceWith(replacement)
          }
          if ((test === 'delay' || test === 'missing') && target) {
            target.hidden = true
            if (test === 'delay') setTimeout(() => { target.hidden = false }, 280)
          }
        }, 450)
        return () => clearTimeout(timer)
      }, [])
      if (broken || test === 'before') throw Error('Synthetic render failure')
      return entered ? <Screen {...props} /> : null
    }
  }
}

function Session({ run, exit, unmount }: { run: Run; exit: (result: GuideResult) => void; unmount: () => void }) {
  const [prepare] = useState(() => loader(run))
  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (event.altKey && event.code === 'KeyQ') run.controller.abort()
      if (event.altKey && event.code === 'KeyU') unmount()
    }
    window.addEventListener('keydown', keys)
    const timer = setTimeout(() => {
      if (run.test === 'cancel') run.controller.abort()
      if (run.test === 'unmount') unmount()
    }, 1000)
    return () => { clearTimeout(timer); window.removeEventListener('keydown', keys) }
  }, [run, unmount])
  return <GuideRun guide={run.guide} source="MANUAL" prepare={run.step === 1 && !run.test ? undefined : prepare} onExit={exit} signal={run.controller.signal} />
}

export default function GuideLab() {
  const [run, start] = useState(fromAddress)
  const [history, record] = useState<GuideResult[]>([])
  const last = useRef<Run | undefined>(undefined)
  const [clicks, count] = useState(0)
  const launch = (value: Run) => { last.current = value; start(value) }
  const result = history.at(-1)
  return <>
    <AppShell authenticated focused tab="home" onNavigate={() => {}}>
      <div className="stack">
        <h1>스팟라이트 검수</h1>
        <p className="muted small">제품용 합성 화면 · Alt+Q 취소 · Alt+U 제거</p>
        <output data-count={history.length} data-result={result?.reason} data-clicks={clicks}>
          {result ? JSON.stringify(result) : '가이드와 시작 단계를 선택하세요.'}
        </output>
        {result && <Button onClick={() => launch(request(result.guide, last.current?.step))}>다시 실행</Button>}
        {guides.map(key => <Card key={key}>
          <h2>{names[key]}</h2>
          <Button variant="primary" data-start={key} onClick={() => launch(request(key))}>처음부터</Button>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {Array.from({ length: counts[key] }, (_, i) => <Button key={i} data-direct={key + (i + 1)}
              onClick={() => launch(request(key, i + 1))}>{i + 1}단계</Button>)}
          </div>
        </Card>)}
        <Card><h2>복귀 확인</h2>
          {Object.entries(cases).map(([test, name]) =>
            <Button key={test} data-test={test} onClick={() => launch(request('home', 3, test))}>{name}</Button>)}
        </Card>
        <Button data-origin onClick={() => count(value => value + 1)}>원화면 입력 확인 · {clicks}</Button>
      </div>
    </AppShell>
    {!run && result?.shown && !['failure', 'cancel'].includes(result.reason) && <SpotlightReveal />}
    {run && <Session run={run} exit={result => { record(rows => [...rows, result]); start(undefined) }} unmount={() => start(undefined)} />}
  </>
}
