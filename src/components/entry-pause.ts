import { createContext, useContext, useLayoutEffect } from 'react'

/**
 * Says why entries wait at the moment, so an open dialog can explain its locked buttons and still be closed.
 * `hold` reports an open picker: a disabled fieldset around it would lock its close button too.
 */
export const EntryPause = createContext<{ reason: string | null; hold: () => () => void } | null>(null)

export const useEntryPause = () => useContext(EntryPause)?.reason ?? null

export function useHeldEntryDialog() {
  const pause = useContext(EntryPause), hold = pause?.hold
  useLayoutEffect(() => hold?.(), [hold])
  return pause?.reason ?? null
}
