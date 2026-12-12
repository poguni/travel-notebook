import type { LoaderFunctionArgs } from 'react-router'
import { supabase } from '../lib/supabase'
import { dayQuery } from '../features/days/api'
import { tripQuery } from '../features/trips/api'
import { queryClient } from './queryClient'

// 화면 파일을 받는 동안 그 화면의 첫 데이터도 함께 받기 시작합니다 (구현 계획 7-3, 배포 주소 Lighthouse 측정 반영).
// 기다리지 않고 요청만 보내므로 화면 이동이 늦어지지 않습니다. 화면은 같은 키의 useQuery로 그 결과를 이어받습니다.
// 로그인하지 않았으면 보내지 않습니다 (빈 결과가 캐시에 남아 로그인 뒤 "없는 여행"으로 보이지 않게).

async function loggedIn(): Promise<boolean> {
  const { data } = await supabase.auth.getSession()
  return !!data.session
}

/** 여행 화면들: 여행 한 권 */
export async function prefetchTrip({ params }: LoaderFunctionArgs) {
  if (params.id && (await loggedIn())) void queryClient.prefetchQuery(tripQuery(params.id))
  return null
}

/** 하루 쪽: 여행 한 권과 그날 쪽 */
export async function prefetchDay({ params }: LoaderFunctionArgs) {
  if (!params.id || !params.date || !(await loggedIn())) return null
  void queryClient.prefetchQuery(tripQuery(params.id))
  void queryClient.prefetchQuery(dayQuery(params.id, params.date))
  return null
}
