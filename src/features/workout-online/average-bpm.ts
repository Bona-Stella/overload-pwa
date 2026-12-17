export const averageBpmEnabled = import.meta.env?.VITE_CARDIO_AVERAGE_BPM_ENABLED === 'true'

export function withoutAverageBpm<T>(value: T): T {
  if (averageBpmEnabled) return value
  return scrub(value, true, false) as T
}

export function withoutTargetHeartRate<T>(value: T): T {
  return scrub(value, false, true) as T
}

export function withoutDisabledHeartRates<T>(value: T): T {
  return scrub(value, !averageBpmEnabled, true) as T
}

function scrub(value: unknown, average: boolean, target: boolean): unknown {
  if (Array.isArray(value)) {
    const clean = value.map(item => scrub(item, average, target))
    return clean.every((item, index) => item === value[index]) ? value : clean
  }
  if (value === null || typeof value !== 'object') return value
  const source = value as Record<string, unknown>
  const result: Record<string, unknown> = {}
  let changed = false
  for (const [key, field] of Object.entries(source)) {
    if (average && key === 'bpmConfirmed' || target && key === 'heartRateBpm' && field != null) {
      changed = true
      continue
    }
    const clean = average && key === 'averageBpm' ? null : average && key === 'bpm' ? '' : scrub(field, average, target)
    Object.defineProperty(result, key, { value: clean, enumerable: true, writable: true, configurable: true })
    changed ||= clean !== field
  }
  const body = result.request ?? result.body
  if (changed && typeof result.requestJson === 'string' && body !== undefined) {
    result.requestJson = JSON.stringify(body)
  }
  return changed ? result : value
}
