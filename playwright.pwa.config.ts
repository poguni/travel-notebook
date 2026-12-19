import { defineConfig, devices } from '@playwright/test'

// PWA (F-17): 서비스 워커는 빌드 결과에만 있으므로 배포와 같은 빌드(vite preview)에서 확인합니다.
// 실행: npm run e2e:pwa (화면 테스트와 따로 돌립니다)
export default defineConfig({
  testDir: './tests/pwa',
  timeout: 60_000,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://localhost:4174',
    locale: 'ko-KR',
    viewport: { width: 390, height: 844 },
  },
  webServer: {
    command: 'npm run build && npx vite preview --port 4174 --strictPort',
    url: 'http://localhost:4174',
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
