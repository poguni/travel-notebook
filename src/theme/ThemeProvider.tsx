import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { ThemeContext, type ThemeListener } from './ThemeContext'
import { applyTheme } from './applyTheme'
import { THEME_STORAGE_KEY, readStoredTheme, type Theme } from './themes'

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(readStoredTheme)
  const listeners = useRef(new Set<ThemeListener>())

  /** 화면과 이 기기에 테마를 적용합니다 */
  const applyLocal = useCallback((next: Theme) => {
    applyTheme(next)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {
      // 저장소를 못 쓰는 환경(사생활 보호 모드 등)에서는 이번 방문 동안만 적용합니다
    }
    setThemeState(next)
  }, [])

  // 사용자가 고른 테마: 적용하고, 계정에 저장하는 쪽(SettingsSync)에 알립니다
  const setTheme = useCallback(
    (next: Theme) => {
      applyLocal(next)
      listeners.current.forEach((fn) => fn(next))
    },
    [applyLocal],
  )

  const onUserChange = useCallback((fn: ThemeListener) => {
    listeners.current.add(fn)
    return () => {
      listeners.current.delete(fn)
    }
  }, [])

  const value = useMemo(
    () => ({ theme, setTheme, syncTheme: applyLocal, onUserChange }),
    [theme, setTheme, applyLocal, onUserChange],
  )
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}
