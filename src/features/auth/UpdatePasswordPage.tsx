import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { TextField } from '../../components/TextField'
import ui from '../../components/ui.module.css'
import { supabase } from '../../lib/supabase'
import { AuthCard } from './AuthCard'
import { useAuth } from './AuthContext'
import { PASSWORD_MIN, authErrorMessage, passwordProblem } from './authErrors'
import styles from './auth.module.css'

/**
 * 새 비밀번호 정하기 (/update-password).
 * 재설정 메일의 링크로 들어오면 Supabase가 주소의 코드를 로그인 정보로 바꿔 줍니다.
 * 로그인 정보가 없으면 링크가 만료되었거나 다른 브라우저에서 연 경우입니다.
 */
export function UpdatePasswordPage() {
  const { loading, session } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const problem = passwordProblem(password, confirm)
    if (problem) {
      setError(problem)
      return
    }
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (error) setError(authErrorMessage(error))
    else navigate('/', { replace: true })
  }

  if (loading) {
    return (
      <AuthCard title="새 비밀번호">
        <p role="status">링크를 확인하는 중…</p>
      </AuthCard>
    )
  }

  if (!session) {
    return (
      <AuthCard title="새 비밀번호">
        <p className={ui.alert} role="alert">
          링크가 만료되었거나 다른 브라우저에서 열었어요. 재설정 메일을 다시 받아, 요청한
          브라우저에서 열어 주세요.
        </p>
        <nav className={styles.links} aria-label="계정 도움">
          <Link to="/reset-password">재설정 메일 다시 받기</Link>
        </nav>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="새 비밀번호">
      <form className={styles.form} onSubmit={onSubmit}>
        <TextField
          label="새 비밀번호"
          hint={`${PASSWORD_MIN}자 이상`}
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <TextField
          label="새 비밀번호 확인"
          type="password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {error && (
          <p className={ui.alert} role="alert">
            {error}
          </p>
        )}
        <button className={ui.btnPrimary} type="submit" disabled={busy}>
          {busy ? '바꾸는 중…' : '비밀번호 바꾸기'}
        </button>
      </form>
    </AuthCard>
  )
}
