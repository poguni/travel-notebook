import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '../features/auth/AuthContext'

/**
 * 서버 데이터 캐시. 로그인한 계정이 바뀌면(로그아웃 포함) 앞 계정의 데이터가 보이지 않도록 비웁니다.
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
      }),
  )
  const userId = useAuth().user?.id
  useEffect(() => {
    return () => client.clear()
  }, [client, userId])
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
