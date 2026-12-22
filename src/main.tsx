import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { AuthProvider } from './features/auth/AuthProvider'
import { AuthApp } from './features/auth/AuthApp'
import { returnFlow } from './features/auth/controller'
import { registerPwa } from './pwa/registration.ts'
import { recordDiagnostic, startDiagnostics } from './diagnostics/client.ts'
import { RenderBoundary } from './diagnostics/RenderBoundary.tsx'

startDiagnostics()
if (import.meta.env.PROD) registerPwa()

try {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RenderBoundary><AuthProvider flow={window.location.pathname === '/auth/complete' && window.location.search === '?google=signup' ? 'signup' : returnFlow(window.location.pathname)}><AuthApp /></AuthProvider></RenderBoundary>
    </StrictMode>,
  )
} catch (error) {
  recordDiagnostic('client.boot.failed', 'app', 'STARTUP', undefined, error)
  window.dispatchEvent(new Event('overload-startup-failed'))
  throw error
}
