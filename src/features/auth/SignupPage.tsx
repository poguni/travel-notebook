import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { TextField } from '../../components/TextField'
import ui from '../../components/ui.module.css'
import { redirectUrl, supabase } from '../../lib/supabase'
import { AuthCard } from './AuthCard'
import { PASSWORD_MIN, authErrorMessage, passwordProblem } from './authErrors'
import styles from './auth.module.css'

type Result = { kind: 'error' | 'notice'; text: string }

/**
 * 회원가입 (/signup).
 * 로그인 계정은 같은 Supabase 프로젝트를 쓰는 여행 앱들이 함께 씁니다.
 * 다른 여행 앱에서 이미 가입했다면 같은 이메일·비밀번호로 바로 로그인하면 됩니다.
 */
export function SignupPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [busy, setBusy] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const problem = passwordProblem(password, confirm)
    if (problem) {
      setResult({ kind: 'error', text: problem })
      return
    }
    setBusy(true)
    setResult(null)
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { emailRedirectTo: redirectUrl('/') },
    })
    setBusy(false)
    if (error) {
      setResult({ kind: 'error', text: authErrorMessage(error) })
    } else if (data.session) {
      // 메일 확인을 쓰지 않는 설정이면 바로 로그인됩니다 (GuestOnly가 책장으로 보냄)
    } else if (data.user && data.user.identities?.length === 0) {
      // 이미 가입된 이메일이면 Supabase는 오류 대신 빈 사용자 정보를 돌려줍니다
      setResult({ kind: 'error', text: '이미 가입된 이메일이에요. 로그인해 주세요.' })
    } else {
      setResult({
        kind: 'notice',
        text: `${email.trim()} 주소로 가입 확인 메일을 보냈어요. 메일의 링크를 누르면 수첩이 열려요.`,
      })
    }
  }

  return (
    <AuthCard title="가입하기">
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
          hint={`${PASSWORD_MIN}자 이상`}
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <TextField
          label="비밀번호 확인"
          type="password"
          autoComplete="new-password"
          required
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
        />
        {result && (
          <p
            className={result.kind === 'error' ? ui.alert : ui.notice}
            role={result.kind === 'error' ? 'alert' : 'status'}
          >
            {result.text}
          </p>
        )}
        <button className={ui.btnPrimary} type="submit" disabled={busy}>
          {busy ? '가입하는 중…' : '가입하기'}
        </button>
      </form>
      <nav className={styles.links} aria-label="계정 도움">
        <Link to="/login">이미 계정이 있어요 · 로그인</Link>
      </nav>
    </AuthCard>
  )
}
