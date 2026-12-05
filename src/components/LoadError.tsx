import ui from './ui.module.css'

/** 불러오기에 실패했을 때 안내와 다시 시도 버튼. message 예: "책장을 불러오지 못했어요." */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className={ui.alert} role="alert">
      <p className={ui.alertText}>{message} 인터넷 연결을 확인하고 다시 시도해 주세요.</p>
      <button type="button" className={ui.btnGhost} onClick={onRetry}>
        다시 시도
      </button>
    </div>
  )
}
