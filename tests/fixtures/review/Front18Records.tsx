import { useState } from 'react'
import { ClosedWorkout } from '../../../src/features/workout-online/ClosedWorkout.tsx'
import { newId } from '../../../src/id.ts'
import { WorkoutApi } from '../../../src/features/workout-online/api.ts'
import { LocalStoreError } from '../../../src/features/workout-online/storage.ts'
import type { ClosedDisplay } from '../../../src/features/workout-online/closed-controller.ts'
import type { ClosedWrite } from '../../../src/features/workout-online/closed-model.ts'
import type { ChangeEvents, RecordEdit, Scope, Session } from '../../../src/features/workout-online/types.ts'
import { projectCardioCorrection } from '../../../src/features/workout-online/cardio-measurement.ts'
import { exercises, manufacturers, reviewSample } from './routine-samples.ts'
import { replacedDefinitions, replacedRecord } from './replaced-record.ts'
import { processWeightReview } from './process-weight-review.ts'
import { framed } from './preview-mode.ts'
import { reviewRead } from './review-read.ts'

export type RecordExample = 'history-error' | 'correction' | 'replaced' | 'delete' | 'delete-local' | 'delete-conflict' | 'delete-success' | 'delete-busy' | 'summary-failed'

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

export function Front18Record({ example, session, onBack }: { example?: RecordExample; session?: Session; onBack: () => void }) {
  const [fixture] = useState(() => {
    const sample = session ?? reviewSample('normal').sessions[1]
    const original = example === 'replaced' ? replacedRecord(sample) : structuredClone(sample)
    if (example === 'correction') {
      const cardio = original.snapshot.state.cardioResults.find(record => record.status === 'COMPLETED')
      if (cardio?.status === 'COMPLETED') {
        cardio.result = { activeMs: 600_000, timerMs: 600_000, corrected: false, distanceKm: '1', averageBpm: null,
          measurement: { actualSpeedKmh: '6', distanceSource: 'CALCULATED' } }
      }
    }
    let remote = structuredClone(original)
    const initial = original
    const review = processWeightReview(original, !!session)
    let summaryFailed = example === 'summary-failed'
    let historyFailed = example === 'history-error'
    let firstWrite = true
    let localFailed = example === 'delete-local'
    let pending: ClosedWrite | null = null
    const events: ChangeEvents['events'] = []
    const response = () => ({ userId: remote.userId, dataGeneration: remote.dataGeneration, sessionId: remote.id, version: remote.version })
    const unavailable = async () => { await sleep(500); throw new TypeError('Preview response unavailable') }
    const commit = () => {
      remote = { ...remote, version: String(BigInt(remote.version) + 1n) }
      return { ...response(), status: remote.status, changed: true, deletedAt: remote.deletedAt, changeEventIds: [] }
    }
    const loseFirstResponse = () => { if (!firstWrite) return false; firstWrite = false; return true }
    const api = Object.assign(new WorkoutApi({ workoutRequest: unavailable }), {
      detail: async () => {
        if (summaryFailed) { summaryFailed = false; return unavailable() }
        return structuredClone(remote)
      },
      changes: (_scope: Scope, _id: string, signal: AbortSignal) => {
        if (historyFailed) return reviewRead(signal, () => {
          historyFailed = false
          throw new TypeError('Preview history unavailable')
        })
        const result = () => ({ ...response(), ...(summaryFailed ? { version: String(BigInt(remote.version) + 1n) } : {}), events: structuredClone(events) })
        return example === 'summary-failed' ? reviewRead(signal, result, { slow: !framed }) : Promise.resolve(result())
      },
      ...review,
      records: async (_scope: Scope, _id: string, body: RecordEdit) => {
        if (loseFirstResponse()) return unavailable()
        const state = remote.snapshot.state
        const version = String(BigInt(remote.version) + 1n)
        const recordEvent = (recordKind: 'SET' | 'CARDIO', before: { id: string }, after: Record<string, unknown> | null) => {
          events.push({ id: newId(), recordKind, recordId: before.id, before: { ...before }, after,
            changeKind: after ? 'CORRECTED' : 'DELETED', changeContext: { sessionVersion: version }, recordedAt: new Date().toISOString() })
        }
        state.performedSets = state.performedSets.flatMap(set => {
          if (body.deletedPerformedSetIds.includes(set.id)) { recordEvent('SET', set, null); return [] }
          const correction = body.setCorrections.find(value => value.id === set.id)
          if (!correction) return [set]
          const changed = { ...set, ...correction }
          recordEvent('SET', set, changed)
          return [changed]
        })
        state.cardioResults = state.cardioResults.filter(cardio => {
          if (!body.deletedCardioResultIds.includes(cardio.id)) return true
          recordEvent('CARDIO', cardio, null)
          return false
        }).map(cardio => {
          const correction = body.cardioCorrections.find(value => value.id === cardio.id)
          if (!correction || !cardio.result) return cardio
          const changed = { ...cardio, result: projectCardioCorrection(cardio.result, correction) }
          recordEvent('CARDIO', cardio, changed)
          return changed
        })
        return commit()
      },
      deleteSession: async () => {
        if (example === 'delete-busy') await sleep(framed ? 2 ** 31 - 1 : 4000)
        if (example === 'delete-conflict') { commit(); throw { status: 409 } }
        if (example === 'delete' && loseFirstResponse()) return unavailable()
        remote = { ...remote, deletedAt: new Date().toISOString() }
        return commit()
      },
    }) as WorkoutApi
    const persistence = {
      acquire: async () => ({ held: () => true, release: () => {} }),
      store: {
        deviceId: async () => remote.editorDeviceId,
        saveSession: async () => true, closedWrite: async () => pending && structuredClone(pending),
        saveClosedWrite: async (value: ClosedWrite) => {
          if (localFailed) { localFailed = false; throw new LocalStoreError() }
          pending = structuredClone(value)
        },
      },
    }
    return { initial, api, persistence, cache: new Map<string, ClosedDisplay>() }
  })
  return <ClosedWorkout api={fixture.api} persistence={fixture.persistence} scope={fixture.initial} recordId={fixture.initial.id}
    session={fixture.initial} cache={fixture.cache} authorized={() => true} accountReady summary={!!session || example === 'summary-failed'}
    definitions={[...exercises, ...replacedDefinitions]} manufacturers={manufacturers} onServer={() => {}} onRoutineApproved={() => {}}
    onBack={onBack} backLabel={framed ? '기록으로' : session ? '운동 검수로 돌아가기' : '검수 분류로 돌아가기'} />
}
