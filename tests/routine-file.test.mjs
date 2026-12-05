import assert from 'node:assert/strict'
import { test } from 'node:test'
import { maxRoutineRequestBytes, readRoutineFile, routineFileAttachment, routineImportBody, routineImportResult } from '../src/features/workout-online/routine-file.ts'

const request = 'b2f32721-9114-40d3-a878-f5384694f640'
const exercise = '27a66ed1-1f50-4cc5-8ce5-a5c756ba90e4'
const jsonFile = (value, filename = 'overload-routines.json') => new File([value], filename)
const file = {
  format: 'overload-routines', version: 1,
  routines: [{ name: '  웨이트 Ω  ', tag: 'PUSH',
    weightPlacements: [{ standardExerciseId: exercise.toUpperCase(), manufacturerId: null, loadType: null,
      setCount: 3, minReps: 6, maxReps: 10, startingWeightKg: '62.123456' }], cardioPlacements: [] }],
  equipmentMemos: [{ standardExerciseId: exercise, manufacturerId: null, loadType: null, text: '메모' }],
  memoProof: '서명은 서버에서 검증',
}

test('keeps the original file syntax and precision through preview and import framing', async () => {
  const raw = '\n' + JSON.stringify(file, null, 2).replace('"setCount": 3', '"setCount": 3, "setCount": 3') + '\n'
  const draft = await readRoutineFile(jsonFile(raw))
  assert.deepEqual(draft.routines, [{ name: '  웨이트 Ω  ', tag: 'PUSH', weightExerciseCount: 1, cardioExerciseCount: 0 }])
  assert.equal(draft.memoCount, 1)
  assert.equal(draft.raw, raw)
  assert.equal(routineImportBody('0', request, draft.raw), `{"dataGeneration":"0","requestId":"${request}","file":${raw}}`)
})

test('checks UTF-8 bytes of both the file and complete HTTP envelope', async () => {
  const raw = JSON.stringify(file)
  const padding = Math.floor((maxRoutineRequestBytes - Buffer.byteLength(raw)) / 3)
  const large = raw.replace('  웨이트 Ω  ', '가'.repeat(padding))
  assert(new Blob([large]).size <= maxRoutineRequestBytes)
  const draft = await readRoutineFile(jsonFile(large))
  assert.throws(() => routineImportBody('0', request, draft.raw), /너무 커요/)
  await assert.rejects(() => readRoutineFile(jsonFile(large + '가'.repeat(64))), /너무 커요/)
})

test('rejects an unsupported file, incorrect plan value and invalid UTF-8 locally', async () => {
  await assert.rejects(() => readRoutineFile(jsonFile(JSON.stringify({ ...file, version: 2 }))), /지원하는/)
  await assert.rejects(() => readRoutineFile(jsonFile(JSON.stringify(file).replace('"PUSH"', '"push"'))), /내용을 확인/)
  const wrong = JSON.stringify(file).replace('62.123456', '62.1234567')
  await assert.rejects(() => readRoutineFile(jsonFile(wrong)), /내용을 확인/)
  await assert.rejects(() => readRoutineFile(jsonFile(new Uint8Array([0xed, 0xa0, 0x80]))), /내용을 확인/)
})

test('validates the server attachment and all three memo outcomes', () => {
  assert.equal(routineFileAttachment('attachment; filename="overload-routines.json"'), 'overload-routines.json')
  assert.equal(routineFileAttachment('attachment; filename="../../some-file.json"'), undefined)
  for (const memoStatus of ['NOT_INCLUDED', 'VERIFIED', 'SKIPPED_UNVERIFIED']) {
    assert(routineImportResult({ routineIds: [request], memoStatus, restoredMemoCount: 0, preservedMemoCount: 0 }, 1))
  }
  assert(!routineImportResult({ routineIds: [request], memoStatus: 'SKIPPED_UNVERIFIED', restoredMemoCount: 1, preservedMemoCount: 0 }, 1))
  assert(!routineImportResult({ routineIds: [request], memoStatus: 'OTHER', restoredMemoCount: 0, preservedMemoCount: 0 }, 1))
})
