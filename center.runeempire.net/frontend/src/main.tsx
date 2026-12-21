import { config } from '@fortawesome/fontawesome-svg-core'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { bootPopupWindow } from '@/features/management/signIn/popupWindow'

// Font Awesome's own CSS comes from index.css, in a cascade layer: injected at
// runtime it is unlayered and beats every Tailwind size-* class on an icon.
config.autoAddCss = false

// The Google sign-in popup (start page and landing) renders no app: it only forwards or reports and closes.
if (!bootPopupWindow()) {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
