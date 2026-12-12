import { defineConfig } from '@playwright/test'

// 7-3 성능 측정: 배포와 같은 빌드 결과(vite preview)에서 Lighthouse 모바일 점수를 잽니다.
// 실행: npm run perf (화면 테스트와 따로 돌립니다)
export default defineConfig({
  testDir: './tests/perf',
  timeout: 15 * 60_000,
  use: { baseURL: 'http://localhost:4173' },
  webServer: {
    command: 'npm run build && npx vite preview --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
