import { useRef, useState } from 'react'
import { usePageRead } from '../../app/usePageRead.ts'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { RefreshButton } from '../../components/common-ui/RefreshButton.tsx'
import { SessionRecordCard } from '../history/RecordFeed.tsx'
import { boundaryError } from '../home/load.ts'
import type { Scope, Session } from '../workout-online/types.ts'
import type { DeloadApi, HistoryPeriod, Period } from './api.ts'
import type { DeloadRecordsState } from './useDeloadRecords.ts'
import { deloadRecordRow, methodLabel, shortDate, splitLabel } from './presentation.ts'
import styles from './Deload.module.css'

export function DeloadSessionRecords({ records, failed, retry, onOpen, recent = false }: {
  records?: Session[]; failed?: boolean; retry?: () => void; onOpen: (id: string) => void; recent?: boolean
}) {
  const rows = records?.flatMap(session => {
    const row = deloadRecordRow(session)
    return row ? [row] : []
  }).reverse()
  const visible = recent ? rows?.slice(0, 3) : rows
  return <section className="stack" aria-label="디로딩 운동 기록" aria-busy={!records && !failed}>
    <h2>{recent ? '최근 디로딩 운동' : '이 기간의 운동 기록'}</h2>
    {!records && !failed && <p role="status">디로딩 기록을 불러오는 중이에요.</p>}
    {failed && <StatusNotice error>디로딩 기록을 불러오지 못했어요.
      {retry && <RefreshButton onRefresh={retry} />}</StatusNotice>}
    {visible?.map(row => <SessionRecordCard key={row.id} row={row} onOpen={onOpen} />)}
    {visible && !visible.length && <p className="muted small">이 기간의 운동 기록이 없어요.</p>}
  </section>
}

type HistoryDetail = { period: Period; sessions: Session[] }
export function DeloadPeriodHistory({ api, scope, data, revision, onOpen, onInvalid }: {
  api: DeloadApi; scope: Scope; data: DeloadRecordsState; revision: string; onOpen: (id: string) => void; onInvalid: (error: unknown) => void
}) {
  const [selected, setSelected] = useState<HistoryDetail | null>(null)
  const [preparing, setPreparing] = useState<string | null>(null)
  const [issue, setIssue] = useState<string | null>(null)
  const cache = useRef(new Map<string, HistoryDetail>())
  const reads = usePageRead(true)
  function open(row: HistoryPeriod) {
    if (preparing) return
    const key = JSON.stringify([scope.userId, scope.dataGeneration, row.id, revision])
    const available = cache.current.get(key)
    if (available) { setSelected(available); return }
    setPreparing(row.id)
    setIssue(null)
    void reads.read(async signal => {
      const [detail, sessions] = await Promise.all([api.detail(scope, row.id, signal), api.sessions(scope, row.id, signal)])
      return { period: detail.period, sessions: sessions.sessions }
    }, result => {
      cache.current.set(key, result)
      if (cache.current.size > 12) cache.current.delete(cache.current.keys().next().value!)
      setSelected(result)
    }, error => {
      if (boundaryError(error)) onInvalid(error)
      setIssue('이 기간의 디로딩 기록을 불러오지 못했어요.')
    }).finally(() => setPreparing(null))
  }
  return <Card className="stack" aria-label="디로딩 기간 이력">
    <div className={styles.heading}><h2>디로딩 기간 이력</h2>{selected && <Button compact onClick={() => setSelected(null)}>기간 목록</Button>}</div>
    {selected ? <>
      <p>{periodLabel(selected.period)} · {methodLabel[selected.period.currentMethod]} · {splitLabel[selected.period.currentSplit]}</p>
      <DeloadSessionRecords records={selected.sessions} onOpen={onOpen} />
      {selected.period.currentMethod === 'REST' && <p className="muted small">완전 휴식</p>}
    </> : <>
      {issue && <StatusNotice error>{issue}</StatusNotice>}
      {!data.history && data.historyLoading && <p role="status">기간 이력을 불러오는 중이에요.</p>}
      {data.history?.length === 0 && <p className="muted small">종료된 디로딩 기간이 없어요.</p>}
      {data.history?.map(row => <div className={styles.listCard} key={row.id}>
        <div><h3>{periodLabel(row)}</h3><p className="muted small">최초 {methodLabel[row.method]} · {splitLabel[row.split]}</p></div>
        <Button compact loading={preparing === row.id} pending={!!preparing && preparing !== row.id} onClick={() => open(row)}>기간 상세</Button>
      </div>)}
      {data.historyFailed ? <RefreshButton loading={data.historyLoading} onRefresh={data.moreHistory} /> : data.hasMore &&
        <Button loading={data.historyLoading} onClick={data.moreHistory}>이전 기간 더 보기</Button>}
    </>}
  </Card>
}

function periodLabel(period: { startDate: string; status: Period['status']; closedDate?: string | null; endReason?: string | null }) {
  const status = period.status === 'CANCELLED' ? '취소' : period.endReason === 'AUTOMATIC_COMPLETION' ? '자동 완료' : '완료'
  return status + ' · ' + shortDate(period.startDate) + (period.closedDate ? ' ~ ' + shortDate(period.closedDate) : '')
}
