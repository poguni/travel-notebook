import type { Session } from '@supabase/supabase-js'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { supabase } from '../../lib/supabase'
import { AuthContext } from './AuthContext'

/** 로그인 상태를 앱 전체에 알려 줍니다. 다른 기기·탭에서 로그아웃해도 따라 바뀝니다. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // 처음 한 번(INITIAL_SESSION)과 이후 로그인·로그아웃·토큰 갱신마다 불립니다.
    // 이 콜백 안에서 다른 Supabase 호출을 기다리면 잠금이 걸릴 수 있어 상태만 바꿉니다.
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next)
      setLoading(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  const value = useMemo(
    () => ({ loading, session, user: session?.user ?? null }),
    [loading, session],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
