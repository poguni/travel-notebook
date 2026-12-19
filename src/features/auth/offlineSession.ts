import type { Session } from '@supabase/supabase-js'

/**
 * 인터넷이 끊긴 채 앱을 열면, 로그인 정보가 만료됐을 때 Supabase가 새로 받지 못해 로그아웃처럼 보입니다.
 * 그때만 이 기기에 남은 로그인 정보를 읽어 저장해 둔 기록을 볼 수 있게 합니다 (PWA, F-17).
 * 서버 요청은 어차피 보낼 수 없고, 다시 연결되면 Supabase가 새 로그인 정보로 바꾸거나 로그아웃합니다.
 */
export function readStoredSession(storage: Storage = localStorage): Session | null {
  try {
    const key = Object.keys(storage).find((k) => /^sb-.+-auth-token$/.test(k))
    if (!key) return null
    const session = JSON.parse(storage.getItem(key) ?? 'null') as Session | null
    return session?.user?.id && session.access_token ? session : null
  } catch {
    return null
  }
}
