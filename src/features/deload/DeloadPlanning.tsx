import { useId, useState } from 'react'
import { Button, Card, StatusNotice } from '../../components/ui.tsx'
import { ContentError, WarningNotice } from '../../components/common-ui/ContentFeedback.tsx'
import { SelectDropdown } from '../../components/common-ui/SelectDropdown.tsx'
import { WeekDateGrid } from '../../components/common-ui/WeekDateGrid.tsx'
import segmented from '../../components/common-ui/SegmentedControl.module.css'
import { Icon } from '../../components/icons/Icon.tsx'
import { approvalChevron } from '../../components/icons/workout.tsx'
import buttonStyles from '../../components/ui.module.css'
import { dayOfWeek, weekdays } from '../home/model.ts'
import { presetLimit, presetNumber } from '../workout-online/preset-schedule.ts'
import type { SchedulePreset } from '../workout-online/preset-schedule.ts'
import { methods } from './api.ts'
import type { Choice, Method, Option } from './api.ts'
import { deloadDateLabel, issueLabel, methodTitle } from './presentation.ts'
import styles from './Deload.module.css'

export type PlanningChoice = Choice | { method: 'TWO'; split: 'UPPER_LOWER'; dates: string[] }

const descriptions = {
  KEEP: '선택한 원본의 운동 요일·분할 방식 유지 · 운동량만 감소',
  FREE: '정해진 운동 일정 없이 원하는 날 자유롭게 운동을 구성합니다.',
  REST: '7일간 운동 계획 없이 휴식',
} as const

const splits = {
  THREE: [
    { id: 'PPL', title: 'PPL 분배' },
    { id: 'EQUAL', title: '균등 분배' },
  ],
  TWO: [
    { id: 'FRONT_BACK', title: '전면·후면' },
    { id: 'EQUAL', title: '균등 분배' },
    { id: 'UPPER_LOWER', title: '상체·하체' },
  ],
} as const

export function DeloadPlanPresets({ presets, selected, pending, onSelect, onDetails }: {
  presets?: SchedulePreset[]; selected: string; pending: boolean; onSelect: (id: string) => void; onDetails: () => void
}) {
  const options = presets?.slice(0, presetLimit).map((preset, index) => ({ id: preset.id, name: `${presetNumber(index)}. ${preset.name}` }))
  return <Card aria-label="주간 루틴 일정 선택">
    <div className={styles.planPresetHeading}>
      <h2>주간 루틴 일정 선택</h2>
      <Button compact className={buttonStyles.cardAction} disabled={!options?.some(option => option.id === selected)}
        pending={pending} onClick={onDetails}>상세보기</Button>
    </div>
    {options?.length ? <SelectDropdown label="주간 루틴 일정 선택" options={options} value={selected}
      disabled={pending} onChange={onSelect} /> : <StatusNotice>주간 루틴 일정 목록을 불러오지 못했어요.</StatusNotice>}
  </Card>
}

export function DeloadPlanMethods({ options, choice, setChoice, dates, pending }: {
  options: Option[]; choice: PlanningChoice; setChoice: (choice: PlanningChoice) => void; dates: string[]; pending: boolean
}) {
  const name = useId()
  const [collapsed, setCollapsed] = useState(false)
  const pickMethod = (method: Method, alternatives: Option[]) => {
    if (pending) return
    const option = alternatives.find(item => item.available) ?? alternatives[0]
    if (!option) return
    setCollapsed(false)
    setChoice({ method, split: option.split, dates: option.available ? option.suggestedDates : [] })
  }
  return <fieldset className={styles.fields} aria-label="디로딩 운동 방식">
    {methods.map(method => {
      const alternatives = options.filter(option => option.method === method)
      const selected = choice.method === method
      const expanded = selected && !collapsed
      const missing = !alternatives.length
      const datesUnavailable = !missing && alternatives.every(option => !option.available
        && option.issues.some(issue => issue.code === 'DELOAD_INSUFFICIENT_DATES'))
      const unavailable = missing || datesUnavailable
      const panelId = `${name}-${method}`
      const selectedOption = alternatives.find(option => option.split === choice.split)
      const description = method === 'KEEP' || method === 'FREE' || method === 'REST' ? descriptions[method] : undefined
      const splitOptions = method === 'THREE' || method === 'TWO' ? splits[method] : undefined
      const reason = selectedOption?.issues.length ? [...new Set(selectedOption.issues.map(issue => issueLabel(issue.code)))].join(' ')
          : '현재 선택한 방식으로 운동 일정을 구성할 수 없어요. 다른 방식을 선택해 주세요.'
      return <Card className={styles.planMethod} key={method} data-selected={selected || undefined}>
        <div className={styles.planMethodHeading}>
          <label className={styles.planRadio}>
            <input type="radio" name={name} checked={selected} disabled={unavailable} aria-disabled={pending || undefined}
              onChange={() => pickMethod(method, alternatives)} onClick={() => { if (selected && !pending) setCollapsed(false) }} />
            <strong className={styles.planMethodTitle}>{methodTitle[method]}</strong>
          </label>
          <Button variant="quiet" shape="control" className={styles.planCollapse} disabled={unavailable} pending={pending}
            aria-expanded={expanded} aria-controls={panelId} aria-label={`${methodTitle[method]} ${expanded ? '접기' : '펼치기'}`}
            onClick={() => selected ? setCollapsed(expanded) : pickMethod(method, alternatives)}>
            <Icon icon={approvalChevron} />
          </Button>
        </div>
        {unavailable && <p className={`${styles.planUnavailable} muted small`}>{datesUnavailable
          ? '배정할 수 있는 날짜가 부족해요.' : '이 주간 일정에서는 선택할 수 없어요.'}</p>}
        <div id={panelId} className={styles.planMethodBody} hidden={!expanded}>
          {expanded && <>
            {description && <p className="small">{description}</p>}
            {splitOptions && <div className={segmented.segment} data-options={method === 'TWO' ? 'three' : undefined}
              role="group" aria-label="운동 분할 방식">
              {splitOptions.map(split => <Button key={split.id} aria-pressed={choice.split === split.id} pending={pending}
                onClick={() => {
                  if (pending || choice.split === split.id) return
                  const option = alternatives.find(item => item.split === split.id)
                  const selectedDates = selectedOption?.available ? choice.dates : option?.suggestedDates ?? []
                  if (split.id === 'UPPER_LOWER') setChoice({ method: 'TWO', split: split.id, dates: [] })
                  else setChoice({ method, split: split.id, dates: option?.available ? selectedDates : [] })
                }}>{split.title}</Button>)}
            </div>}
            {choice.split === 'UPPER_LOWER' ? <WarningNotice>
              상체·하체로 운동 일정을 구성할 수 없어요.<br />다른 분할 방식을 선택해 주세요.
            </WarningNotice>
              : !selectedOption?.available ? <ContentError embedded title={reason} />
              : splitOptions && <DeloadDatePicker dates={dates} selected={choice.dates} limit={selectedOption.suggestedDates.length}
                disabled={pending} checkSelection onChange={selectedDates => setChoice({ ...choice, dates: selectedDates })} />}
          </>}
        </div>
      </Card>
    })}
  </fieldset>
}

export function DeloadDatePicker({ dates, selected, limit, disabled, checkSelection, onChange }: {
  dates: string[]; selected: string[]; limit: number; disabled?: boolean; checkSelection?: boolean; onChange: (dates: string[]) => void
}) {
  return <>
    <div className={styles.heading}><h3>운동 요일 선택</h3><span className="muted small">{selected.length}/{limit}일</span></div>
    <WeekDateGrid label="운동 요일 선택" today={dates[0]} selectedDates={selected} disabled={disabled} checkSelection={checkSelection}
      days={dates.map(date => ({ date, label: deloadDateLabel(date), weekday: weekdays[dayOfWeek(date) - 1] }))}
      onSelect={date => {
        if (selected.includes(date)) onChange(selected.filter(value => value !== date))
        else if (selected.length < limit) onChange([...selected, date].sort())
      }} />
    <p className="muted small">{selected.length === limit
      ? '요일을 바꾸려면 선택한 날짜를 먼저 해제해 주세요.' : `운동할 날짜를 ${limit - selected.length}개 더 선택해 주세요.`}</p>
  </>
}
