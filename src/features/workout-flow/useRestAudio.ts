import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Scope } from '../workout-online/types.ts'
import { retiredWorkoutScope } from '../workout-online/workout-generation.ts'
import { counter } from '../workout-online/validation.ts'
import { RestAudio } from './rest-audio.ts'

type SampleResult = 'finished' | 'cancelled' | 'unavailable'

export function useRestAudio(enabled: boolean, volume: number) {
  const [audio] = useState(() => new RestAudio(() => {
    const Audio = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    return Audio && new Audio()
  }, () => document.hidden))
  const sampleRequest = useRef(0)

  const stop = useCallback(() => { sampleRequest.current++; audio.stop() }, [audio])
  const unlock = useCallback(() => audio.prepare(true), [audio])
  const play = useCallback((count: 1 | 3) => audio.play(count), [audio])

  useLayoutEffect(() => { audio.setOutput({ enabled, volume }) }, [audio, enabled, volume])
  useLayoutEffect(() => () => { stop(); audio.dispose() }, [audio, stop])
  useEffect(() => {
    const hide = () => { stop(); audio.hide() }
    const foreground = () => {
      if (document.hidden) hide()
      else void audio.prepare(false, true)
    }
    document.addEventListener('visibilitychange', foreground)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', foreground)
    window.addEventListener('focus', foreground)
    return () => {
      document.removeEventListener('visibilitychange', foreground)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', foreground)
      window.removeEventListener('focus', foreground)
    }
  }, [audio, stop])
  const sample = useCallback(async (count: 1 | 3, onStarted: () => void): Promise<SampleResult> => {
    stop()
    const request = sampleRequest.current
    const ready = await unlock()
    if (request !== sampleRequest.current) return 'cancelled'
    if (!ready) return 'unavailable'
    return new Promise(resolve => {
      if (audio.play(count, () => resolve('finished'), () => resolve('cancelled'))) onStarted()
      else resolve('unavailable')
    })
  }, [audio, stop, unlock])
  return { play, stop, unlock, sample, keep: audio.keep }
}

type RestTimerAudioOptions = {
  id: string | null
  ends?: number
  remaining: number
  now?: number
  countdown: boolean
  middleAt?: number
  userId?: string
  dataGeneration?: string
  workoutId?: string
}

const submissionKey = (userId: string) => `overload.rest-alert-submissions.v1:${userId}`
export function discardEarlierRestAudio(scope: Scope, all = false) {
  const key = submissionKey(scope.userId)
  const raw = localStorage.getItem(key)
  if (raw === null) return
  let generation: unknown
  try { generation = JSON.parse(raw)?.dataGeneration } catch { /* Clear an unreadable submission history. */ }
  if (all || !counter(generation) || BigInt(generation) < BigInt(scope.dataGeneration)) localStorage.removeItem(key)
}

function submittedAlerts(key: string, workoutId: string): string[] {
  try {
    const history = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (history?.workoutId === workoutId && Array.isArray(history.events)) return history.events
  } catch { /* In-memory deduplication still works when storage is unavailable. */ }
  return []
}

export function useRestTimerAudio(audio: ReturnType<typeof useRestAudio>, {
  id, ends, remaining, now, countdown, middleAt, userId, dataGeneration, workoutId,
}: RestTimerAudioOptions) {
  const { play, stop, unlock, keep } = audio
  const previous = useRef<{ id: string; ends: number; seconds: number; middleDue: boolean } | null>(null)
  const submitted = useRef(new Set<string>())

  useLayoutEffect(() => {
    previous.current = null
    return stop
  }, [ends, id, stop])
  useLayoutEffect(() => {
    // A crossing while the page is hidden must never fire on return.
    const reset = () => { previous.current = null }
    document.addEventListener('visibilitychange', reset)
    window.addEventListener('pagehide', reset)
    return () => {
      document.removeEventListener('visibilitychange', reset)
      window.removeEventListener('pagehide', reset)
    }
  }, [])
  useEffect(() => {
    if (!id) return
    // Any tap during a rest can bring the sound back, also on the dimmed screen that blocks other input.
    // iPhone sends no click for plain areas, so the end of the touch counts too.
    const wake = () => { if (navigator.userActivation?.isActive !== false) void unlock() }
    const events = ['touchend', 'click', 'keydown']
    for (const event of events) window.addEventListener(event, wake, { capture: true, passive: true })
    return () => { for (const event of events) window.removeEventListener(event, wake, true) }
  }, [id, unlock])
  useEffect(() => {
    if (document.hidden || !id || ends === undefined
      || userId && dataGeneration && retiredWorkoutScope({ userId, dataGeneration })) return
    // The React render may be delayed by the browser. Check the real deadline again at playback.
    const seconds = Math.ceil((ends - Date.now()) / 1000)
    if (seconds <= 0) { stop(); return }
    keep()
    const last = previous.current
    const sameRest = last?.id === id && last.ends === ends
    const middleDue = middleAt !== undefined && seconds === middleAt && sameRest
      && (last.seconds === middleAt + 1 || last.middleDue)
    previous.current = { id, ends, seconds, middleDue }
    const count = middleDue ? 3 : countdown && seconds <= 5 ? 1 : null
    if (!count) return

    const event = count === 3 ? `middle:${id}` : `countdown:${id}:${ends}:${seconds}`
    if (submitted.current.has(event)) return
    const storageKey = userId && submissionKey(userId)
    const history = storageKey && workoutId ? submittedAlerts(storageKey, workoutId) : []
    if (history.includes(event) || !play(count)) return

    // Record submission once. Web Audio cannot confirm the device emitted sound.
    submitted.current.add(event)
    if (storageKey && workoutId) {
      try { localStorage.setItem(storageKey, JSON.stringify({ workoutId, dataGeneration, events: [...history, event] })) }
      catch { /* The current view already remembers the submission. */ }
    }

  }, [id, ends, remaining, now, countdown, middleAt, userId, dataGeneration, workoutId, play, stop, keep])
}
