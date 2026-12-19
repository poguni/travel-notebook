import { useId } from 'react'
import ui from '../../components/ui.module.css'
import styles from './CoverPhotoField.module.css'

interface CoverPhotoFieldProps {
  /** 지금 표지에 사진이 있는지 */
  hasPhoto: boolean
  busy?: boolean
  /** 사진 파일을 골랐을 때 (사진이 아닌 파일은 onError로 알립니다) */
  onPick: (file: File) => void
  onRemove: () => void
  onError: (message: string) => void
  /** 단추 아래 안내 (없으면 기본 안내) */
  hint?: string
  /** 칸 이름 (양식에서는 "(선택)"을 붙입니다) */
  label?: string
}

/** 표지 사진 고르기·바꾸기·빼기 단추 (새 여행·여행 설정 양식과 여행 표지 화면이 함께 씁니다) */
export function CoverPhotoField({
  hasPhoto,
  busy = false,
  onPick,
  onRemove,
  onError,
  hint = '표지에 크게 실리고, 수첩을 인쇄할 때도 표지에 나와요.',
  label = '표지 사진 (선택)',
}: CoverPhotoFieldProps) {
  const id = useId()
  return (
    <div className={styles.field} role="group" aria-labelledby={`${id}-label`}>
      <span className={ui.label} id={`${id}-label`}>
        {label}
      </span>
      <div className={styles.buttons}>
        <input
          id={`${id}-file`}
          className="sr-only"
          type="file"
          accept="image/*"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = '' // 같은 사진을 다시 골라도 바뀌도록
            if (!file) return
            if (!file.type.startsWith('image/')) onError('사진 파일만 고를 수 있어요.')
            else onPick(file)
          }}
        />
        <label htmlFor={`${id}-file`} className={ui.btnGhost} data-disabled={busy || undefined}>
          {hasPhoto ? '다른 사진으로 바꾸기' : '표지 사진 고르기'}
        </label>
        {hasPhoto && (
          <button type="button" className={ui.btnGhost} disabled={busy} onClick={onRemove}>
            표지 사진 빼기
          </button>
        )}
      </div>
      <p className={ui.hint}>{hint}</p>
    </div>
  )
}
