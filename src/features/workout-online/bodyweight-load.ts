import { weightDraft } from './validation.ts'

export function additionalLoadInput(value: string) {
  return { additionalWeightKg: weightDraft(value) }
}
