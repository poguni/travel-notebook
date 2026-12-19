import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister'
import type { Query } from '@tanstack/react-query'
import { removeOldestQuery } from '@tanstack/react-query-persist-client'

// PWA (F-17): 최근 연 여행을 인터넷 없이도 읽을 수 있게 서버 데이터 캐시 일부를 이 기기에 저장합니다.
// 사진 파일은 서비스 워커(src/pwa/sw.js)가 따로 저장합니다.

const RECENT_KEY = 'tn-recent-trips'
const OWNER_KEY = 'tn-offline-owner'
/** 오프라인으로 읽을 수 있게 남겨 둘 최근 여행 수 */
export const RECENT_LIMIT = 5
/** 저장해 둔 데이터를 버리기 전까지의 기간 (queryClient의 gcTime과 같게) */
export const OFFLINE_MAX_AGE = 7 * 24 * 60 * 60_000

export function readRecentTrips(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** 연 여행을 맨 앞에 두고 최근 RECENT_LIMIT개만 남깁니다 */
export function rememberRecentTrip(tripId: string): void {
  const next = [tripId, ...readRecentTrips().filter((id) => id !== tripId)].slice(0, RECENT_LIMIT)
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // 저장소를 쓸 수 없으면 오프라인 읽기만 안 됩니다
  }
}

/** 저장할 데이터: 책장(여행 목록), 최근 여행의 화면 데이터, 사진 주소, 설정 */
export function shouldPersist(query: Pick<Query, 'queryKey' | 'state'>, recent: string[]): boolean {
  if (query.state.status !== 'success') return false
  const [head, id] = query.queryKey
  if (head === 'signed' || head === 'settings') return true
  if (head !== 'trips') return false
  return query.queryKey.length === 1 || (typeof id === 'string' && recent.includes(id))
}

/** 저장한 데이터의 주인. 다른 계정으로 바뀌면 앞 계정의 데이터를 보이지 않게 지웁니다. */
export function offlineOwnerChanged(userId: string | null): boolean {
  try {
    const before = localStorage.getItem(OWNER_KEY)
    if (userId) localStorage.setItem(OWNER_KEY, userId)
    else localStorage.removeItem(OWNER_KEY)
    return before !== null && before !== userId
  } catch {
    return false
  }
}

export const offlinePersister = createAsyncStoragePersister({
  storage: typeof window === 'undefined' ? undefined : window.localStorage,
  key: 'tn-offline-cache',
  // 저장소가 가득 차면 오래된 것부터 빼고 다시 저장합니다
  retry: removeOldestQuery,
})
