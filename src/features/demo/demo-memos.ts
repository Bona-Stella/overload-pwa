import { newId } from '../../id.ts'
import type { WorkoutApi } from '../workout-online/api.ts'
import type { MemoCombination, MemoView } from '../workout-online/combination-memo-contract.ts'
import { CombinationMemoSession } from '../workout-online/combination-memo-session.ts'
import type { MemoStore } from '../workout-online/combination-memo-session.ts'
import { memoKey } from '../workout-online/combination-memo-storage.ts'
import type { MemoDocument } from '../workout-online/combination-memo-storage.ts'
import type { Scope } from '../workout-online/types.ts'

/** The public demo keeps memos in the open page only. It never opens the memo database of the device. */
export function memoryMemoStore(): MemoStore {
  const documents = new Map<string, MemoDocument>()
  return {
    list: async () => [...documents.values()],
    document: async (scope, combination, allowed, change) => {
      if (!allowed()) return null
      const key = memoKey(combination), stored = documents.get(key) ?? null
      if (!change) return stored
      const base = stored ?? { userId: scope.userId, dataGeneration: scope.dataGeneration, combination, writerId: newId(), revision: '0',
        confirmed: null, draft: null, queued: null, frozen: null }
      const next = change(base)
      if (next === base) return stored
      documents.set(key, next)
      return next
    },
  }
}

/** Memos of one trial workout: they begin from the sample and an edit stays in this page. */
export function trialMemos(scope: Scope, api: Pick<WorkoutApi, 'combinationMemo'>) {
  const known = new Map<string, MemoView>()
  const edited = new Set<string>()
  return new CombinationMemoSession(scope, {
    combinationMemo: async (owner, combination, signal) => {
      const key = memoKey(combination)
      if (!edited.has(key)) {
        const sample = await api.combinationMemo(owner, combination, signal)
        if (!edited.has(key)) known.set(key, sample)
      }
      return known.get(key)!
    },
    saveCombinationMemo: async (owner: Scope, combination: MemoCombination, { text }) => {
      const key = memoKey(combination)
      const next: MemoView = { userId: owner.userId, dataGeneration: owner.dataGeneration, text,
        version: (BigInt(known.get(key)?.version ?? '0') + 1n).toString(), updatedAt: new Date().toISOString() }
      edited.add(key)
      known.set(key, next)
      return { ...next, outcome: 'APPLIED' }
    },
  }, () => true, () => true, () => {}, memoryMemoStore())
}
