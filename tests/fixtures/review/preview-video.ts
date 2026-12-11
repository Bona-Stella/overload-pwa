import { useAccountTier } from '../../../src/features/auth/context.ts'
import type { ExerciseDemoLoader } from '../../../src/features/workout-online/api.ts'
import { catalogSamples } from './catalog-samples.ts'
import landscape from './media/landscape.mp4?url&no-inline'
import portrait from './media/portrait.mp4?url&no-inline'

const loadDemo: ExerciseDemoLoader = async (id, signal) => {
  signal.throwIfAborted()
  const exercise = catalogSamples.find(entry => entry.id === id)
  if (!exercise) return null
  return { videoUrl: id === catalogSamples[0].id ? landscape : portrait, demoExerciseName: exercise.name, fallback: false }
}

export function useReviewVideo() {
  return useAccountTier() === 'PLUS' ? loadDemo : undefined
}
