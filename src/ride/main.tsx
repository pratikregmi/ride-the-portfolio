import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/unbounded'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '../styles/global.css'
import './ride.css'
import { RidePage } from './RidePage'
import { markRideReady } from './ready'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RidePage />
  </StrictMode>,
)

// Never leave visitors on the loader, even on a slow device.
window.setTimeout(markRideReady, 9000)
