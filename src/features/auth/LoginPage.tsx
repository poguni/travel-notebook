import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { TextField } from '../../components/TextField'
import ui from '../../components/ui.module.css'
import { supabase } from '../../lib/supabase'
import { AuthCard } from './AuthCard'
import { authErrorMessage } from './authErrors'
import styles from './auth.module.css'

/** 로그인 (/login). 성공하면 GuestOnly가 원래 가려던 화면으로 보냅니다. */
export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setError(authErrorMessage(error))
    setBusy(false)
  }

  return (
    <AuthCard title="로그인">
      <form className={styles.form} onSubmit={onSubmit}>
        <TextField
          label="이메일"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="비밀번호"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && (
          <p className={ui.alert} role="alert">
            {error}
          </p>
        )}
        <button className={ui.btnPrimary} type="submit" disabled={busy}>
          {busy ? '로그인하는 중…' : '로그인'}
        </button>
      </form>
      <nav className={styles.links} aria-label="계정 도움">
        <Link to="/signup">처음이에요 · 가입하기</Link>
        <Link to="/reset-password">비밀번호를 잊었어요</Link>
      </nav>
    </AuthCard>
  )
}
