import { QueryClient } from '@tanstack/react-query'
import { OFFLINE_MAX_AGE } from './offlineCache'

/**
 * 서버 데이터 캐시 하나. 화면에 들어가기 전에 미리 받을 때(app/prefetch.ts)도 같은 캐시를 씁니다.
 * 오프라인으로 읽을 수 있게 기기에 저장한 데이터(app/offlineCache.ts)가 그 기간 동안 지워지지 않도록 gcTime을 맞춥니다.
 */
export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1, gcTime: OFFLINE_MAX_AGE } },
})
