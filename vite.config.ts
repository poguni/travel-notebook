/// <reference types="vitest/config" />
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * PWA (F-17): 빌드 결과 파일 목록을 src/pwa/sw.js에 채워 dist/sw.js로 내보냅니다.
 * 파일 목록이 바뀌면 버전도 바뀌어, 다시 배포했을 때 브라우저가 새 서비스 워커를 설치합니다.
 */
function pwaServiceWorker(): Plugin {
  return {
    name: 'tn-pwa-service-worker',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((f) => !f.endsWith('.map'))
      // public 폴더 중 오프라인에 필요한 것: 지도 경계 파일, 아이콘, 앱 정보
      const atlas = readdirSync('public/atlas').map((f) => `atlas/${f}`)
      const icons = readdirSync('public/icons').map((f) => `icons/${f}`)
      const files = [...built, ...atlas, ...icons, 'favicon.svg', 'manifest.webmanifest']
      const hash = createHash('sha256').update(files.join('\n'))
      for (const f of atlas) hash.update(readFileSync(`public/${f}`))
      const source = readFileSync('src/pwa/sw.js', 'utf8')
        .replace('__TN_VERSION__', hash.digest('hex').slice(0, 12))
        .replace('__TN_PRECACHE__', JSON.stringify(files.map((f) => `/${f}`)))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), pwaServiceWorker()],
  build: {
    rolldownOptions: {
      output: {
        // 처음부터 쓰는 라이브러리만 따로 묶어 앱 코드가 바뀌어도 브라우저에 남은 것을 다시 씁니다 (구현 계획 7-3)
        // 지도·끌어 옮기기·EXIF처럼 특정 화면에서만 쓰는 라이브러리는 그 화면 파일에 남깁니다
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'router', test: /node_modules[\\/]react-router[\\/]/ },
            { name: 'supabase', test: /node_modules[\\/]@supabase[\\/]/ },
            { name: 'query', test: /node_modules[\\/]@tanstack[\\/]/ },
          ],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
  },
})
