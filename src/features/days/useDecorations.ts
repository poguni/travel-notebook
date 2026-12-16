import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'
import type { Json } from '../../lib/database.types'
import { dayKeys, saveDecorations, type Day, type DayDetail } from './api'
import { readItems, withItems, type DecorItem } from './decorItems'

export type PlacePatch = Partial<Pick<DecorItem, 'x' | 'y' | 'top' | 'rot' | 'page'>>

/**
 * 꾸미기(스탬프·테이프) 바꾸기: 화면에는 바로 보이고(캐시를 먼저 고침), 저장은 바꾼 순서대로 합니다.
 * 저장하지 못하면 서버의 값을 다시 받아 맞추고 안내 문장을 돌려줍니다.
 * 한 쪽의 꾸미기는 이 훅 하나로 다뤄야 저장 순서가 섞이지 않습니다 (DaySpread에서 한 번 부름).
 */
export function useDecorations(day: Day | undefined) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const queue = useRef(Promise.resolve())
  const dayId = day?.id
  const tripId = day?.trip_id
  const date = day?.date

  const update = useCallback(
    (change: (current: Json) => NonNullable<Json>) => {
      if (!dayId || !tripId || !date) return
      const key = dayKeys.detail(tripId, date)
      const current = queryClient.getQueryData<DayDetail | null>(key)?.day.decorations ?? {}
      const next = change(current)
      queryClient.setQueryData<DayDetail | null>(key, (old) =>
        old ? { ...old, day: { ...old.day, decorations: next } } : old,
      )
      setError(null)
      queue.current = queue.current.then(async () => {
        try {
          await saveDecorations(dayId, next)
        } catch {
          setError('꾸미기를 저장하지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.')
          await queryClient.invalidateQueries({ queryKey: key, exact: true })
        }
      })
    },
    [queryClient, dayId, tripId, date],
  )

  /** 놓인 요소 하나의 자리·기울기 바꾸기 */
  const place = useCallback(
    (id: string, patch: PlacePatch) =>
      update((current) =>
        withItems(
          current,
          readItems(current).map((i) => (i.id === id ? { ...i, ...patch } : i)),
        ),
      ),
    [update],
  )

  /** 놓인 요소 하나 떼기 */
  const remove = useCallback(
    (id: string) =>
      update((current) =>
        withItems(
          current,
          readItems(current).filter((i) => i.id !== id),
        ),
      ),
    [update],
  )

  return { update, place, remove, error }
}

export type Decorations = ReturnType<typeof useDecorations>
