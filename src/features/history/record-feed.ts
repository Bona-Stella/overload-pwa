import type { ClosedPage } from '../workout-online/types.ts'
import { addDays, dayOfWeek } from '../home/model.ts'

export function recordWeek(date: string) {
  const start = addDays(date, 1 - dayOfWeek(date)), end = addDays(start, 6)
  const d = new Date(start + 'T12:00:00Z'), first = `${start.slice(0, 7)}-01`
  const firstMonday = addDays(first, (8 - dayOfWeek(first)) % 7)
  const week = Math.floor((Date.parse(start) - Date.parse(firstMonday)) / 604800000) + 1
  return { key: start, title: `${d.getUTCMonth() + 1}월 ${week}주차`, range: `${Number(start.slice(5,7))}/${Number(start.slice(8))}~${Number(end.slice(5,7))}/${Number(end.slice(8))}`, start, end }
}
export function mergeRecordPages(previous: ClosedPage | undefined, next: ClosedPage): ClosedPage {
  const rows = new Map((previous?.sessions ?? []).map(row => [row.id, row]))
  for (const row of next.sessions) rows.set(row.id, row)
  return { ...next, sessions: [...rows.values()] }
}
