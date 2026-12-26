import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../../../src/index.css'
import '../../../src/App.css'
import CommonUiPreview from './CommonUiPreview.tsx'

createRoot(document.getElementById('root')!).render(<StrictMode>
  <CommonUiPreview />
</StrictMode>)
