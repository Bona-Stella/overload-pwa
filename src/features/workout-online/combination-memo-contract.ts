import type { Equipment, Scope } from './types.ts'

export const combinationMemoRoot = '/api/v1/exercise-combination-memos/'
export const memoLoadTypes = ['PLATE', 'STACK', 'DUMBBELL', 'BODYWEIGHT']
export type MemoCombination = Equipment & { exerciseId: string }
export type ConfirmedMemo = { text: string | null; version: string; updatedAt: string | null }
export type MemoView = Scope & ConfirmedMemo
export type MemoEdit = { dataGeneration: string; writerId: string; writerRevision: string; text: string | null }
export type MemoResult = MemoView & { outcome: 'APPLIED' | 'CONFIRMED' | 'SUPERSEDED' }

export const validMemoText = (text: string) => [...text].length <= 500 && !text.includes(String.fromCharCode(0)) && !/[\uD800-\uDFFF]/u.test(text)
export const normalizeMemoText = (text: string) => /^\p{White_Space}*$/u.test(text) ? null : text
