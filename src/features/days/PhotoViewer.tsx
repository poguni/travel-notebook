import { useEffect, useRef } from 'react'
import ui from '../../components/ui.module.css'
import { useSignedUrls, type Photo } from './api'
import { clockTime, coordText, osmLink, shotSummary } from './dayRules'
import styles from './PhotoViewer.module.css'

/** 사진을 크게 보기 (원본 크기 파일)와 촬영 정보. Esc나 닫기 버튼으로 닫습니다. */
export function PhotoViewer({ photo, onClose }: { photo: Photo | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const urls = useSignedUrls(photo ? [photo.storage_path] : []).data

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (photo && !dialog.open) dialog.showModal()
    if (!photo && dialog.open) dialog.close()
  }, [photo])

  const url = photo ? urls?.[photo.storage_path] : undefined
  const label = photo?.caption || '사진'
  const shot = photo ? shotSummary(photo) : ''
  const where =
    photo && photo.lat !== null && photo.lng !== null ? { lat: photo.lat, lng: photo.lng } : null

  return (
    <dialog
      ref={ref}
      className={styles.viewer}
      aria-label={`${label} 크게 보기`}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        // 사진 바깥(어두운 배경)을 누르면 닫습니다
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {photo && (
        <figure className={styles.figure}>
          {url ? (
            <img
              src={url}
              alt={label}
              width={photo.width ?? undefined}
              height={photo.height ?? undefined}
            />
          ) : (
            <p role="status">사진을 불러오는 중…</p>
          )}
          <figcaption>
            {photo.caption}
            {photo.taken_at && <span className="num"> · {clockTime(photo.taken_at)}</span>}
          </figcaption>
          {(shot || where) && (
            <dl className={styles.info}>
              {shot && (
                <div>
                  <dt>촬영 정보</dt>
                  <dd className="num">{shot}</dd>
                </div>
              )}
              {where && (
                <div>
                  <dt>촬영 위치</dt>
                  <dd>
                    <span className="num">{coordText(where.lat, where.lng)}</span>{' '}
                    <a href={osmLink(where.lat, where.lng)} target="_blank" rel="noreferrer">
                      지도에서 보기<span className="sr-only"> (새 창)</span>
                    </a>
                  </dd>
                </div>
              )}
            </dl>
          )}
        </figure>
      )}
      <button type="button" className={ui.btnGhost} onClick={onClose} autoFocus>
        닫기
      </button>
    </dialog>
  )
}
