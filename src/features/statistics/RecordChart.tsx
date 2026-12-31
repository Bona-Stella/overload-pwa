import { Glyph } from '../../components/icons/Glyph.tsx'
import { Bar, BarChart, CartesianGrid, DefaultZIndexes, LabelList, Line, LineChart, ReferenceDot, Tooltip, XAxis, YAxis, ZIndexLayer, usePlotArea, useXAxisScale, useYAxisScale } from 'recharts'
import { useLayoutEffect, useRef, useState } from 'react'
import { RecordGauge } from './RecordGauge.tsx'

export type RecordChartPoint = { id: string; label: string; value: string | null; series?: string; timestamp?: number; start?: boolean }

function SelectedPointArea({ data, selectedId }: { data: RecordChartPoint[]; selectedId?: string }) {
  const plot = usePlotArea()
  const scale = useXAxisScale()
  const selected = data.find(point => point.id === selectedId && point.value !== null)
  const center = selected && scale?.(selected.timestamp ?? selected.label)
  if (!plot || center === undefined) return null
  const column = plot.width / new Set(data.map(point => point.timestamp ?? point.label)).size
  const left = Math.max(plot.x, center - column / 2)
  const right = Math.min(plot.x + plot.width, center + column / 2)
  return <rect className="record-chart-selection" data-chart-selection={selectedId} x={left} y={plot.y}
    width={Math.max(0, right - left)} height={plot.height} pointerEvents="none" aria-hidden="true" />
}

/** Drawn here because a chart Line makes its dots again on every update, which drops the keyboard focus. */
function SelectablePoints({ points, unit, selectedId, onSelect, onPreview }: {
  points: (RecordChartPoint & { plot: number | null })[]; unit: string; selectedId?: string
  onSelect?: (id: string) => void; onPreview?: (id: string) => void
}) {
  const x = useXAxisScale(), y = useYAxisScale()
  return points.map(point => {
    const cx = x?.(point.timestamp ?? point.label), cy = point.plot === null ? undefined : y?.(point.plot)
    if (cx === undefined || cy === undefined) return null
    const selected = point.id === selectedId
    return <g key={point.id} role="button" tabIndex={0} aria-pressed={selected} aria-label={point.label + (point.start ? ' · 첫 기록' : '') + ' · ' + point.value + unit}
      data-chart-point={point.id} cursor="pointer" onClick={() => onSelect?.(point.id)}
      onPointerEnter={event => { if (event.pointerType === 'mouse') onPreview?.(point.id) }}
      onKeyDown={event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        onSelect?.(point.id)
      }}>
      <circle cx={cx} cy={cy} r={11} fill="transparent" />
      <circle cx={cx} cy={cy} r={selected ? 5 : 4} fill={selected ? 'var(--chart-primary)' : point.start ? 'var(--text-primary)' : 'var(--surface-card)'} stroke="var(--chart-primary)" strokeWidth={2} />
      {selected && points.some(other => other.id !== point.id && other.timestamp === point.timestamp && other.plot === point.plot && (point.timestamp !== undefined || other.label === point.label)) &&
        <ZIndexLayer zIndex={DefaultZIndexes.activeDot}><circle cx={cx} cy={cy} r={5} fill="var(--chart-primary)" stroke="var(--chart-primary)" strokeWidth={2} pointerEvents="none" aria-hidden="true" /></ZIndexLayer>}
    </g>
  })
}

/** Shared rendering only. Original decimal strings remain the source for labels and tooltips. */
export function RecordChart({ data, kind = 'bar', unit, label, maximum, guide, compact = false, timeZone, selectedId, onPointSelect, onPointPreview }: {
  data: RecordChartPoint[]; kind?: 'bar' | 'line' | 'horizontal'; unit: string; label: string; maximum?: number; guide?: number; compact?: boolean; timeZone?: string
  selectedId?: string; onPointSelect?: (id: string) => void; onPointPreview?: (id: string) => void
}) {
  const [pointerFocus,setPointerFocus]=useState(false)
  const canvas = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const height = compact ? guide === undefined ? 20 : 36 : 220
  const gauge = compact && kind === 'horizontal'
  useLayoutEffect(() => {
    const element = canvas.current
    if (!element || gauge) return
    const measure = () => {
      const measured = Math.round(element.getBoundingClientRect().width)
      if (measured > 0) setWidth(measured)
    }
    measure()
    const resize = new ResizeObserver(measure)
    resize.observe(element)
    return () => resize.disconnect()
  }, [gauge])
  const points = data.map(point => ({ ...point, raw:point.value, plot:point.value===null?null:maximum===undefined?Number(point.value):Math.min(maximum,Number(point.value)) }))
  const seriesCounts = new Map<string | undefined, number>()
  if (kind === 'line') {
    for (const point of points) if (point.plot !== null) seriesCounts.set(point.series, (seriesCounts.get(point.series) ?? 0) + 1)
  }
  const series = [...seriesCounts].filter(([, count]) => count > 1).map(([id]) => id)
  const tick=(value:number)=>value.toLocaleString('ko-KR',{notation:Math.abs(value)>=10000?'compact':'standard',maximumFractionDigits:1})
  const axis={stroke:'var(--text-muted)',tick:{fill:'var(--text-muted)',fontSize:10},tickLine:false,axisLine:{stroke:'var(--border-subtle)'}}
  if (gauge) return <RecordGauge data={data} unit={unit} label={label} maximum={maximum} guide={guide} />
  return <div className={'record-chart'+(compact?' record-chart-compact':'')} role={onPointSelect ? "group" : "img"} aria-label={label} data-chart-kind={kind} data-pointer-focus={pointerFocus||undefined} onPointerDownCapture={()=>setPointerFocus(true)} onKeyDownCapture={()=>setPointerFocus(false)} onBlurCapture={event=>{if(!(event.relatedTarget instanceof Node)||!event.currentTarget.contains(event.relatedTarget))setPointerFocus(false)}}>
    <div className="record-chart-canvas" ref={canvas} style={{height,minWidth:0}}>
      {width > 0 && (kind==='line'?<LineChart width={width} height={height} data={points} accessibilityLayer={!onPointSelect} margin={{top:14,right:18,bottom:4,left:0}}>
          <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false}/><XAxis {...axis} dataKey={points.some(p=>p.timestamp!==undefined)?"timestamp":"label"} type={points.some(p=>p.timestamp!==undefined)?"number":"category"} scale={points.some(p=>p.timestamp!==undefined)?"time":"auto"} domain={['dataMin','dataMax']} minTickGap={26} tickFormatter={points.some(p=>p.timestamp!==undefined)?value=>new Intl.DateTimeFormat('ko-KR',{month:'numeric',day:'numeric',timeZone}).format(new Date(value)):undefined}/><YAxis {...axis} width={44} tickFormatter={tick} domain={['auto','auto']}/>
          <SelectedPointArea data={data} selectedId={selectedId} />
          {series.map(id => <Line key={id} type="linear" dataKey={(point: (typeof points)[number]) => point.series === id ? point.plot : null}
            stroke="var(--chart-primary)" strokeWidth={2} dot={false} activeDot={false} isAnimationActive={false} connectNulls />)}
          <Line type="linear" dataKey="plot" stroke="none" dot={false} activeDot={false} isAnimationActive={false} />
          <ZIndexLayer zIndex={DefaultZIndexes.scatter}><SelectablePoints points={points} unit={unit} selectedId={selectedId} onSelect={onPointSelect} onPreview={onPointPreview} /></ZIndexLayer>
        </LineChart>:<BarChart width={width} height={height} data={points} layout={kind==='horizontal'?'vertical':'horizontal'} margin={compact?{top:guide===undefined?0:14,right:0,bottom:0,left:0}:{top:20,right:8,bottom:4,left:0}} barSize={kind==='horizontal'?8:22}>
          {!compact&&<CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false}/>}
          <XAxis {...axis} hide={compact} type={kind==='horizontal'?'number':'category'} dataKey={kind==='horizontal'?undefined:'label'} domain={kind==='horizontal'?[0,maximum??'auto']:undefined} allowDataOverflow tickFormatter={kind==='horizontal'?tick:undefined}/>
          <YAxis {...axis} hide={compact} type={kind==='horizontal'?'category':'number'} dataKey={kind==='horizontal'?'label':undefined} width={kind==='horizontal'?90:44} tickFormatter={kind==='horizontal'?undefined:tick}/>
          <Tooltip cursor={{fill:'var(--accent-soft)'}} content={({active,payload})=>active&&payload?.length?<div className="record-chart-tooltip">{payload[0].payload.label} · {payload[0].payload.raw===null?'확인 불가':payload[0].payload.raw+unit}</div>:null}/>
          <Bar radius={kind==='horizontal'?0:4} dataKey="plot" fill="var(--chart-primary)" background={compact?{fill:'var(--surface-input)'}:false} isAnimationActive={false}>{!compact&&<LabelList dataKey="raw" position="top" fill="var(--text-primary)" fontSize={10} formatter={value=>value===null?'?':String(value)}/>}</Bar>
          {guide!==undefined&&data.map(p=><ReferenceDot key={p.id} x={guide} y={p.label} r={0} shape={({ cx = 0, cy = 0 }) =>
            <g transform={`translate(${cx - 5} ${cy - 14})`} fontSize={10} color="var(--text-muted)"><Glyph name="guide" /></g>}/>)}
        </BarChart>)}
    </div>
    {!compact&&data.some(p=>p.value===null)&&<p className="muted small">{data.filter(p=>p.value===null).map(p=>p.label).join(' · ')} · 확인 불가</p>}
    <ul className="sr-only" aria-label={label+' 수치'}>{data.map(p=><li key={p.id}>{p.label}: {p.value===null?'확인 불가':p.value+unit}{guide!==undefined?' · 권장 시작점 '+guide+unit:''}</li>)}</ul>
  </div>
}
