import { periodFor } from './api.ts'
import type { Period } from './api.ts'
import type { DeloadBand } from '../deload/presentation.ts'
export type PeriodSelection = { mode: 'week' | 'month'; anchor: string }
export const localToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export const selectedPeriod = (selection: PeriodSelection): Period => periodFor(new Date(selection.anchor + 'T12:00:00'), selection.mode, 0)

export function monthMove(anchor: string, direction: number) {
  const date = new Date(anchor.slice(0, 7) + '-01T12:00:00Z')
  date.setUTCMonth(date.getUTCMonth() + direction)
  return date.toISOString().slice(0, 10)
}

export function deloadMonths(bands: readonly DeloadBand[]) {
  const months = new Set<string>()
  for (const band of bands) {
    for (let month = monthMove(band.from, 0); month <= band.through; month = monthMove(month, 1)) months.add(month)
  }
  return [...months].sort()
}

export function navigationTarget(value: PeriodSelection, today: string, dates: readonly string[], direction: number) {
  const current = selectedPeriod(value).fromDate
  const currentLocal = selectedPeriod({ mode: value.mode, anchor: today }).fromDate
  const periods = [...new Set([...dates, today].map(anchor => selectedPeriod({ mode: value.mode, anchor }).fromDate))]
    .filter(date => date <= currentLocal).sort()
  const next = direction < 0 ? periods.findLast(date => date < current) : periods.find(date => date > current)
  return next === currentLocal ? today : next
}
