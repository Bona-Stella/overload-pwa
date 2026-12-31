import { useExerciseDetails } from '../../components/search-detail-context.ts'
import { Button } from '../../components/ui.tsx'
import styles from './WorkoutFlow.module.css'

export function WorkoutTitleAction({ exerciseId, name, title = name, preview }: {
  exerciseId?: string; name: string; title?: string; preview: boolean
}) {
  const open = useExerciseDetails()
  if (!open || !exerciseId || preview) return title
  return <Button variant="quiet" shape="control" className={styles.titleAction} data-workout-title-detail
    aria-label={`${title} 상세보기`} onClick={event => open({ exerciseId, name }, event.currentTarget, 'workout')}>
    {title}
  </Button>
}
