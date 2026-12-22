type StorageAccess = () => Pick<Storage, 'getItem' | 'setItem'>
export type AnonymousScreen = 'welcome' | 'login'
export type EntryReason = 'launch' | 'start' | 'backToWelcome' | 'signedOut' | 'demoEnded'

const key = 'overload.hasSignedIn'

/** Presentation preference only; the server session still determines access. */
export function createWelcomeEntry(storage: StorageAccess = () => window.localStorage) {
  let remembered = false
  let memoryOnly = false

  function hasSignedIn() {
    if (!memoryOnly) {
      try { remembered = storage().getItem(key) === '1' }
      catch { /* Preserve the last known value when storage is unavailable. */ }
    }
    return remembered
  }

  function onConfirmedSession(kind: 'regular' | 'publicDemo') {
    if (kind !== 'regular' || hasSignedIn()) return
    remembered = true
    try { storage().setItem(key, '1') }
    catch { memoryOnly = true }
  }

  function anonymousScreen(reason: EntryReason): AnonymousScreen {
    if (reason === 'launch') return hasSignedIn() ? 'login' : 'welcome'
    return reason === 'start' || reason === 'signedOut' ? 'login' : 'welcome'
  }

  return { onConfirmedSession, anonymousScreen }
}
