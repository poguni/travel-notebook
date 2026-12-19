import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { TextField } from '../../components/TextField'
import ui from '../../components/ui.module.css'
import { redirectUrl, supabase } from '../../lib/supabase'
import { AuthCard } from './AuthCard'
import { authErrorMessage } from './authErrors'
import styles from './auth.module.css'

/** 비밀번호 재설정 메일 받기 (/reset-password) */
export function ResetPasswordPage() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: redirectUrl('/update-password'),
    })
    setBusy(false)
    if (error) setError(authErrorMessage(error))
    else setSent(true)
  }

  return (
    <AuthCard title="비밀번호 재설정">
      {sent ? (
        <p className={ui.notice} role="status">
          {email.trim()} 주소로 재설정 메일을 보냈어요. 메일의 링크는{' '}
          <strong>지금 이 브라우저</strong>
          에서 열어 주세요. 메일이 보이지 않으면 스팸함도 확인해 주세요.
        </p>
      ) : (
        <form className={styles.form} onSubmit={onSubmit}>
          <p className={ui.hint}>가입한 이메일을 적으면 새 비밀번호를 정하는 링크를 보내 드려요.</p>
          <TextField
            label="이메일"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {error && (
            <p className={ui.alert} role="alert">
              {error}
            </p>
          )}
          <button className={ui.btnPrimary} type="submit" disabled={busy}>
            {busy ? '보내는 중…' : '재설정 메일 받기'}
          </button>
        </form>
      )}
      <nav className={styles.links} aria-label="계정 도움">
        <Link to="/login">로그인으로 돌아가기</Link>
      </nav>
    </AuthCard>
  )
}
