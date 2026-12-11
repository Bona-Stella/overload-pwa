import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AuthError } from '../auth/api.ts'
import { Card } from '../../components/ui.tsx'
import type { ExerciseDemo, ExerciseDemoLoader } from './api.ts'
import styles from './PublicCatalog.module.css'

type VideoResult = {
  load: ExerciseDemoLoader; exerciseId: string; video?: ExerciseDemo | null; failure?: 'limit' | 'unavailable' | 'denied'
}

export function ExerciseDemoVideo({ exerciseId, load }: { exerciseId: string; load: ExerciseDemoLoader }) {
  const [result, setResult] = useState<VideoResult>()
  const current = result?.load === load && result?.exerciseId === exerciseId ? result : undefined
  useEffect(() => {
    const abort = new AbortController()
    // Wait for the committed detail, including React's development remount.
    queueMicrotask(async () => {
      if (abort.signal.aborted) return
      try {
        if (navigator.onLine === false) throw Error('Offline')
        const video = await load(exerciseId, abort.signal)
        if (!abort.signal.aborted) setResult({ load, exerciseId, video })
      } catch (error) {
        if (!abort.signal.aborted) {
          const failure = error instanceof AuthError && error.code === 'EXERCISE_VIDEO_PLUS_REQUIRED' ? 'denied'
            : error instanceof AuthError && error.status === 429 && error.code === 'EXERCISE_VIDEO_LIMIT' ? 'limit' : 'unavailable'
          setResult({ load, exerciseId, failure })
        }
      }
    })
    return () => abort.abort()
  }, [exerciseId, load])

  if (current?.failure === 'denied') return null
  const video = current?.video
  return <Card>
    <h2>동작 시연</h2>
    {video ? <VideoPlayer key={exerciseId} url={video.videoUrl} name={video.demoExerciseName}
      onError={() => setResult(previous =>
        previous === current ? { ...current, video: undefined, failure: 'unavailable' } : previous)} /> :
      <div className={styles.videoFrame}>
        <span aria-hidden="true">▧</span>
        {current?.failure === 'limit' ? <div role="status"><strong>영상 조회 한도에 도달했습니다</strong>
          <p>다음 이용 가능 시간에 다시 시도해 주세요.</p></div> :
          <p role="status">{current?.failure ? '동작 시연 영상을 불러오지 못했습니다.' :
            current ? '동작 시연 영상을 제공하지 않습니다.' : '동작 시연 영상을 불러오는 중입니다.'}</p>}
      </div>}
    {video && <div className={styles.videoCaption}>
      <p className={styles.description}>{video.fallback ? '테스트용 대체 영상' : '연동 테스트'} · {video.demoExerciseName}</p>
      <p className={styles.description}>영상 출처: AscendAPI · ExerciseDB V2</p>
    </div>}
  </Card>
}

function VideoPlayer({ url, name, onError }: { url: string; name: string; onError: () => void }) {
  const player = useRef<HTMLVideoElement>(null)
  useLayoutEffect(() => {
    const video = player.current
    if (!video) return
    let active = true
    queueMicrotask(() => { if (active) video.src = url })
    return () => {
      active = false
      if (!video.hasAttribute('src')) return
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  }, [url])
  return <video ref={player} className={styles.demoVideo} aria-label={name}
    muted autoPlay loop playsInline onError={onError} />
}
