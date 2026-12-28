import type { EditorState } from './controller.ts'
import { localStoreErrorMessage } from '../workout-online/storage.ts'
import { draftSaveFailure } from '../../components/common-ui/message-copy.ts'
import type { LocalWorkout } from './types.ts'

export type WorkoutSaveStatus = 'saved' | 'saving' | 'waiting' | 'recovering' | 'check' | 'failed' | 'readonly'

export function hasPendingWorkoutSave(workout: LocalWorkout | null) {
  return !!workout && (workout.syncState !== 'CLEAN' || workout.localRevision !== workout.serverRevision ||
    !!workout.pendingSnapshot || !!workout.pendingResolution || !!workout.finish && !workout.finish.ack)
}

export function workoutSaveStatus(state: EditorState, finishing: boolean): WorkoutSaveStatus {
  const { workout, pending, issue, unsavedDrafts, syncIssue, syncStatus } = state
  if (!state.writable && state.openFailure?.kind === 'lock' && !unsavedDrafts) return 'readonly'
  if (issue || (unsavedDrafts && pending === 0)) return 'failed'
  // A durable FINISH acknowledgement also survives a failed follow-up detail read.
  if (workout?.finish?.ack) return 'saved'
  if (syncStatus === 'SENDING') return 'saving'
  if (syncStatus === 'RECOVERING') return 'recovering'
  if (syncStatus === 'OTHER') return 'readonly'
  if (syncStatus === 'CHECK' || rejectedSave(workout)) return 'failed'
  if (syncIssue && syncStatus !== 'READ') return 'check'
  if (finishing || pending > 0) return 'saving'
  if (hasPendingWorkoutSave(workout)) return 'waiting'
  return 'saved'
}

const rejectedSave = (workout: LocalWorkout | null) => !!(workout?.pendingSnapshot?.rejected || workout?.pendingResolution?.rejected)

/** An edit that could not be stored. An edit still being stored is not a failure. */
export const draftSaveFailed = (state: EditorState) => state.writable && state.unsavedDrafts && (state.pending === 0 || !!state.issue)

export type SaveLocation = 'saved' | 'saving' | 'recovering' | 'queued' | 'unsent' | 'disconnected' | 'other' | 'approval' | 'check' | 'failed' | 'readonly'

/** Where the records are now: on this device and on the server. */
export function workoutSaveLocations(state: EditorState, finishing: boolean, localOnly = false): { device: SaveLocation; server: SaveLocation } {
  const { workout, pending, issue, unsavedDrafts, syncIssue, syncStatus } = state
  const device: SaveLocation = !state.writable && state.openFailure?.kind === 'lock' && !unsavedDrafts ? 'readonly'
    : unsavedDrafts && pending === 0 || issue && state.writable ? 'failed'
      : issue ? 'check' : pending > 0 ? 'saving' : 'saved'
  const server: SaveLocation = device === 'failed' ? 'unsent'
    : workout?.finish?.ack ? 'saved'
      : syncStatus === 'SENDING' ? 'saving'
        : syncStatus === 'RECOVERING' ? 'recovering'
          : syncStatus === 'OTHER' ? 'other'
            : localOnly ? 'disconnected'
              : syncStatus === 'CHECK' || rejectedSave(workout) || syncIssue && syncStatus !== 'READ' ? 'check'
                : finishing ? 'saving'
                  : hasPendingWorkoutSave(workout) ? 'queued'
                    : workout?.approvalResults.some(result => result.status === 'PENDING') ? 'approval' : 'saved'
  return { device, server }
}

const kept = '운동 기록은 이 기기에 남아 있어요.'
export type SaveMessage = { title: string; reason?: string; error?: boolean }

/** The first sentence is the title and the rest explains it. */
export function saveMessage(text: string, error = false): SaveMessage {
  const [, title = text, reason] = /^(.+?)\.(?:\s+([\s\S]+))?$/.exec(text) ?? []
  return { title, ...reason && { reason }, error }
}

/** Everything the save panel has to explain, without repeating what the two locations already say. */
export function saveMessages(state: EditorState, { localIssue, finish, localOnly, accountIssue }: {
  localIssue?: string | null; finish?: string; localOnly?: boolean; accountIssue?: string
}): SaveMessage[] {
  const { workout, syncIssue, syncStatus } = state
  const messages: SaveMessage[] = []
  const add = (message: SaveMessage) => { if (!messages.some(shown => shown.title === message.title)) messages.push(message) }
  if (draftSaveFailed(state) && (!localIssue || localIssue === localStoreErrorMessage)) {
    add({ title: draftSaveFailure.title, reason: localIssue ? draftSaveFailure.storage : draftSaveFailure.retained, error: true })
  } else if (localIssue) {
    const message = saveMessage(localIssue, true)
    add({ ...message, reason: message.reason ?? (state.unsavedDrafts ? draftSaveFailure.retained : undefined) })
  }
  if (finish) add(saveMessage(finish, !!syncIssue || !!localIssue))
  if (syncIssue) {
    const message = saveMessage(syncIssue, syncStatus !== 'RECOVERING')
    add({ ...message, reason: message.reason ?? (syncStatus === 'WAITING' && !localIssue && !state.unsavedDrafts ? kept : undefined) })
  } else if (syncStatus === 'OTHER') add({ title: '다른 기기의 편집 권한을 확인해 주세요' })
  else if (!finish && (syncStatus === 'CHECK' || rejectedSave(workout))) add({ title: '서버에 저장된 기록을 확인해 주세요' })
  const account = accountIssue ? saveMessage(accountIssue, true) : localOnly && !finish ? { title: '로그인 상태를 확인해 주세요' } : undefined
  if (account) add({ reason: localOnly ? kept : undefined, ...account })
  return messages
}
