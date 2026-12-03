import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../../src/index.css'
import { registerPwa } from '../../src/pwa/registration.ts'
import ReviewApp from './ReviewApp.tsx'

if (import.meta.env.PROD) registerPwa()

createRoot(document.getElementById('root')!).render(<StrictMode><ReviewApp /></StrictMode>)
