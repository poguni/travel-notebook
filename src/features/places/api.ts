import { useQuery } from '@tanstack/react-query'
import { supabase } from '../../lib/supabase'
import { sortPlaces, type Place } from './placeRules'

export const placeKeys = {
  trip: (tripId: string) => ['trips', tripId, 'places'] as const,
}

/** 여행의 모든 장소 (날짜별 쪽·지도 화면이 함께 씁니다) */
export function usePlaces(tripId: string) {
  return useQuery({
    queryKey: placeKeys.trip(tripId),
    queryFn: async (): Promise<Place[]> => {
      const { data, error } = await supabase
        .from('tn_places')
        .select('*')
        .eq('trip_id', tripId)
        .order('visit_order')
      if (error) throw error
      return sortPlaces(data)
    },
  })
}

type PlaceFields = Pick<Place, 'name' | 'visit_time' | 'memo'>

export async function addPlace(
  place: PlaceFields & Pick<Place, 'trip_id' | 'day_id' | 'visit_order'>,
): Promise<void> {
  const { error } = await supabase.from('tn_places').insert(place)
  if (error) throw error
}

export async function updatePlace(id: string, patch: PlaceFields): Promise<void> {
  const { error } = await supabase.from('tn_places').update(patch).eq('id', id)
  if (error) throw error
}

export async function deletePlace(id: string): Promise<void> {
  const { error } = await supabase.from('tn_places').delete().eq('id', id)
  if (error) throw error
}

/** 바뀐 순서대로 visit_order를 다시 매깁니다. */
export async function reorderPlaces(places: Place[]): Promise<void> {
  const results = await Promise.all(
    places.map((p, i) =>
      p.visit_order === i
        ? Promise.resolve({ error: null })
        : supabase.from('tn_places').update({ visit_order: i }).eq('id', p.id),
    ),
  )
  const failed = results.find((r) => r.error)
  if (failed?.error) throw failed.error
}
