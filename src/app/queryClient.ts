import { QueryClient } from '@tanstack/react-query'

/** 서버 데이터 캐시 하나. 화면에 들어가기 전에 미리 받을 때(app/prefetch.ts)도 같은 캐시를 씁니다. */
export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
})
