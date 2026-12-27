import type { ComponentType } from 'react'

export type GuideKind = 'home' | 'routine' | 'workout' | 'records'
export type GuideExit = 'complete' | 'skip' | 'close' | 'cancel' | 'failure'
export type GuideResult = {
  guide: GuideKind
  source: 'AUTO' | 'MANUAL'
  reason: GuideExit
  shown: boolean
  failure?: 'module' | 'render' | 'target' | 'measurement' | 'navigation'
}
export type ExampleProps = {
  step: number
  move: (step: number) => void
  intent?: (reason: 'skip' | 'complete') => void
  finish: (reason: 'skip' | 'complete') => void
  fail: (reason: 'target' | 'measurement') => void
  back: { current: (() => void) | null }
}
export type Example = ComponentType<ExampleProps>

// A prepared module contains no account, exercise or run state.
const modules = {
  home: () => import('./HomeExample.tsx'),
  routine: () => import('./RoutineExample.tsx'),
  workout: () => import('./WorkoutExample.tsx'),
  records: () => import('./RecordsExample.tsx'),
}
export function hostObstructed() {
  return !!document.querySelector('#root dialog[open], #root [data-dropdown][data-open=true], #root [role=alert]:not(:empty):not([hidden]):not([hidden] *)')
}

export async function prepareGuide(kind: GuideKind): Promise<Example> {
  return (await modules[kind]()).default
}
