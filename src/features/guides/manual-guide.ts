import type { AuthState } from '../auth/controller.ts'
import type { OnlineState } from '../workout-online/controller.ts'
import type { UpdateBlock } from '../../pwa/registration.ts'
import type { GuideResult } from './guide-run.ts'

export type GuideAccount = Pick<AuthState, 'status' | 'userId' | 'publicDemoDeviceId' | 'pending'>

// The host supplies its current workspace and protection evidence. Only explicit clearance is safe.
export type GuideSafety = Pick<OnlineState, 'scope' | 'status' | 'localReady' | 'revalidatingScope' |
  'busy' | 'startUnconfirmed'> & {
  active: Pick<NonNullable<OnlineState['active']>, 'status'> | null
  detail: Pick<NonNullable<OnlineState['detail']>, 'status'> | null
  attempt: Pick<NonNullable<OnlineState['attempt']>, 'userId' | 'dataGeneration'> | null
  block: UpdateBlock | null
  exitGuard: boolean
  pendingWrite: boolean
}

export function guideAccess(account: GuideAccount, workout: GuideSafety) {
  const { status, userId, publicDemoDeviceId, pending } = account
  if (status !== 'authenticated' || !userId || publicDemoDeviceId) return null
  const { scope, block } = workout
  const checking = pending || !scope || scope.userId !== userId || workout.status !== 'ready' ||
    !workout.localReady || workout.revalidatingScope || block === 'unknown'
  const reason = checking ? '운동 상태를 확인하고 있어요.'
    : workout.active || workout.detail?.status === 'ACTIVE' || block === 'workout' ? '운동 중에는 가이드를 볼 수 없어요.'
    : workout.attempt || workout.startUnconfirmed ? '운동 시작을 확인하고 있어요.'
    : workout.busy || workout.pendingWrite || workout.exitGuard || block !== null ? '운동 데이터를 보호하고 있어요.'
    : null
  return { userId, generation: scope?.dataGeneration, reason }
}

export type GuideState = 'UNSEEN' | 'SKIPPED' | 'COMPLETED'

export function guideStateAfter(current: GuideState, result: GuideResult): GuideState {
  if (!result.shown || current === 'COMPLETED') return current
  if (result.reason === 'complete') return 'COMPLETED'
  if (result.reason === 'skip' || result.reason === 'close') return 'SKIPPED'
  return current
}
