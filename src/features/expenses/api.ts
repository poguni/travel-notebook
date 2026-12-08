import { useQuery } from '@tanstack/react-query'
import type { TablesInsert, TablesUpdate } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import { sortExpenses, type Expense } from './expenseRules'

export const expenseKeys = {
  trip: (tripId: string) => ['trips', tripId, 'expenses'] as const,
}

/** 여행의 모든 지출 (날짜순) */
export function useExpenses(tripId: string) {
  return useQuery({
    queryKey: expenseKeys.trip(tripId),
    queryFn: async (): Promise<Expense[]> => {
      const { data, error } = await supabase
        .from('tn_expenses')
        .select('*')
        .eq('trip_id', tripId)
        .order('date')
      if (error) throw error
      return sortExpenses(data)
    },
  })
}

export async function addExpense(row: TablesInsert<'tn_expenses'>): Promise<void> {
  const { error } = await supabase.from('tn_expenses').insert(row)
  if (error) throw error
}

export async function updateExpense(id: string, patch: TablesUpdate<'tn_expenses'>): Promise<void> {
  const { error } = await supabase.from('tn_expenses').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteExpense(id: string): Promise<void> {
  const { error } = await supabase.from('tn_expenses').delete().eq('id', id)
  if (error) throw error
}
