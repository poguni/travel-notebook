import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { router } from './app/router'
import { applyTheme } from './theme/applyTheme'
import { ThemeProvider } from './theme/ThemeProvider'
import { readStoredTheme } from './theme/themes'
import './styles/tokens.css'

// 첫 렌더링 전에 테마와 그 글꼴을 적용합니다
applyTheme(readStoredTheme())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>
  </StrictMode>,
)
