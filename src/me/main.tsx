import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/unbounded'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import '../styles/global.css'
import './me.css'
import { MePage } from './MePage'
import { markPortraitReady } from './ready'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MePage />
  </StrictMode>,
)

// Never leave visitors on the loader, even if the textures are slow.
window.setTimeout(markPortraitReady, 7000)
