import { Component } from 'react'
import type { ReactNode, RefObject } from 'react'
import { animateWorkout, exerciseEasing, exerciseSlideDistance, exerciseSlideDuration, finishWorkoutMotion, workoutMotionAllowed } from './workoutMotion.ts'
import styles from './WorkoutFlow.module.css'

type Props = {
  viewport: RefObject<HTMLDivElement | null>
  exerciseId: string
  position: number
  skip: boolean
  children: ReactNode
}
type Snapshot = { page: HTMLElement; top: number; width: number; distance: number }
const handoff = .42

// Capture the visual source before React replaces its exercise data.
export class ExerciseSlide extends Component<Props, Record<string, never>, Snapshot | null> {
  private cancel?: () => void

  getSnapshotBeforeUpdate(previous: Props): Snapshot | null {
    if (previous.exerciseId === this.props.exerciseId) return null
    this.cancel?.()
    const viewport = this.props.viewport.current
    if (this.props.skip || !workoutMotionAllowed() || !viewport || viewport.hasAttribute('data-swiping')) return null
    const page = viewport.querySelector<HTMLElement>('[data-swipe-current]')
    const direction = Math.sign(this.props.position - previous.position)
    if (!page?.getClientRects().length || !direction || typeof page.animate !== 'function') return null
    const rect = page.getBoundingClientRect()
    const visual = page.cloneNode(true) as HTMLElement
    visual.removeAttribute('data-swipe-current')
    visual.inert = true
    visual.setAttribute('aria-hidden', 'true')
    visual.dataset.exerciseOutgoing = ''
    visual.classList.add(styles.slideOutgoing)
    for (const node of visual.querySelectorAll('[id], [name], [autofocus]')) {
      node.removeAttribute('id')
      node.removeAttribute('name')
      node.removeAttribute('autofocus')
    }
    return { page: visual, top: rect.top, width: rect.width, distance: exerciseSlideDistance * direction }
  }

  componentDidUpdate(_previous: Props, _state: Record<string, never>, snapshot: Snapshot | null) {
    if (this.props.skip) this.cancel?.()
    const viewport = this.props.viewport.current
    const current = viewport?.querySelector('[data-swipe-current]')
    if (!snapshot || !viewport || !current?.getClientRects().length) return
    const { page, top, width, distance } = snapshot
    page.style.top = top - viewport.getBoundingClientRect().top + 'px'
    page.style.width = width + 'px'
    viewport.dataset.exerciseSliding = ''
    viewport.append(page)

    // The single live pane is already committed. The visual source leaves before it is revealed.
    const animations = [
      ...animateWorkout([page], [
        { opacity: 1, translate: '0px 0px', offset: 0, easing: exerciseEasing },
        { opacity: 0, translate: `${-distance}px 0px`, offset: handoff },
        { opacity: 0, translate: `${-distance}px 0px`, offset: 1 },
      ], exerciseSlideDuration, 'workout-exercise-out', 'linear'),
      ...animateWorkout([current], [
        { opacity: 0, translate: `${distance}px 0px`, offset: 0 },
        { opacity: 0, translate: `${distance}px 0px`, offset: handoff, easing: exerciseEasing },
        { opacity: 1, translate: '0px 0px', offset: 1 },
      ], exerciseSlideDuration, 'workout-exercise-in', 'linear'),
    ]
    this.cancel = finishWorkoutMotion(animations, () => {
      page.remove()
      delete viewport.dataset.exerciseSliding
      this.cancel = undefined
    })
  }

  componentWillUnmount() {
    this.cancel?.()
  }

  render() {
    return <div ref={this.props.viewport} className={styles.swipeViewport} data-exercise-swipe>{this.props.children}</div>
  }
}
