import { compactDuration } from '../../components/duration.ts'
import type { CardioActivity, CardioGoalRange, CardioPlan } from './types.ts';
import { countDraft, decimalDraft, name as validName } from './validation.ts';
import { cardioMotionValue, cardioRecordedValue } from './cardio-measurement.ts'
type RangeDraft = { min: string; max: string }
export type CardioDraft = {
    activityId?: string;
    standardExerciseId?: string;
    kind: CardioPlan['kind'];
    name: string;
    seconds: string;
    distance: string;
    intensityMode: 'SPEED' | 'PACE';
    intensity: string;
    incline: string;
    resistance: string;
    heartRateBpm: RangeDraft;
    cadence: RangeDraft;
};
const rangeDraft = (range?: CardioGoalRange): RangeDraft => ({ min: String(range?.min ?? ''), max: String(range?.max ?? '') })
export const emptyCardio = (): CardioDraft => ({ kind: 'OTHER', name: '', seconds: '', distance: '', intensityMode: 'SPEED', intensity: '', incline: '', resistance: '', heartRateBpm: rangeDraft(), cadence: rangeDraft() });
export const draftCardio = (p: CardioPlan): CardioDraft => ({ ...emptyCardio(), ...(p.activityId ? { activityId: p.activityId } : {}), ...(p.standardExerciseId ? { standardExerciseId: p.standardExerciseId } : {}), kind: p.kind, name: p.name, seconds: String(p.targetSeconds), distance: p.targetDistanceKm ?? '', intensityMode: p.intensity?.mode ?? 'SPEED', intensity: p.intensity?.value ?? '', incline: p.inclinePercent ?? '', resistance: p.resistance ?? '', heartRateBpm: rangeDraft(), cadence: rangeDraft(p.cadence) });
export const supportsCardioMotion = (kind: CardioPlan['kind']) => kind === 'TREADMILL' || kind === 'BIKE' || kind === 'OUTDOOR'

export const supportsCardioResistance = ({ kind, activityId }: Pick<CardioPlan, 'kind' | 'activityId'>) =>
    kind === 'BIKE' && activityId !== 'ca000000-0000-4000-8000-000000000008'

type CardioField = 'distance' | 'speed' | 'actualSpeed' | 'pace' | 'incline' | 'resistance'
/** What a person can sensibly enter, and the sentence shown for anything else. */
const cardioEntry: Record<CardioField, { min: number; max: number; message: string }> = {
    distance: { min: .1, max: 200, message: '거리는 0.1~200km로 입력해 주세요.' },
    speed: { min: .1, max: 60, message: '속도는 0.1~60km/h로 입력해 주세요.' },
    actualSpeed: { min: 0, max: 60, message: '속도는 0.1~60km/h로 입력해 주세요.' },
    pace: { min: 1, max: 60, message: '페이스는 1:00~60:00으로 입력해 주세요.' },
    incline: { min: 0, max: 50, message: '경사도는 0~50%로 입력해 주세요.' },
    resistance: { min: 1, max: 100, message: '저항은 1~100으로 입력해 주세요.' },
}
/** Estimated, calculated and reduced values may lie outside the entry range. They only need the server's limits. */
const cardioStored: Partial<Record<CardioField, { min: number; max: number }>> = {
    distance: { min: .001, max: 500 }, speed: { min: .1, max: 100 }, actualSpeed: { min: 0, max: 100 }, pace: { min: .1, max: 60 },
}
const paceMinimum = cardioEntry.pace.min * 60

export function cardioWheelValue(value: string, field: CardioField) {
    const input = value.trim()
    if (!input) return ''
    const { min, max } = cardioStored[field] ?? cardioEntry[field]
    if (!/^\d+(\.\d{0,6})?$/.test(input) || Number(input) < min || Number(input) > max) throw Error(cardioEntry[field].message)
    return decimalDraft(input)
}

/** Checks a value the user typed or picked, not one that was already there. */
export function cardioEntryValue(value: string, field: CardioField) {
    const { min, max, message } = cardioEntry[field]
    if (/^\d+\.\d{3,}$/.test(value.trim())) throw Error('소수점 둘째 자리까지 입력해 주세요.')
    const number = cardioWheelValue(value, field)
    if (number && (Number(number) < min || Number(number) > max)) throw Error(message)
    return number
}

export function adjustCardioWheel(value: string, direction: -1 | 1, field: 'distance' | 'speed' | 'incline' | 'resistance') {
    const scale = field === 'resistance' ? 1 : 10
    const next = Math.round(Number(value) * scale) + direction
    return next >= 0 && next <= cardioEntry[field].max * scale ? (next / scale).toFixed(scale === 1 ? 0 : 1) : null
}

export function paceLabel(seconds: number) {
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export const cardioPaceSeconds = (value: string) => Math.round(Number(value) * 60)
export const cardioResistanceValue = (value: string) => Number(value).toFixed(0)

type CardioGoalMetric = { label: string; value: string; unit?: string }

export function cardioGoalValues(plan: CardioPlan, exactDistance = false): CardioGoalMetric[] {
    const distance = exactDistance ? cardioRecordedValue : cardioMotionValue
    const goals: CardioGoalMetric[] = [{ label: '목표 시간', value: compactDuration(plan.targetSeconds * 1000) }]
    if (supportsCardioMotion(plan.kind)) {
        if (plan.targetDistanceKm !== null)
            goals.push({ label: '목표 거리', value: distance(plan.targetDistanceKm), unit: 'km' })
        if (plan.intensity?.mode === 'PACE')
            goals.push({ label: '목표 페이스', value: paceLabel(cardioPaceSeconds(plan.intensity.value)), unit: '분/km' })
        else if (plan.intensity)
            goals.push({ label: '목표 속도', value: cardioMotionValue(plan.intensity.value), unit: 'km/h' })
    }
    if (plan.kind === 'TREADMILL' && plan.inclinePercent !== null)
        goals.push({ label: '목표 경사도', value: cardioMotionValue(plan.inclinePercent), unit: '%' })
    if (supportsCardioResistance(plan) && plan.resistance !== null)
        goals.push({ label: '목표 저항', value: cardioResistanceValue(plan.resistance) })
    return goals
}

// The API stores decimal minutes with up to six fractional digits.
export function paceFromSeconds(seconds: string) {
    return seconds === '0' ? '' : cardioWheelValue((Number(seconds) / 60).toFixed(6), 'pace')
}

export function paceDirectValue(value: string) {
    const input = value.trim()
    if (!input.includes(':')) return cardioWheelValue(input, 'pace')
    const clock = /^(\d+):([0-5]\d)$/.exec(input)
    if (!clock) throw Error('분:초 형식으로 입력해 주세요.')
    const seconds = Number(clock[1]) * 60 + Number(clock[2])
    if (seconds < paceMinimum || seconds > 3600) throw Error(cardioEntry.pace.message)
    return paceFromSeconds(String(seconds))
}

export function adjustPaceWheel(value: string, direction: -1 | 1) {
    const seconds = Number(value)
    const next = seconds === 0 && direction === 1 ? paceMinimum : seconds === paceMinimum && direction === -1 ? 0 : seconds + direction * 5
    return next >= 0 && next <= 3600 ? String(next) : null
}

export function selectCardio(value: CardioDraft, activity: CardioActivity): CardioDraft {
    if (value.standardExerciseId === activity.id && value.activityId === activity.activityId) return value
    const motion = supportsCardioMotion(activity.kind)
    return { ...value, standardExerciseId: activity.id, activityId: activity.activityId, kind: activity.kind, name: activity.name,
        distance: motion ? value.distance : '', intensity: motion ? value.intensity : '',
        intensityMode: motion ? value.intensityMode : 'SPEED',
        incline: activity.kind === 'TREADMILL' ? value.incline : '', resistance: supportsCardioResistance(activity) ? value.resistance : '',
        cadence: motion && (activity.kind === 'BIKE') === (value.kind === 'BIKE') ? value.cadence : rangeDraft() }
}

export function parseCardioPlan(d: CardioDraft): Omit<CardioPlan, 'targetSeconds'> & { targetSeconds: number | null } {
    const targetSeconds = d.seconds ? countDraft(d.seconds, 86400) : null;
    const motion = supportsCardioMotion(d.kind);
    const targetDistanceKm = motion ? cardioWheelValue(d.distance, 'distance') || null : null;
    const intensity = motion ? cardioWheelValue(d.intensity, d.intensityMode === 'SPEED' ? 'speed' : 'pace') || null : null;
    const inclinePercent = d.kind === 'TREADMILL' ? cardioWheelValue(d.incline, 'incline') || null : null;
    const resistance = supportsCardioResistance(d) ? cardioWheelValue(d.resistance, 'resistance') || null : null;
    const cadence = motion ? parseGoalRange('cadence', d.cadence) : null;
    if (!validName(d.name) || d.name.length > 100)
        throw new Error('유산소 이름·시간 및 선택값의 허용 범위를 확인해 주세요.');
    return { ...(d.activityId ? { activityId: d.activityId } : {}), ...(d.standardExerciseId ? { standardExerciseId: d.standardExerciseId } : {}), kind: d.kind, name: d.name, targetSeconds, targetDistanceKm, intensity: intensity === null ? null : { mode: d.intensityMode, value: intensity }, inclinePercent, resistance,
        ...(cadence ? { cadence } : {}) };
}
export const missingCardioTime = '유산소 목표 시간을 입력해 주세요.'
export function cardioPlan(d: CardioDraft): CardioPlan {
    const plan = parseCardioPlan(d)
    if (plan.targetSeconds === null) throw new Error(`${d.name} · ${missingCardioTime}`)
    return { ...plan, targetSeconds: plan.targetSeconds }
}

export const cardioGoalRangeBounds = { heartRateBpm: { min: 1, max: 250 }, cadence: { min: 1, max: 300 } } as const
export type CardioRangeField = keyof typeof cardioGoalRangeBounds

export function parseGoalRange(field: CardioRangeField, range: RangeDraft): CardioGoalRange | null {
    const bounds = cardioGoalRangeBounds[field]
    const parse = (value: string) => {
        if (!value.trim()) return null
        if (!/^\d+$/.test(value.trim()) || Number(value) < bounds.min || Number(value) > bounds.max)
            throw Error(`${bounds.min}~${bounds.max} 범위의 정수를 입력해 주세요.`)
        return Number(value)
    }
    const min = parse(range.min), max = parse(range.max)
    if (min !== null && max !== null && min > max) throw Error('최소값은 최대값 이하여야 해요.')
    return min === null && max === null ? null : { min, max }
}

export function cardioCadenceUnit(kind: CardioPlan['kind']) {
    return kind === 'BIKE' ? 'RPM' : 'SPM'
}

export function cardioRangeValues(plan: CardioPlan): CardioGoalMetric[] {
    const goals: CardioGoalMetric[] = []
    const add = (label: string, unit: string, range?: CardioGoalRange) => {
        if (range?.min == null && range?.max == null) return
        if (range.min === null) goals.push({ label, value: String(range.max), unit: unit + ' 이하' })
        else if (range.max === null) goals.push({ label, value: String(range.min), unit: unit + ' 이상' })
        else goals.push({ label, value: range.min === range.max ? String(range.min) : `${range.min}–${range.max}`, unit })
    }
    if (supportsCardioMotion(plan.kind)) add('목표 케이던스', cardioCadenceUnit(plan.kind), plan.cadence)
    return goals
}

export function cardioGoalText({ label, value, unit }: CardioGoalMetric) {
    const metric = unit ? value + (['%', 'km', 'km/h'].includes(unit) ? '' : '\u00a0') + unit : value
    return ['목표 저항', '목표 심박수', '목표 케이던스'].includes(label) ? label.slice(3) + ' ' + metric : metric
}

export function cardioPlanLabel(plan: CardioPlan) {
    return [...cardioGoalValues(plan), ...cardioRangeValues(plan)].map(cardioGoalText).join(' · ')
}

export function cardioPlansMatch(a: CardioPlan, b: CardioPlan) {
    return (['standardExerciseId', 'activityId', 'kind', 'name', 'targetSeconds', 'targetDistanceKm', 'inclinePercent', 'resistance'] as const)
        .every(key => a[key] === b[key])
        && a.intensity?.mode === b.intensity?.mode && a.intensity?.value === b.intensity?.value
        && a.cadence?.min === b.cadence?.min && a.cadence?.max === b.cadence?.max
}
