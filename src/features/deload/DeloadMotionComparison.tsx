import { useEffect, useRef, useState } from 'react'
import type { ComponentType, MouseEvent } from 'react'
import { Button, Card } from '../../components/ui.tsx'
import { DeloadAnalysisSettings } from './DeloadAnalysisSettings.tsx'
import type { DeloadSettingsProps, FoldItemProps, FoldMode } from './DeloadAnalysisSettings.tsx'
import type { HomeAnalysis } from './api.ts'
import { defaultDeloadPolicy } from './policy.ts'

const choices = {
  A: 'A · 높이 전환',
  B: 'B · 자체 FLIP',
  C: 'C · Motion',
  D: 'D · 즉시 배치',
} satisfies Record<FoldMode, string>
const initialAnalysis: HomeAnalysis = {
  userId: 'motion-review', dataGeneration: 'motion-review', enabled: true, version: '0', timeZone: null,
  calculationStatus: 'INITIAL', epochInitialWeeks: { numerator: '0', denominator: '1' }, confirmedWeeks: null,
  recommendationThreshold: { numerator: '8', denominator: '1' }, recommendationReady: false,
  policy: { version: '0', ...defaultDeloadPolicy },
}
type FoldSamples = { input: number[]; firstFrame: number[]; frames: number[]; interrupted: number }
const percentile = (values: number[], fraction: number) => {
  if (!values.length) return '—'
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.ceil(sorted.length * fraction) - 1].toFixed(1)
}

export function DeloadMotionComparison({ onBack, onExitGuard }: Pick<DeloadSettingsProps, 'onBack' | 'onExitGuard'>) {
  const [analysis, setAnalysis] = useState(initialAnalysis)
  const [mode, setMode] = useState<FoldMode>('A')
  const [MotionItem, setMotionItem] = useState<ComponentType<FoldItemProps>>()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [showTargets, setShowTargets] = useState(false)
  const [hit, setHit] = useState('')
  const [measuring, setMeasuring] = useState(false)
  const [result, setResult] = useState<FoldSamples>()
  const latestChoice = useRef(0)
  const firstRects = useRef<Map<HTMLElement, DOMRect> | null>(null)
  const animations = useRef<Animation[]>([])
  const inputTime = useRef<number | null>(null)
  const frameRequest = useRef(0)
  const samples = useRef<FoldSamples | null>(null)

  useEffect(() => () => {
    latestChoice.current++
    animations.current.forEach(animation => animation.cancel())
    cancelAnimationFrame(frameRequest.current)
  }, [])

  async function select(next: FoldMode) {
    const request = ++latestChoice.current
    setError(false)
    setResult(undefined)
    if (next === 'C' && !MotionItem) {
      setLoading(true)
      try {
        const module = await import('./DeloadMotionLayout.tsx')
        if (request !== latestChoice.current) return
        setMotionItem(() => module.MotionFoldItem)
      } catch {
        if (request === latestChoice.current) { setError(true); setLoading(false) }
        return
      }
    }
    if (request !== latestChoice.current) return
    animations.current.forEach(animation => animation.cancel())
    animations.current = []
    firstRects.current = null
    setLoading(false)
    setMode(next)
  }

  function beforeToggle(page: HTMLElement, event?: MouseEvent<HTMLButtonElement>) {
    if (event && showTargets) setHit(`${event.currentTarget.ariaLabel} · ${Math.round(event.clientX)}, ${Math.round(event.clientY)}`)
    if (event && samples.current) inputTime.current = event.timeStamp
    if (mode !== 'B' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const nodes = Array.from(page.querySelectorAll<HTMLElement>('[data-fold-item]'))
    firstRects.current = new Map(nodes.map(node => [node, node.getBoundingClientRect()]))
    animations.current.forEach(animation => animation.cancel())
    animations.current = []
  }

  function afterToggle() {
    const snapshot = firstRects.current
    firstRects.current = null
    if (snapshot) {
      const finalRects = Array.from(snapshot, ([node, before]) => ({ node, before, after: node.getBoundingClientRect() }))
      for (const { node, before, after } of finalRects) {
        const x = before.left - after.left
        const y = before.top - after.top
        const scale = node.dataset.foldItem === 'surface' ? before.height / after.height : 1
        if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5 && Math.abs(scale - 1) < 0.005) continue
        animations.current.push(node.animate([
          { transform: `translate(${x}px, ${y}px) scaleY(${scale})`, transformOrigin: 'top left' },
          { transform: 'translate(0, 0)', transformOrigin: 'top left' },
        ], { duration: 190, easing: 'ease' }))
      }
    }
    const run = samples.current
    const start = inputTime.current
    inputTime.current = null
    if (!run || start === null) return
    run.input.push(Math.max(0, performance.now() - start))
    if (frameRequest.current) {
      cancelAnimationFrame(frameRequest.current)
      run.interrupted++
    }
    let first: number | undefined
    let previous = 0
    const frame = (at: number) => {
      frameRequest.current = 0
      if (samples.current !== run) return
      if (first === undefined) {
        first = at
        run.firstFrame.push(Math.max(0, performance.now() - start))
      } else {
        run.frames.push(at - previous)
      }
      previous = at
      if (at - first < 230) frameRequest.current = requestAnimationFrame(frame)
    }
    frameRequest.current = requestAnimationFrame(frame)
  }

  function toggleProbe() {
    if (samples.current) {
      setResult(samples.current)
      samples.current = null
      cancelAnimationFrame(frameRequest.current)
      frameRequest.current = 0
    } else {
      setResult(undefined)
      setShowTargets(false)
      samples.current = { input: [], firstFrame: [], frames: [], interrupted: 0 }
    }
    setMeasuring(!!samples.current)
  }

  const tools = <Card aria-label="슬라이더 동작 비교">
    <p className="muted small">검수용 기본값을 사용해요. 변경은 이 화면에서만 연습할 수 있어요.</p>
    <label>전환 방식
      <select aria-label="전환 방식" value={loading ? 'C' : mode} disabled={measuring}
        onChange={event => void select(event.currentTarget.value as FoldMode)}>
        {Object.entries(choices).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    {loading && <p role="status">Motion을 불러오는 중이에요.</p>}
    {error && <p role="alert">Motion을 불러오지 못했어요. 다시 선택해 주세요.</p>}
    <div className="stack">
      <Button shape="control" aria-pressed={showTargets} disabled={measuring}
        onClick={() => { setShowTargets(value => !value); setHit('') }}>터치 범위 표시</Button>
      <Button disabled={loading} onClick={toggleProbe}>{measuring ? '계측 종료' : '계측 시작'}</Button>
    </div>
    {showTargets && hit && <p className="muted small" role="status">{hit}</p>}
    {measuring && <p className="muted small">같은 항목을 몇 차례 열고 닫은 뒤 계측을 종료해 주세요.</p>}
    {result && <p className="muted small" role="status">
      {choices[mode]} · 반영 {result.input.length}회 · 중간 재조작 {result.interrupted}회<br />
      탭→상태 중앙값 {percentile(result.input, 0.5)}ms · 탭→다음 프레임 콜백 {percentile(result.firstFrame, 0.5)}ms<br />
      프레임 간격 중앙값 {percentile(result.frames, 0.5)}ms · p95 {percentile(result.frames, 0.95)}ms · 25ms 초과 {result.frames.filter(ms => ms > 25).length}회
    </p>}
  </Card>

  return <DeloadAnalysisSettings training={{ analysis, period: null, analysisPending: false, loading: false, refresh: () => {} }}
    controls={{
      busy: null, issue: null, changeUncertain: null, clearIssue: () => {},
      setting: async (_value, enabled) => { setAnalysis(current => ({ ...current, enabled })); return true },
      savePolicy: async (_version, values) => {
        setAnalysis(current => ({ ...current, policy: { ...values, version: String(Number(current.policy.version) + 1) } }))
        return 'saved'
      },
      reviewPolicy: async () => analysis.policy, returnToGeneral: async () => false,
    }} onBack={onBack} onExitGuard={onExitGuard}
    foldReview={{ mode, Item: mode === 'C' ? MotionItem : undefined, tools, showTargets, beforeToggle, afterToggle }} />
}
