import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router/dom'
import { QueryProvider } from './app/QueryProvider'
import { router } from './app/router'
import { AuthProvider } from './features/auth/AuthProvider'
import { SettingsSync } from './features/settings/SettingsSync'
import { applyTheme } from './theme/applyTheme'
import { ThemeProvider } from './theme/ThemeProvider'
import { readStoredTheme } from './theme/themes'
import './styles/tokens.css'

// 첫 렌더링 전에 테마와 그 글꼴을 적용합니다
applyTheme(readStoredTheme())

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <ThemeProvider>
        <QueryProvider>
          <SettingsSync />
          <RouterProvider router={router} />
        </QueryProvider>
      </ThemeProvider>
    </AuthProvider>
  </StrictMode>,
)
