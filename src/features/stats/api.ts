import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { Stats } from './statsRules'

/** 통계 수치 (DB 함수 tn_stats, RLS가 걸려 자기 기록만 셉니다) */
export function useStats() {
  return useQuery({
    queryKey: ['stats'],
    // 다른 화면에서 기록을 고친 뒤 들어와도 바로 맞는 수치를 보이도록 매번 새로 셉니다
    staleTime: 0,
    queryFn: async (): Promise<Stats> => {
      const { data, error } = await supabase.rpc('tn_stats')
      if (error) throw error
      return data as unknown as Stats
    },
  })
}
