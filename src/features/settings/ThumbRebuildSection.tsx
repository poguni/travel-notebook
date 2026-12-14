import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import ui from '../../components/ui.module.css'
import { supabase } from '../../lib/supabase'
import { fetchOldThumbPhotos, rebuildPhotoThumb } from '../days/api'
import styles from './SettingsPage.module.css'

const OLD_THUMBS_KEY = ['settings', 'oldThumbs'] as const

/**
 * 썸네일 다시 만들기: 800px 썸네일 전에 올린 사진의 작은 사진(400px)을
 * 이미 저장된 보기용 파일로 선명하게 다시 만듭니다. 한 장씩 차례로 처리합니다.
 */
export function ThumbRebuildSection({ userId }: { userId: string | undefined }) {
  const queryClient = useQueryClient()
  const old = useQuery({
    queryKey: OLD_THUMBS_KEY,
    queryFn: fetchOldThumbPhotos,
    enabled: !!userId,
  })
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [done, setDone] = useState('')
  const [error, setError] = useState<string | null>(null)
  const count = old.data?.length ?? 0

  async function run() {
    const photos = old.data ?? []
    if (photos.length === 0) return
    setError(null)
    setDone('')
    setProgress({ done: 0, total: photos.length })
    let failed = 0
    try {
      const { data: trips, error: tripError } = await supabase
        .from('tn_trips')
        .select('id, cover_photo_path')
      if (tripError) throw tripError
      const covers = new Map(trips.map((t) => [t.id, t.cover_photo_path]))
      for (const [i, photo] of photos.entries()) {
        try {
          await rebuildPhotoThumb(photo, covers.get(photo.trip_id) ?? null)
        } catch {
          failed++
        }
        setProgress({ done: i + 1, total: photos.length })
      }
      setDone(
        failed === 0
          ? `썸네일 ${photos.length}장을 다시 만들었어요.`
          : `썸네일 ${photos.length - failed}장을 다시 만들었어요. ${failed}장은 만들지 못했어요.`,
      )
      if (failed > 0) setError('만들지 못한 사진은 인터넷 연결을 확인하고 다시 눌러 주세요.')
    } catch {
      setError('사진 목록을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.')
    } finally {
      setProgress(null)
      // 쪽·표지·지도·책장에서 새 썸네일을 받도록 모두 새로 불러옵니다
      await queryClient.invalidateQueries()
    }
  }

  return (
    <section className={styles.card} aria-labelledby="thumb-heading">
      <h2 id="thumb-heading" className={styles.sec}>
        썸네일 다시 만들기
      </h2>
      <p className={styles.help}>
        예전에 올린 사진은 쪽 화면의 작은 사진이 거칠게 보일 수 있어요. 이미 저장된 사진으로 작은
        사진을 선명하게 다시 만들어요. 사진 한 장에 저장 공간을 약 50KB 더 써요.
      </p>
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}
      <div>
        <button
          className={ui.btnGhost}
          type="button"
          onClick={run}
          disabled={!userId || old.isPending || count === 0 || progress !== null}
        >
          {progress
            ? `만드는 중… ${progress.done}/${progress.total}장`
            : count > 0
              ? `${count}장 다시 만들기`
              : '다시 만들 사진 없음'}
        </button>
      </div>
      <p className={`${styles.help} num`} role="status">
        {old.isError ? '사진 목록을 불러오지 못했어요.' : done}
      </p>
    </section>
  )
}
