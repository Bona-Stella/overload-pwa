import { routineTags } from '../home/tags.ts'
import type { RoutineTag } from '../home/tags.ts'
import { withoutTargetHeartRate } from './average-bpm.ts'
import { array, cardioPlan, counter, equipment, name, object, targets, uuid, weightKg } from './validation.ts'

export const routineExportPath = '/api/v1/routines/export'
export const routineImportPath = '/api/v1/routines/import'
export const maxRoutineRequestBytes = 6_000_000

export type RoutineFileDraft = {
  filename: string
  raw: string
  routines: { name: string; tag?: RoutineTag; weightExerciseCount: number; cardioExerciseCount: number }[]
  memoCount: number
}
export type RoutineFileImport = {
  routineIds: string[]
  memoStatus: 'NOT_INCLUDED' | 'VERIFIED' | 'SKIPPED_UNVERIFIED'
  restoredMemoCount: number
  preservedMemoCount: number
}
export type RoutineFileExport = { blob: Blob; filename: string }

const invalidFile = () => new Error('Overload 루틴 파일의 내용을 확인해 주세요.')
const tooLarge = () => new Error('파일이 너무 커요. 루틴을 나눠 내보낸 뒤 다시 선택해 주세요.')
const reference = (value: unknown) => object(value) && typeof value.standardExerciseId === 'string'
  && uuid(value.standardExerciseId.toLowerCase()) && equipment({
    ...value, manufacturerId: typeof value.manufacturerId === 'string' ? value.manufacturerId.toLowerCase() : value.manufacturerId,
  })

export async function readRoutineFile(file: File): Promise<RoutineFileDraft> {
  if (file.size > maxRoutineRequestBytes) throw tooLarge()
  let raw: string, content: unknown
  try {
    raw = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    content = JSON.parse(raw)
  } catch { throw invalidFile() }

  if (!object(content)) throw invalidFile()
  if (content.format !== 'overload-routines' || content.version !== 1) {
    throw new Error('지원하는 Overload 루틴 파일을 선택해 주세요.')
  }
  if (!Array.isArray(content.routines) || !content.routines.length) throw invalidFile()
  const routines = content.routines.map((entry: unknown) => {
    if (!object(entry)) throw invalidFile()
    const tag = routineTags.find(tag => tag === entry.tag)
    if (!name(entry.name)
      || entry.tag != null && !tag
      || !array(entry.weightPlacements, row => object(row) && reference(row) && targets(row) && weightKg(row.startingWeightKg))
      || !array(entry.cardioPlacements, row => object(row) && object(row.plan) && cardioPlan({
        ...row.plan,
        ...(typeof row.plan.standardExerciseId === 'string' ? { standardExerciseId: row.plan.standardExerciseId.toLowerCase() } : {}),
        ...(typeof row.plan.activityId === 'string' ? { activityId: row.plan.activityId.toLowerCase() } : {}),
        heartRateBpm: row.plan.heartRateBpm ?? undefined, cadence: row.plan.cadence ?? undefined,
      }))) throw invalidFile()
    const weightExerciseCount = entry.weightPlacements.length
    const cardioExerciseCount = entry.cardioPlacements.length
    if (!weightExerciseCount && !cardioExerciseCount) throw invalidFile()
    return { name: entry.name, ...(tag ? { tag } : {}), weightExerciseCount, cardioExerciseCount }
  })
  if (content.equipmentMemos !== undefined && !array(content.equipmentMemos,
    item => object(item) && reference(item) && typeof item.text === 'string')) throw invalidFile()
  return { filename: file.name, raw, routines, memoCount: content.equipmentMemos?.length ?? 0 }
}

export function routineImportBody(dataGeneration: string, requestId: string, raw: string) {
  if (!counter(dataGeneration) || !uuid(requestId)) throw invalidFile()
  let file: unknown
  try { file = JSON.parse(raw) } catch { throw invalidFile() }
  const clean = withoutTargetHeartRate(file)
  const body = `{"dataGeneration":"${dataGeneration}","requestId":"${requestId}","file":${clean === file ? raw : JSON.stringify(clean)}}`
  if (new Blob([body]).size > maxRoutineRequestBytes) throw tooLarge()
  return body
}

export function routineImportResult(value: unknown, count: number): value is RoutineFileImport {
  if (!object(value) || !array(value.routineIds, uuid) || value.routineIds.length !== count
    || new Set(value.routineIds).size !== count) return false
  const { memoStatus, restoredMemoCount, preservedMemoCount } = value
  const tally = (n: unknown) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0
  return memoStatus === 'VERIFIED' ? tally(restoredMemoCount) && tally(preservedMemoCount)
    : (memoStatus === 'NOT_INCLUDED' || memoStatus === 'SKIPPED_UNVERIFIED') && restoredMemoCount === 0 && preservedMemoCount === 0
}

export function routineFileAttachment(value: string | null | undefined) {
  return /^attachment;\s*filename="?(overload-routines\.json)"?$/i.exec(value ?? '')?.[1]
}
