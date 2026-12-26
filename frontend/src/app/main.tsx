import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import '@fontsource-variable/manrope'
import '../styles/index.css'
import { applyTheme } from '../features/settings/theme'
import { createRouter } from './router'

applyTheme()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={createRouter()} />
  </StrictMode>,
)
