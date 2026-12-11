import { useEffect, useId, useRef, type ReactNode } from 'react'
import ui from './ui.module.css'
import styles from './ConfirmDialog.module.css'

interface ConfirmDialogProps {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  busy?: boolean
  /** 조건이 맞을 때까지 확인 버튼을 막습니다 (예: 확인 문구를 적어야 할 때) */
  confirmDisabled?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * 지우기처럼 되돌릴 수 없는 일 앞에서 묻는 대화상자.
 * 브라우저의 <dialog>를 써서 포커스 가두기와 Esc 닫기를 그대로 얻습니다. 처음 포커스는 "취소"에 둡니다.
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  busy = false,
  confirmDisabled = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onCancel()
      }}
    >
      <h2 id={titleId} className={styles.title}>
        {title}
      </h2>
      <div className={styles.body}>{children}</div>
      <div className={styles.actions}>
        <button type="button" className={ui.btnGhost} onClick={onCancel} disabled={busy} autoFocus>
          취소
        </button>
        <button
          type="button"
          className={styles.danger}
          onClick={onConfirm}
          disabled={busy || confirmDisabled}
        >
          {busy ? '처리하는 중…' : confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
