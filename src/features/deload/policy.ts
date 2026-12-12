export const deloadPolicyFields = {
  targetWeeks: { label: '권장 유효 주수', min: 4, max: 12, step: 1, unit: '주' },
  weightPercent: { label: '중량 적용률', min: 50, max: 95, step: 5, unit: '%' },
  cardioTimePercent: { label: '시간 적용률', min: 25, max: 75, step: 5, unit: '%' },
  cardioSpeedPercent: { label: '속도 적용률', min: 50, max: 95, step: 5, unit: '%' },
} as const

export type DeloadPolicyField = keyof typeof deloadPolicyFields
export type DeloadPolicyValues = Record<DeloadPolicyField, number>
export type DeloadPolicy = DeloadPolicyValues & { version: string }

export const defaultDeloadPolicy: DeloadPolicyValues = {
  targetWeeks: 8, weightPercent: 85, cardioTimePercent: 50, cardioSpeedPercent: 85,
}

const fields = Object.keys(deloadPolicyFields) as DeloadPolicyField[]

export function validDeloadPolicyValue(field: DeloadPolicyField, value: unknown): value is number {
  const { min, max, step } = deloadPolicyFields[field]
  return typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max && (value - min) % step === 0
}

export function validDeloadPolicyValues(value: Record<string, unknown>): value is DeloadPolicyValues {
  return fields.every(field => validDeloadPolicyValue(field, value[field]))
}

export function sameDeloadPolicy(a: DeloadPolicyValues, b: DeloadPolicyValues) {
  return fields.every(field => a[field] === b[field])
}
