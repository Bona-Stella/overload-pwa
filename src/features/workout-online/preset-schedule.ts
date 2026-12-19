import type { Assignment } from '../statistics/weekly-schedule.ts'

export const presetLimit = 4
export type SchedulePreset = {
  id: string
  name: string
  version: string
  included: boolean
  assignments: Assignment[]
}
export type PresetSchedule = {
  version: string
  activeId: string
  autoEnabled: boolean
  presets: SchedulePreset[]
}
export type ScheduleCommand =
  | { type: 'add' }
  | { type: 'activate'; id: string }
  | { type: 'delete'; id: string }
  | { type: 'rename'; id: string; name: string }
  | { type: 'assign'; id: string; version: string; assignments: Assignment[]; swapWeekStart?: string }
  | { type: 'rotate'; enabled: boolean; entries: Pick<SchedulePreset, 'id' | 'included'>[] }
export const presetNumber = (index: number) => String(index + 1)
export function swapWeekAssignments(assignments: readonly Assignment[], from: number, to: number): Assignment[] {
  return assignments.map(assignment => {
    if (assignment.dayOfWeek === from) return { ...assignment, dayOfWeek: to }
    if (assignment.dayOfWeek === to) return { ...assignment, dayOfWeek: from }
    return assignment
  }).sort((left, right) => left.dayOfWeek - right.dayOfWeek)
}
export function routinePresetEntries(presets: SchedulePreset[], routineId: string, temporary = false) {
  return presets.flatMap((preset, index) => {
    const days = [...new Set(preset.assignments.filter(a => a.routineId === routineId).map(a => a.dayOfWeek))].sort((a,b) => a-b)
    const number = presetNumber(index)
    return days.length ? [{ preset, number: temporary ? number.padStart(2, '0') : number, days }] : []
  })
}
export const presetNameLimit = 100
export const normalizePresetName = (value: string) => value.replace(/^[\p{White_Space}\uFEFF]+|[\p{White_Space}\uFEFF]+$/gu, '')
export const validPresetName = (name: string) =>
  name.length > 0 && Array.from(name).length <= presetNameLimit && !/[\p{Cc}\p{Cs}]/u.test(name)
export const canDeletePreset = (schedule: PresetSchedule, preset: SchedulePreset) =>
  schedule.presets.length > 1 && preset.id !== schedule.activeId &&
  (!schedule.autoEnabled || schedule.presets.filter(p => p.id !== preset.id && p.included).length >= 2)
