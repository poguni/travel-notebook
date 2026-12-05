import { createContext, useContext } from 'react'
import type { Theme } from './themes'

export type ThemeListener = (theme: Theme) => void

export interface ThemeContextValue {
  theme: Theme
  /** 사용자가 고른 테마 (계정에도 저장됨) */
  setTheme: (theme: Theme) => void
  /** 계정에 저장된 테마를 불러와 적용 (다시 저장하지 않음) */
  syncTheme: (theme: Theme) => void
  /** 사용자가 테마를 고를 때마다 불릴 함수를 등록합니다. 해제 함수를 돌려줍니다. */
  onUserChange: (fn: ThemeListener) => () => void
}

export const ThemeContext = createContext<ThemeContextValue | null>(null)

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme은 ThemeProvider 안에서만 쓸 수 있습니다')
  return ctx
}
