import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { useEffect, useRef, type ReactNode } from 'react'
import { useAuth } from '../features/auth/AuthContext'
import {
  OFFLINE_MAX_AGE,
  offlineOwnerChanged,
  offlinePersister,
  readRecentTrips,
  shouldPersist,
} from './offlineCache'
import { queryClient } from './queryClient'

/**
 * 서버 데이터 캐시. 로그인한 계정이 바뀌면(로그아웃 포함) 앞 계정의 데이터가 보이지 않도록 비웁니다.
 * 앱을 켤 때 로그인 상태를 확인하는 동안(loading)은 비우지 않습니다. 그동안 미리 받은 데이터를 지키기 위해서입니다.
 * 최근 연 여행은 이 기기에 저장해 인터넷 없이도 읽을 수 있게 합니다 (PWA, F-17).
 */
export function QueryProvider({ children }: { children: ReactNode }) {
  const { loading, user } = useAuth()
  const userId = user?.id ?? null
  /** 마지막으로 확인한 계정 (undefined: 아직 확인 전) */
  const shown = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    if (loading) return
    const ownerChanged = offlineOwnerChanged(userId)
    if ((shown.current !== undefined && shown.current !== userId) || ownerChanged)
      queryClient.clear()
    shown.current = userId
  }, [loading, userId])
  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister: offlinePersister,
        maxAge: OFFLINE_MAX_AGE,
        dehydrateOptions: {
          shouldDehydrateQuery: (query) => shouldPersist(query, readRecentTrips()),
        },
      }}
      // 기기에 저장해 둔 것은 지난번 데이터이므로, 연결되어 있으면 화면의 데이터를 곧바로 새로 받습니다
      onSuccess={() => void queryClient.invalidateQueries()}
    >
      {children}
    </PersistQueryClientProvider>
  )
}
