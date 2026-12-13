import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../../src/index.css'
import { registerPwa } from '../../src/pwa/registration.ts'
import { recordDiagnostic, startDiagnostics } from '../../src/diagnostics/client.ts'
import { RenderBoundary } from '../../src/diagnostics/RenderBoundary.tsx'
import ReviewApp from './ReviewApp.tsx'

startDiagnostics()
if (import.meta.env.PROD) registerPwa()

try {
  createRoot(document.getElementById('root')!).render(
    <StrictMode><RenderBoundary><ReviewApp /></RenderBoundary></StrictMode>,
  )
} catch (error) {
  recordDiagnostic('client.boot.failed', 'app', 'STARTUP', undefined, error)
  window.dispatchEvent(new Event('overload-startup-failed'))
  throw error
}
