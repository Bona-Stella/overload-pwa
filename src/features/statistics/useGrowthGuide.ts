import { useSyncExternalStore } from 'react'

const changeEvent = 'overload:weekly-muscle-growth-guide'
const defaultSelection = () => 'off:baseline'

function subscribe(notify: () => void) {
  window.addEventListener('storage', notify)
  window.addEventListener(changeEvent, notify)
  return () => {
    window.removeEventListener('storage', notify)
    window.removeEventListener(changeEvent, notify)
  }
}

export function useGrowthGuide(userId?: string) {
  const key = userId ? 'overload.weekly-muscle-growth-guide.v1:' + userId : null
  const selection = useSyncExternalStore(subscribe, () => {
    try { return key ? localStorage.getItem(key) ?? defaultSelection() : defaultSelection() }
    catch { return defaultSelection() }
  }, defaultSelection)
  const enabled = selection.startsWith('on:')
  const mode = selection.endsWith(':focus') ? 'focus' : 'baseline'
  function save(nextEnabled: boolean, nextMode: typeof mode) {
    if (!key) return
    try {
      localStorage.setItem(key, (nextEnabled ? 'on:' : 'off:') + nextMode)
      window.dispatchEvent(new Event(changeEvent))
    } catch { return }
  }
  return { enabled, mode, save } as const
}
