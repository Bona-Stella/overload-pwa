import { createRoot } from 'react-dom/client'
import { AuthContext } from '../../../src/features/auth/context.ts'
import { SettingsMain } from '../../../src/features/settings/SettingsMain.tsx'
import { PublicCatalog } from '../../../src/features/workout-online/PublicCatalog.tsx'
import { catalogSamples } from './catalog-samples.ts'
import '../../../src/index.css'

const exercises = catalogSamples.slice(0, 1)
const noop = () => {}
const root = createRoot(document.getElementById('root'))
const videos = {
  portrait: new URL('./media/portrait.mp4', import.meta.url).href,
  landscape: new URL('./media/landscape.mp4', import.meta.url).href,
}

window.renderTierSample = (tier, aspect, publicDemo) => {
  const userId = crypto.randomUUID()
  delete document.body.dataset.videoRequested
  const api = {
    exerciseDetail: async () => ({ ...exercises[0], primaryMuscles: [], secondaryMuscles: [] }),
    exerciseDemoVideo: async () => {
      document.body.dataset.videoRequested = 'true'
      return { videoUrl: videos[aspect], demoExerciseName: '검수용 영상', fallback: false }
    },
  }
  root.render(<AuthContext key={userId} value={{ state: { status: 'authenticated', userId, tier } }}>
    <main data-sample={aspect}>
      <SettingsMain tier={tier} publicDemo={publicDemo} account={{ email: 'a•••@e•••.test' }}
        onAccount={noop} onRest={noop} onCatalog={noop} onLogout={noop} />
      <PublicCatalog api={api} userId={userId} onInvalid={noop} onBack={noop} prefetched={exercises} />
    </main>
  </AuthContext>)
}
