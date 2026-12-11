import type { ReactNode } from 'react'
import { iconGlyphs } from '../icons/glyphs.ts'
import achievementStyles from './AchievementMark.module.css'
import styles from './WeekDateGrid.module.css'

type DateItem = {
  date: string
  selectable?: boolean
  weekday: string
  label: string
  mark?: string
  markStatus?: string
  info?: ReactNode
  infoLabel?: string
  infoTitle?: string
  infoStatus?: string
  counts?: ReactNode
}

export function WeekDateGrid({ days, today, selected = null, previousSelected, selectedDates, onSelect, label, disabled, vertical, dateDot = false, checkSelection = false, fillWeek = false }: {
  days: DateItem[]
  today: string
  selected?: string | null
  previousSelected?: string | null
  selectedDates?: readonly string[]
  onSelect?: (date: string) => void
  label: string
  disabled?: boolean
  vertical?: boolean
  dateDot?: boolean
  checkSelection?: boolean
  fillWeek?: boolean
}) {
  return <div role="group" aria-label={label} className={styles.grid}
    data-week-grid data-date-dot={dateDot || undefined} data-vertical={vertical || undefined} data-date-choice={!!selectedDates || undefined}
    data-check-selection={checkSelection || undefined}>
    {days.map(({ date, selectable = true, weekday, label, mark, markStatus, info, infoLabel, infoTitle, infoStatus, counts }) => {
      const isSelected = selectedDates ? selectedDates.includes(date) : selected === date
      const isToday = date === today
      const isPast = !onSelect && date < today
      const showDot = (selected ?? today) === date
      const item = {
        'aria-current': isToday ? 'date' as const : undefined,
        'data-week-day': date, className: styles.day,
      }
      const content = <>
        {dateDot
          ? !vertical && <span className={styles.dateSlot} aria-hidden="true" data-week-dot={showDot || undefined}>
            {!showDot && <span className={styles.date}>{date.slice(8)}</span>}
          </span>
          : <time className={styles.date} dateTime={date} data-past={isPast}>{date.slice(8)}</time>}
        <strong className={`${styles.mark} ${achievementStyles.mark}`} data-state={markStatus}
          data-week-active={dateDot && showDot && !disabled || undefined}
          data-week-previous={dateDot && date === previousSelected && !showDot || undefined} aria-hidden={checkSelection || undefined}>
          {checkSelection && isSelected ? iconGlyphs.check : mark ?? weekday}
        </strong>
        {info !== undefined && <span className={`${styles.info} ${achievementStyles.mark}`} role={infoLabel ? "img" : undefined} aria-label={infoLabel} data-week-info data-state={infoStatus} data-past={isPast} title={infoTitle}>{info}</span>}
        {counts}
      </>
      return onSelect && selectable
        ? <button key={date} type="button" {...item} aria-label={label} aria-pressed={isSelected} disabled={disabled}
          onClick={() => onSelect(date)}>{content}</button>
        : <div key={date} {...item} title={label}>{content}</div>
    })}
    {fillWeek && !vertical && <WeekDatePlaceholders dayCount={days.length} />}
  </div>
}

export function WeekDatePlaceholders({ dayCount }: { dayCount: number }) {
  return Array.from({ length: 7 - dayCount }, (_, index) => <div key={index} className={`${styles.day} ${styles.emptyDay}`} data-week-empty aria-hidden="true">
    <span className={styles.date}>–</span><span className={styles.mark}>–</span><span className={styles.info}>–</span>
  </div>)
}
