import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from './AuthContext'
import styles from './auth.module.css'

function Splash() {
  return (
    <div className={styles.splash} role="status">
      수첩을 펼치는 중…
    </div>
  )
}

/** 로그인한 사용자만 들어갑니다. 아니면 로그인 화면으로 보내고, 로그인 후 원래 주소로 돌아옵니다. */
export function RequireAuth() {
  const { loading, session } = useAuth()
  const location = useLocation()
  if (loading) return <Splash />
  if (!session) {
    const from = location.pathname + location.search
    return <Navigate to="/login" replace state={{ from }} />
  }
  return <Outlet />
}

/**
 * 로그인 전 화면(로그인·가입·재설정 요청).
 * 로그인되는 순간 원래 가려던 주소(없으면 책장)로 보냅니다.
 */
export function GuestOnly() {
  const { loading, session } = useAuth()
  const location = useLocation()
  if (loading) return <Splash />
  if (session) {
    const from = (location.state as { from?: string } | null)?.from
    // 앱 안의 주소만 따릅니다 (다른 사이트로 보내는 주소 차단)
    const safe = from && from.startsWith('/') && !from.startsWith('//') ? from : '/'
    return <Navigate to={safe} replace />
  }
  return <Outlet />
}
