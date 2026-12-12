import { defineConfig } from '@playwright/test'

// 7-3 성능 측정: 배포와 같은 빌드 결과(vite preview)에서 Lighthouse 모바일 점수를 잽니다.
// 실행: npm run perf (화면 테스트와 따로 돌립니다)
// 배포 주소를 잴 때: PERF_URL=https://<배포 주소> npm run perf (로그인한 화면은 똑같이 가짜 데이터로 그립니다)
const target = process.env.PERF_URL?.replace(/\/$/, '')

export default defineConfig({
  testDir: './tests/perf',
  timeout: 15 * 60_000,
  use: { baseURL: target ?? 'http://localhost:4173' },
  webServer: target
    ? undefined
    : {
        command: 'npm run build && npx vite preview --port 4173 --strictPort',
        url: 'http://localhost:4173',
        reuseExistingServer: false,
        timeout: 180_000,
      },
})
