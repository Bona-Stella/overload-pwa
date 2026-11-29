type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
export type PwaVersion = 'unconfirmed' | 'checking' | 'current' | 'preparing' | 'waiting' | 'updating' | 'failed'
type State = { ready: boolean; version: PwaVersion; installable: boolean; release?: string; latest: boolean }
let state: State = { ready: false, version: 'unconfirmed', installable: false, latest: false }
let registration: ServiceWorkerRegistration | null = null
let registering: Promise<ServiceWorkerRegistration> | null = null
let prompt: InstallPrompt | null = null
let started = false
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach(fn => fn()) }
export const pwaSnapshot = () => state
export const subscribePwa = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn) } }

async function isPublishedRelease(release: string) {
  try {
    const appFiles = [...document.querySelectorAll('script[type="module"][src], link[rel="stylesheet"][href], link[rel="modulepreload"][href]')]
      .map(element => element.getAttribute('src') ?? element.getAttribute('href'))
      .filter(path => path?.startsWith('/assets/') && /\.(?:js|css)$/.test(path))
    const response = await fetch('/release.json', { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    if (!response.ok) return false
    const published = await response.json()
    return published?.version === release && appFiles.some(path => path?.endsWith('.js')) && Array.isArray(published.appFiles)
      && published.appFiles.length === appFiles.length && appFiles.every(path => published.appFiles.includes(path))
  } catch {
    return false
  }
}

function observeRegistration(value: ServiceWorkerRegistration) {
  registration = value
  const observeWorker = (worker: ServiceWorker) => {
    worker.addEventListener('statechange', () => {
      if (worker.state === 'redundant') set({ version: value.waiting ? 'waiting' : 'failed' })
      else if (value.waiting) set({ version: 'waiting' })
      else if (worker.state === 'activated') {
        set({ ready: true, version: 'unconfirmed' })
        if (state.release) void checkUpdate()
      }
    })
  }
  const watchInstalling = () => {
    if (!value.installing) return
    set({ version: 'preparing', latest: false })
    observeWorker(value.installing)
  }
  value.addEventListener('updatefound', watchInstalling)
  set({ ready: !!value.active })
  if (value.installing) watchInstalling()
  else if (value.waiting) { set({ version: 'waiting' }); observeWorker(value.waiting) }
  return value
}

export function registerPwa() {
  if (started) return
  started = true
  const release = window.document?.querySelector<HTMLMetaElement>('meta[name="overload-release"]')?.content
  if (release) set({ release })
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); prompt = event as InstallPrompt; set({ installable: true }) })
  window.addEventListener('appinstalled', () => { prompt = null; set({ installable: false }) })
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return
  void checkUpdate()
}
export async function checkUpdate() {
  set({ version: 'checking', latest: false })
  try {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) throw new Error('Service Worker is unavailable')
    const value = registration ?? await (registering ??= navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then(observeRegistration).finally(() => { registering = null }))
    if (!value.waiting && !value.installing && value.active) await value.update()
    if (value.waiting) set({ version: 'waiting' })
    else if (value.installing) set({ version: 'preparing' })
    else if (state.version === 'checking') {
      const release = state.release
      const latest = value.active && release ? await isPublishedRelease(release) : false
      if (state.version === 'checking' && !value.waiting && !value.installing) {
        set({ version: value.active ? 'current' : 'unconfirmed', latest })
      }
    }
    return state.version
  } catch {
    set({ version: 'failed' })
    return 'failed'
  }
}
export async function installApp() {
  const current = prompt
  if (!current) return
  prompt = null
  set({ installable: false })
  await current.prompt()
  await current.userChoice
}
