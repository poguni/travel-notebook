import { useQuery } from '@tanstack/react-query'
import type { TablesInsert, TablesUpdate } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import { sortItems, type ChecklistItem } from './checklistRules'

export const checklistKeys = {
  trip: (tripId: string) => ['trips', tripId, 'checklist'] as const,
  all: ['checklist-all'] as const,
}

/** 여행의 준비물 */
export function useChecklist(tripId: string) {
  return useQuery({
    queryKey: checklistKeys.trip(tripId),
    queryFn: async (): Promise<ChecklistItem[]> => {
      const { data, error } = await supabase
        .from('tn_checklist_items')
        .select('*')
        .eq('trip_id', tripId)
        .order('position')
      if (error) throw error
      return sortItems(data)
    },
  })
}

/** 내 모든 여행의 준비물 (다른 여행에서 불러오기). 필요할 때만 부릅니다. */
export function useAllChecklists(enabled: boolean) {
  return useQuery({
    queryKey: checklistKeys.all,
    enabled,
    queryFn: async (): Promise<ChecklistItem[]> => {
      const { data, error } = await supabase.from('tn_checklist_items').select('*')
      if (error) throw error
      return sortItems(data)
    },
  })
}

export async function addItems(rows: TablesInsert<'tn_checklist_items'>[]): Promise<void> {
  if (rows.length === 0) return
  const { error } = await supabase.from('tn_checklist_items').insert(rows)
  if (error) throw error
}

export async function updateItem(
  id: string,
  patch: TablesUpdate<'tn_checklist_items'>,
): Promise<void> {
  const { error } = await supabase.from('tn_checklist_items').update(patch).eq('id', id)
  if (error) throw error
}

export async function deleteItem(id: string): Promise<void> {
  const { error } = await supabase.from('tn_checklist_items').delete().eq('id', id)
  if (error) throw error
}

/** 바뀐 순서대로 position을 0부터 다시 매깁니다 (바뀐 것만 저장). */
export async function reorderItems(items: ChecklistItem[]): Promise<void> {
  const results = await Promise.all(
    items.map((it, i) =>
      it.position === i
        ? Promise.resolve({ error: null })
        : supabase.from('tn_checklist_items').update({ position: i }).eq('id', it.id),
    ),
  )
  const failed = results.find((r) => r.error)
  if (failed?.error) throw failed.error
}
