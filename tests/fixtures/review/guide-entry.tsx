import { createRoot } from 'react-dom/client'
import { StrictMode } from 'react'
import '../../../src/index.css'
import '../../../src/App.css'
import GuideLab from './GuideLab.tsx'

createRoot(document.getElementById('root')!).render(<StrictMode><GuideLab /></StrictMode>)
