import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AuthError } from '../auth/api.ts'
import styles from './PublicCatalog.module.css'

type VideoLoader = (signal: AbortSignal) => Promise<string | null>
type VideoResult = { load: VideoLoader; url?: string | null; failure?: 'limit' | 'unavailable' }

export function ExerciseDemoVideo({ load }: { load?: VideoLoader }) {
  const [result, setResult] = useState<VideoResult>()
  const current = result?.load === load ? result : undefined
  useEffect(() => {
    if (!load) return
    const abort = new AbortController()
    // Wait for the committed detail, including React's development remount.
    queueMicrotask(async () => {
      if (abort.signal.aborted) return
      try {
        if (navigator.onLine === false) throw Error('Offline')
        const url = await load(abort.signal)
        if (!abort.signal.aborted) setResult({ load, url })
      } catch (error) {
        if (!abort.signal.aborted) {
          const failure = error instanceof AuthError && error.status === 429 && error.code === 'EXERCISE_VIDEO_LIMIT'
            ? 'limit' : 'unavailable'
          setResult({ load, failure })
        }
      }
    })
    return () => abort.abort()
  }, [load])

  const url = current?.url
  return <>
    <h2>{url ? '동작 시연 - 연동 테스트' : '동작 시연'}</h2>
    {url && <p className={styles.description}>API 연동 검수용 영상이며 현재 운동 종목과 일치하지 않을 수 있습니다.</p>}
    {url ? <VideoPlayer key={url} url={url} onError={() => setResult(previous =>
      previous && previous.load === load && previous.url === url ? { load: previous.load, failure: 'unavailable' } : previous)} /> :
      <div className={styles.videoFrame}>
        <span aria-hidden="true">▧</span>
        {current?.failure === 'limit' ? <div role="status"><strong>영상 조회 한도에 도달했습니다</strong>
          <p>다음 이용 가능 시간에 다시 시도해 주세요.</p></div> :
          <p role="status">{current?.failure ? '동작 시연 영상을 불러오지 못했습니다.' :
            current || !load ? '동작 시연 영상을 제공하지 않습니다.' : '동작 시연 영상을 불러오는 중입니다.'}</p>}
      </div>}
    {url && <p className={styles.description}>영상 출처: AscendAPI · ExerciseDB V2</p>}
  </>
}

function VideoPlayer({ url, onError }: { url: string; onError: () => void }) {
  const player = useRef<HTMLVideoElement>(null)
  const [aspectRatio, setAspectRatio] = useState<string>()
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
  return <div className={styles.videoFrame} style={{ aspectRatio }}>
    <video ref={player} className={styles.demoVideo} aria-label="연동 테스트 운동 영상"
      muted autoPlay loop playsInline onError={onError} onLoadedMetadata={event => {
        const { videoWidth, videoHeight } = event.currentTarget
        if (Number.isFinite(videoWidth) && videoWidth > 0 && Number.isFinite(videoHeight) && videoHeight > 0) {
          setAspectRatio(`${videoWidth} / ${videoHeight}`)
        }
      }} />
  </div>
}
