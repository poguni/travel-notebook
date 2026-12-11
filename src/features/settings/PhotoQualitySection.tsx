import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import ui from '../../components/ui.module.css'
import { PHOTO_QUALITIES, type PhotoQuality } from '../../lib/photo'
import { profileKeys, savePhotoQuality, usePhotoQuality } from './api'
import styles from './SettingsPage.module.css'

const CHOICES = Object.entries(PHOTO_QUALITIES) as [
  PhotoQuality,
  (typeof PHOTO_QUALITIES)[PhotoQuality],
][]

/**
 * 사진 화질: 올리기 전에 줄이는 크기를 고릅니다. 고르면 바로 계정에 저장되고(다른 기기에도 이어짐)
 * 새로 올리거나 바꾸는 사진부터 적용됩니다.
 */
export function PhotoQualitySection({ userId }: { userId: string | undefined }) {
  const queryClient = useQueryClient()
  const quality = usePhotoQuality()
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function pick(next: PhotoQuality) {
    if (!userId || next === quality.data) return
    const before = quality.data
    // 누르자마자 바뀐 것처럼 보이고, 저장에 실패하면 되돌립니다
    queryClient.setQueryData(profileKeys.photoQuality, next)
    setBusy(true)
    setError(null)
    setDone('')
    try {
      await savePhotoQuality(userId, next)
      setDone(
        `사진 화질을 바꿨어요: ${PHOTO_QUALITIES[next].label}. 새로 올리는 사진부터 적용돼요.`,
      )
    } catch {
      queryClient.setQueryData(profileKeys.photoQuality, before)
      setError('화질을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 골라 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={styles.card} aria-labelledby="quality-heading">
      <h2 id="quality-heading" className={styles.sec}>
        사진 화질
      </h2>
      <p className={styles.help}>
        올리기 전에 사진을 줄여 저장 공간을 아껴요. 무료 저장 공간(1GB)은 같은 계정을 쓰는 다른 여행
        앱과 함께 써요. 이미 올린 사진은 바뀌지 않아요.
      </p>
      {quality.isPending ? (
        <p className={styles.help}>불러오는 중…</p>
      ) : (
        <fieldset className={styles.choices} disabled={busy || !userId}>
          <legend className="sr-only">사진 화질</legend>
          {CHOICES.map(([code, q]) => (
            <label key={code} className={styles.choice}>
              <input
                type="radio"
                name="photo-quality"
                value={code}
                checked={quality.data === code}
                onChange={() => void pick(code)}
              />
              <span>
                <b>{q.label}</b>
                <small className="num">
                  긴 변 {q.maxSize}px · 장당 약{' '}
                  {q.targetBytes >= 1024 * 1024 ? '1MB' : `${q.targetBytes / 1024}KB`} · 1GB에{' '}
                  {q.perGb}
                </small>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}
      <p className={styles.help} role="status">
        {done}
      </p>
    </section>
  )
}
