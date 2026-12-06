import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useRef, useState } from 'react'
import type { Json } from '../../lib/database.types'
import { dayKeys, saveDecorations, type Day, type DayDetail } from './api'

/**
 * 꾸미기(스탬프·테이프) 바꾸기: 화면에는 바로 보이고(캐시를 먼저 고침), 저장은 누른 순서대로 합니다.
 * 저장하지 못하면 서버의 값을 다시 받아 맞추고 안내 문장을 돌려줍니다.
 */
export function useDecorations(day: Day) {
  const queryClient = useQueryClient()
  const [error, setError] = useState<string | null>(null)
  const queue = useRef(Promise.resolve())
  const key = dayKeys.detail(day.trip_id, day.date)

  const update = useCallback(
    (change: (current: Json) => NonNullable<Json>) => {
      const current = queryClient.getQueryData<DayDetail | null>(key)?.day.decorations ?? {}
      const next = change(current)
      queryClient.setQueryData<DayDetail | null>(key, (old) =>
        old ? { ...old, day: { ...old.day, decorations: next } } : old,
      )
      setError(null)
      queue.current = queue.current.then(async () => {
        try {
          await saveDecorations(day.id, next)
        } catch {
          setError('꾸미기를 저장하지 못했어요. 인터넷 연결을 확인하고 다시 해 주세요.')
          await queryClient.invalidateQueries({ queryKey: key, exact: true })
        }
      })
    },
    // key는 trip_id·date로 정해지므로 그 둘만 봅니다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [queryClient, day.id, day.trip_id, day.date],
  )

  return { update, error }
}
