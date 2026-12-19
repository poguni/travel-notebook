import type { Session } from '@supabase/supabase-js'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import { AuthContext } from './AuthContext'
import { readStoredSession } from './offlineSession'

/** 로그인 상태를 앱 전체에 알려 줍니다. 다른 기기·탭에서 로그아웃해도 따라 바뀝니다. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // 처음 한 번(INITIAL_SESSION)과 이후 로그인·로그아웃·토큰 갱신마다 불립니다.
    // 이 콜백 안에서 다른 Supabase 호출을 기다리면 잠금이 걸릴 수 있어 상태만 바꿉니다.
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      // 인터넷 없이 열어 로그인 정보를 새로 받지 못했으면 기기에 남은 것으로 저장해 둔 기록을 보여 줍니다
      const offline = event === 'INITIAL_SESSION' && !next && !navigator.onLine
      setSession(offline ? readStoredSession() : next)
      setLoading(false)
    })
    // 다시 연결되면 로그인 정보를 확인합니다 (새로 받으면 TOKEN_REFRESHED, 만료됐으면 SIGNED_OUT)
    const recheck = () => void supabase.auth.getSession()
    window.addEventListener('online', recheck)
    return () => {
      data.subscription.unsubscribe()
      window.removeEventListener('online', recheck)
    }
  }, [])

  const value = useMemo(
    () => ({ loading, session, user: session?.user ?? null }),
    [loading, session],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
