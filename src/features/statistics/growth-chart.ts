import { growthWeight } from './growth.ts'
import type { GrowthPoint } from './growth.ts'

export function growthChartData(points: GrowthPoint[], zone: string) {
  const date = new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric', timeZone: zone })
  // The API resolves equal timestamps by event ID. Preserve its microsecond order when plotting at millisecond precision.
  return points.toReversed().map(point => ({
    id: point.id,
    series: point.placementId,
    timestamp: Date.parse(point.occurredAt),
    label: date.format(new Date(point.occurredAt)),
    value: growthWeight(point),
    start: point.source === 'FIRST_WORKOUT',
  }))
}

export function growthPointGroups(data: ReturnType<typeof growthChartData>) {
  const pointsByPosition = new Map<string, string[]>()
  for (const point of data.toReversed()) {
    const key = point.timestamp + ':' + Number(point.value)
    const group = pointsByPosition.get(key)
    if (group) group.push(point.id)
    else pointsByPosition.set(key, [point.id])
  }
  return new Map([...pointsByPosition.values()].flatMap(group => group.map(id => [id, group])))
}
