import { useQuery } from '@tanstack/react-query'
import type { TablesInsert, TablesUpdate } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import { sortPlans, type Plan } from './planRules'

export const planKeys = {
  trip: (tripId: string) => ['trips', tripId, 'plans'] as const,
}

/** 여행의 모든 일정 (날짜·시간순) */
export function usePlans(tripId: string) {
  return useQuery({
    queryKey: planKeys.trip(tripId),
    queryFn: async (): Promise<Plan[]> => {
      const { data, error } = await supabase
        .from('tn_plans')
        .select('*')
        .eq('trip_id', tripId)
        .order('date')
      if (error) throw error
      return sortPlans(data)
    },
  })
}

export async function addPlan(row: TablesInsert<'tn_plans'>): Promise<void> {
  const { error } = await supabase.from('tn_plans').insert(row)
  if (error) throw error
}

export async function updatePlan(id: string, patch: TablesUpdate<'tn_plans'>): Promise<void> {
  const { error } = await supabase.from('tn_plans').update(patch).eq('id', id)
  if (error) throw error
}

export async function deletePlan(id: string): Promise<void> {
  const { error } = await supabase.from('tn_plans').delete().eq('id', id)
  if (error) throw error
}
