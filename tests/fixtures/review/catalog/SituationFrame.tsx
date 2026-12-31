import { useEffect, useLayoutEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { framed } from '../preview-mode.ts'
import { prepare } from './steps.ts'
import type { Situation } from './situations.ts'
import './frame.css'

// A reload keeps the history entry, and the screen saved there would skip the steps below.
if (framed) window.history.replaceState(null, '')

/** Shows one product screen after the catalog has brought it to the requested situation. */
export function SituationFrame({ situation, children }: { situation: Situation; children: ReactNode }) {
  const [failure, setFailure] = useState<string>()
  useLayoutEffect(() => { document.documentElement.dataset.situation = 'preparing' }, [])
  useEffect(() => {
    const abort = new AbortController()
    void (async () => {
      // Development runs effects twice; only the lasting one may press controls.
      await Promise.resolve()
      await prepare(situation, abort.signal)
      document.documentElement.dataset.situation = 'ready'
    })().catch((error: unknown) => {
      if (abort.signal.aborted) return
      document.documentElement.dataset.situation = 'failed'
      setFailure(error instanceof Error ? error.message : String(error))
    })
    return () => abort.abort()
  }, [situation])
  return <>
    {failure && <p role="alert" data-situation-failure>상황을 준비하지 못했어요. {failure}</p>}
    {children}
  </>
}
