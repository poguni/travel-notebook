import { beforeEach, describe, expect, it } from 'vitest'
import { readStoredSession } from './offlineSession'

describe('readStoredSession', () => {
  beforeEach(() => localStorage.clear())

  it('기기에 남은 Supabase 로그인 정보를 읽어요', () => {
    localStorage.setItem('tn-theme', 'paper')
    localStorage.setItem(
      'sb-abc-auth-token',
      JSON.stringify({ access_token: 't', user: { id: 'u1' } }),
    )
    expect(readStoredSession()?.user.id).toBe('u1')
  })

  it('없거나 깨졌으면 null', () => {
    expect(readStoredSession()).toBeNull()
    localStorage.setItem('sb-abc-auth-token', '{깨짐')
    expect(readStoredSession()).toBeNull()
    localStorage.setItem('sb-abc-auth-token', JSON.stringify({ access_token: 't' }))
    expect(readStoredSession()).toBeNull()
  })
})
