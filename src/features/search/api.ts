import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import type { SearchHit } from './searchRules'

/** 검색 결과 (DB 함수 tn_search, RLS가 걸려 자기 기록만). 검색어가 비면 부르지 않습니다. */
export function useSearch(q: string) {
  return useQuery({
    queryKey: ['search', q],
    enabled: q !== '',
    queryFn: async (): Promise<SearchHit[]> => {
      const { data, error } = await supabase.rpc('tn_search', { q })
      if (error) throw error
      return data as SearchHit[]
    },
  })
}
