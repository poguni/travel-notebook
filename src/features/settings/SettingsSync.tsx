import { useEffect } from 'react'
import { useTheme } from '../../theme/ThemeContext'
import { readStoredTheme } from '../../theme/themes'
import { useAuth } from '../auth/AuthContext'
import { ensureSettings, saveTheme } from './api'

/**
 * 로그인한 동안 테마를 계정(tn_settings)과 맞춥니다. 화면에는 아무것도 그리지 않습니다.
 * - 로그인하면 계정의 테마를 불러와 적용 (다른 기기에서 고른 테마가 따라옴)
 * - 처음 로그인한 계정이면 이 기기에서 쓰던 테마로 설정 행을 만듦
 * - 사용자가 테마를 바꾸면 계정에 저장
 * 저장에 실패해도 이 기기에는 적용된 채로 두고, 다음 변경 때 다시 저장합니다.
 */
export function SettingsSync() {
  const { user } = useAuth()
  const { syncTheme, onUserChange } = useTheme()
  const userId = user?.id

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    const local = readStoredTheme()
    ensureSettings(local)
      .then((saved) => {
        if (!cancelled && saved !== local) syncTheme(saved)
      })
      .catch((e) => console.warn('설정을 불러오지 못했어요', e))
    const off = onUserChange((next) => {
      saveTheme(userId, next).catch((e) => console.warn('테마를 계정에 저장하지 못했어요', e))
    })
    return () => {
      cancelled = true
      off()
    }
  }, [userId, syncTheme, onUserChange])

  return null
}
