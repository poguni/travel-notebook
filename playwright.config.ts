import { defineConfig, devices } from '@playwright/test'

// 화면 확인 기준 너비: 스마트폰 390px, 태블릿 768px, 데스크탑 1440px (DESIGN.md 9.4)
export default defineConfig({
  testDir: './tests/e2e',
  use: { baseURL: 'http://localhost:5173', locale: 'ko-KR' },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
  projects: [
    {
      name: 'mobile',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } },
    },
    {
      name: 'tablet',
      use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
  ],
})
