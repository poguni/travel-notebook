import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { ThemePicker } from '../../components/ThemePicker'
import ui from '../../components/ui.module.css'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../auth/AuthContext'
import { authErrorMessage } from '../auth/authErrors'
import styles from './SettingsPage.module.css'

/** 설정 (/settings). 표시 이름·내보내기·데이터 삭제는 M6에서 더합니다. */
export function SettingsPage() {
  const { user } = useAuth()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function logout() {
    setBusy(true)
    setError(null)
    // 로그아웃되면 RequireAuth가 로그인 화면으로 보냅니다
    const { error } = await supabase.auth.signOut()
    if (error) {
      setError(authErrorMessage(error))
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader crumb="여행 수첩" title="설정" themePicker={false} />
      <section className={styles.card} aria-labelledby="theme-heading">
        <h2 id="theme-heading" className={styles.sec}>
          테마
        </h2>
        <p className={styles.help}>
          테마를 바꿔도 기록과 버튼 위치는 그대로입니다. 고른 테마는 계정에 저장되어 다른 기기에서도
          같게 보입니다.
        </p>
        <ThemePicker variant="inline" />
      </section>
      <section className={styles.card} aria-labelledby="account-heading">
        <h2 id="account-heading" className={styles.sec}>
          계정
        </h2>
        <p className={styles.help}>
          로그인한 이메일: <strong>{user?.email}</strong>
        </p>
        {error && (
          <p className={ui.alert} role="alert">
            {error}
          </p>
        )}
        <div>
          <button className={ui.btnGhost} type="button" onClick={logout} disabled={busy}>
            {busy ? '로그아웃하는 중…' : '로그아웃'}
          </button>
        </div>
      </section>
    </>
  )
}
