import { readFileSync } from 'node:fs'
import type { Page, Request } from '@playwright/test'
import { installFakeDb, type FakeDb } from './fakeDb'

// 화면 테스트용 가짜 로그인: 실제 계정 없이 "로그인한 상태"의 화면을 확인합니다.
// 브라우저 저장소에 가짜 로그인 정보를 넣고, Supabase 데이터 요청은 가짜 응답으로 돌려줍니다.
// 실제 서버의 보안 규칙은 0-6에서 SQL로 따로 확인했습니다.

function supabaseRef(): string {
  const env = readFileSync(new URL('../../.env.local', import.meta.url), 'utf8')
  const url = env.match(/^VITE_SUPABASE_URL=(.+)$/m)?.[1].trim()
  if (!url) throw new Error('.env.local에 VITE_SUPABASE_URL이 없습니다')
  return new URL(url).hostname.split('.')[0]
}

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')

export const FAKE_USER = {
  id: '00000000-0000-4000-8000-0000000000e2',
  email: 'e2e@example.invalid',
}

export interface FakeServer {
  /** 앱이 tn_settings에 보낸 저장 요청 (테마 저장 확인용) */
  settingsWrites: { method: string; body: unknown }[]
  /** 계정의 설정 행 (없으면 null). 저장 요청이 오면 고쳐집니다. */
  settings: Record<string, unknown> | null
  /** 여행·쪽 등 tn_ 테이블의 가짜 데이터 */
  db: FakeDb
}

export async function loginAsFakeUser(page: Page, savedTheme?: string): Promise<FakeServer> {
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: FAKE_USER.id, role: 'authenticated', exp })}.sig`
  const session = {
    access_token: token,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: exp,
    refresh_token: 'fake-refresh',
    user: {
      id: FAKE_USER.id,
      aud: 'authenticated',
      role: 'authenticated',
      email: FAKE_USER.email,
      app_metadata: {},
      user_metadata: {},
      created_at: new Date().toISOString(),
    },
  }
  const key = `sb-${supabaseRef()}-auth-token`
  await page.addInitScript(
    ([k, v]) => {
      if (!sessionStorage.getItem('e2e-logged-out')) localStorage.setItem(k, v)
    },
    [key, JSON.stringify(session)],
  )

  const server: FakeServer = {
    settingsWrites: [],
    settings: savedTheme ? { theme: savedTheme } : null,
    db: await installFakeDb(page, FAKE_USER.id),
  }
  await page.route('**/rest/v1/tn_settings**', async (route, req: Request) => {
    if (req.method() === 'GET') {
      const rows = server.settings ? [server.settings] : []
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(rows),
      })
      return
    }
    const body = req.postDataJSON()
    server.settingsWrites.push({ method: req.method(), body })
    // 첫 로그인의 행 만들기(겹치면 무시)와 고치기(행이 있을 때만)
    if (req.method() === 'POST') server.settings ??= { ...body }
    else if (server.settings) Object.assign(server.settings, body)
    await route.fulfill({ status: req.method() === 'POST' ? 201 : 204, body: '' })
  })
  await page.route('**/auth/v1/logout**', async (route) => {
    await page.evaluate(() => sessionStorage.setItem('e2e-logged-out', '1')).catch(() => {})
    await route.fulfill({ status: 204, body: '' })
  })
  return server
}
