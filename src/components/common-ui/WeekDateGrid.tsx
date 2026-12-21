import { Glyph } from '../icons/Glyph.tsx'
import { useRef } from 'react'
import type { ReactNode } from 'react'
import achievementStyles from './AchievementMark.module.css'
import styles from './WeekDateGrid.module.css'
import { useWeekSwap } from './useWeekSwap.ts'
import type { WeekSwap } from './useWeekSwap.ts'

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
  swapValue?: string | null
}

export function WeekDateGrid({ days, today, selected = null, previousSelected, selectedDates, onSelect, label, disabled, vertical, verticalDates = false, dateDot = false, checkSelection = false, fillWeek = false, swap }: {
  days: DateItem[]
  today: string
  selected?: string | null
  previousSelected?: string | null
  selectedDates?: readonly string[]
  onSelect?: (date: string) => void
  label: string
  disabled?: boolean
  vertical?: boolean
  verticalDates?: boolean
  dateDot?: boolean
  checkSelection?: boolean
  fillWeek?: boolean
  swap?: WeekSwap
}) {
  const swapEnabled = !disabled && !!swap && swap.enabled !== false
  const grid = useRef<HTMLDivElement>(null)
  const interaction = useWeekSwap(grid, swap, days, vertical, swapEnabled)
  const source = interaction.drag?.from ?? interaction.choice?.from
  const canStartSwap = !!swap && !disabled && days.some(day => days.some(target => interaction.allowed(day.date, target.date)))
  return <><div ref={grid} role="group" aria-label={label} className={styles.grid}
    aria-busy={interaction.pending || undefined} data-week-swap={swapEnabled && canStartSwap || undefined}
    onPointerMove={swap ? interaction.move : undefined} onPointerUp={swap ? interaction.finish : undefined}
    onPointerCancel={swap ? interaction.cancelPointer : undefined} onLostPointerCapture={swap ? interaction.cancelPointer : undefined}
    onPointerLeave={swap ? interaction.leave : undefined}
    onContextMenu={swap ? interaction.contextMenu : undefined} onKeyDown={swap ? interaction.keyDown : undefined}
    data-week-grid data-date-dot={dateDot || undefined} data-vertical={vertical || undefined} data-vertical-dates={vertical && verticalDates || undefined} data-date-choice={!!selectedDates || undefined}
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
          ? (!vertical || verticalDates) && <span className={styles.dateSlot} aria-hidden="true" data-week-dot={showDot || undefined}>
            {!showDot && <span className={styles.date}>{date.slice(8)}</span>}
          </span>
          : <time className={styles.date} dateTime={date} data-past={isPast}>{date.slice(8)}</time>}
        <strong className={`${styles.mark} ${achievementStyles.mark}`} data-state={markStatus}
          data-week-active={dateDot && showDot && !disabled || undefined}
          data-week-previous={dateDot && date === previousSelected && !showDot || undefined} aria-hidden={checkSelection || undefined}>
          {checkSelection && isSelected ? <Glyph name="check" /> : mark ?? weekday}
        </strong>
        {info !== undefined && <span className={`${styles.info} ${achievementStyles.mark}`} role={infoLabel ? "img" : undefined} aria-label={infoLabel} data-week-info data-state={infoStatus} data-past={isPast} title={infoTitle}>{info}</span>}
        {counts}
      </>
      return onSelect && selectable
        ? <button key={date} type="button" {...item} aria-label={label}
          aria-pressed={interaction.choice ? date === interaction.choice.from : isSelected} disabled={disabled}
          data-swap-source={date === interaction.drag?.from || undefined}
          data-swap-picked={date === interaction.choice?.from || undefined}
          data-swap-candidate={!!source && interaction.allowed(source, date) || undefined}
          data-swap-target={date === interaction.drag?.to || undefined}
          data-swap-settled={interaction.settled.includes(date) || undefined}
          aria-disabled={(interaction.pending || !!source && date !== source && !interaction.allowed(source, date)) || undefined}
          onPointerDown={swap ? event => interaction.start(event, date) : undefined}
          onClick={event => interaction.click(event, date, () => onSelect(date))}>{content}</button>
        : <div key={date} {...item} title={label}>{content}</div>
    })}
    {fillWeek && !vertical && <WeekDatePlaceholders dayCount={days.length} />}
  </div>{(canStartSwap || interaction.pending || interaction.message) &&
    <span className={interaction.pending || interaction.showNotice ? styles.swapPending : 'sr-only'} role="status">{interaction.message}</span>}
  </>
}

export function WeekDatePlaceholders({ dayCount }: { dayCount: number }) {
  return Array.from({ length: 7 - dayCount }, (_, index) => <div key={index} className={`${styles.day} ${styles.emptyDay}`} data-week-empty aria-hidden="true">
    <span className={styles.date}>–</span><span className={styles.mark}>–</span><span className={styles.info}>–</span>
  </div>)
}
