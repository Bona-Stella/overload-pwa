import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { AuthProvider } from './features/auth/AuthProvider'
import { AuthApp } from './features/auth/AuthApp'
import { returnFlow } from './features/auth/controller'
import { registerPwa } from './pwa/registration.ts'
import { recordDiagnostic, reportStartupFailure, startDiagnostics } from './diagnostics/client.ts'
import { RenderBoundary } from './diagnostics/RenderBoundary.tsx'

startDiagnostics()
// The first confirmed account clears earlier diagnostics, so report once the start has finished.
document.getElementById('startup-splash')?.addEventListener('startup-finished', () => reportStartupFailure(), { once: true })
if (import.meta.env.PROD) registerPwa()

try {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RenderBoundary><AuthProvider flow={returnFlow(window.location.pathname, window.location.search)}><AuthApp /></AuthProvider></RenderBoundary>
    </StrictMode>,
  )
} catch (error) {
  recordDiagnostic('client.boot.failed', 'app', 'STARTUP', undefined, error)
  window.dispatchEvent(new CustomEvent('overload-startup-failed', { detail: error instanceof Error ? error.name : undefined }))
  throw error
}
