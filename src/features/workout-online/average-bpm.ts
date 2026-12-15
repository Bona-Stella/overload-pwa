export const averageBpmEnabled = import.meta.env?.VITE_CARDIO_AVERAGE_BPM_ENABLED === 'true'

// Remove only the measured value. Planned heart-rate ranges and all other workout data remain intact.
export function withoutAverageBpm<T>(value: T): T {
  if (averageBpmEnabled) return value
  return scrub(value) as T
}

function scrub(value: unknown): unknown {
  if (Array.isArray(value)) {
    const clean = value.map(scrub)
    return clean.every((item, index) => item === value[index]) ? value : clean
  }
  if (value === null || typeof value !== 'object') return value
  const source = value as Record<string, unknown>
  const result: Record<string, unknown> = {}
  let changed = false
  for (const [key, field] of Object.entries(source)) {
    if (key === 'bpmConfirmed') {
      changed = true
      continue
    }
    const clean = key === 'averageBpm' ? null : key === 'bpm' ? '' : scrub(field)
    result[key] = clean
    changed ||= clean !== field
  }
  const body = result.request ?? result.body
  if (changed && typeof result.requestJson === 'string' && body !== undefined) {
    result.requestJson = JSON.stringify(body)
  }
  return changed ? result : value
}
