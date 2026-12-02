const reloadMarker = 'overload:settings-reload'

export function waitForReloadPaint() {
  return new Promise<boolean>(resolve => {
    if (document.visibilityState !== 'visible') {
      resolve(false)
      return
    }
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => finish(true))
    })
    const finish = (painted: boolean) => {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', onVisibility)
      resolve(painted)
    }
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') finish(false)
    }
    document.addEventListener('visibilitychange', onVisibility)
  })
}

export function reloadSettingsDocument() {
  return new Promise<boolean>(resolve => {
    let unloading = false
    const watchdog = window.setTimeout(() => finish(false), 10000)
    function finish(leaving: boolean) {
      window.clearTimeout(watchdog)
      window.removeEventListener('beforeunload', beforeUnload)
      window.removeEventListener('pagehide', pageHide)
      resolve(leaving)
    }
    function beforeUnload(event: BeforeUnloadEvent) {
      if (!event.isTrusted) return
      // A later navigation after a canceled reload must not inherit its marker.
      if (unloading) finish(false)
      else {
        unloading = true
        window.setTimeout(() => { if (event.defaultPrevented) finish(false) }, 0)
      }
    }
    function pageHide(event: PageTransitionEvent) {
      const leaving = unloading && !event.persisted
      // Persist only as the document actually leaves, after the browser's unload checks.
      if (leaving) {
        try { sessionStorage.setItem(reloadMarker, String(Date.now())) }
        catch { /* Storage is optional for the transition. */ }
      }
      finish(leaving)
    }
    window.addEventListener('beforeunload', beforeUnload)
    window.addEventListener('pagehide', pageHide)
    try { window.location.reload() }
    catch { finish(false) }
  })
}
