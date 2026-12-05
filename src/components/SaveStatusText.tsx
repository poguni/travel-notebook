import type { SaveStatus } from '../lib/useAutosave'
import styles from './SaveStatusText.module.css'

const TEXT: Record<SaveStatus, string> = {
  idle: '',
  saving: '저장 중…',
  saved: '저장됨',
  error: '저장하지 못했어요',
}

/** 자동 저장 상태: 저장 중 / 저장됨 / 오류(다시 시도). 화면 낭독기에도 바뀐 상태를 알립니다. */
export function SaveStatusText({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  return (
    <span className={styles.status} data-status={status} role="status">
      {TEXT[status]}
      {status === 'error' && (
        <button type="button" className={styles.retry} onClick={onRetry}>
          다시 시도
        </button>
      )}
    </span>
  )
}
