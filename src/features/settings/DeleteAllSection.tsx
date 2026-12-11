import { useId, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import ui from '../../components/ui.module.css'
import { deleteAllData } from './api'
import styles from './SettingsPage.module.css'

/** 두 번째 확인에서 그대로 적어야 하는 문구 */
export const DELETE_PHRASE = '모두 삭제'

/**
 * "여행 수첩 데이터 모두 삭제" (이중 확인): 첫 대화상자에서 무엇이 지워지는지 알리고,
 * 두 번째 대화상자에서 확인 문구를 적어야 지웁니다. 로그인 계정과 다른 앱의 데이터는 남습니다.
 */
export function DeleteAllSection({ userId }: { userId: string | undefined }) {
  const queryClient = useQueryClient()
  const [step, setStep] = useState<0 | 1 | 2>(0)
  const [phrase, setPhrase] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const [error, setError] = useState<string | null>(null)
  const inputId = useId()

  const close = () => {
    setStep(0)
    setPhrase('')
  }

  async function run() {
    if (!userId) return
    setBusy(true)
    setError(null)
    try {
      await deleteAllData(userId)
      // 책장·통계 등 모든 화면의 데이터를 비우고 다시 불러오게 합니다
      await queryClient.resetQueries()
      setDone('여행 수첩 데이터를 모두 지웠어요. 책장이 비었어요.')
    } catch {
      setError(
        '다 지우지 못했어요. 일부만 지워졌을 수 있어요. 인터넷 연결을 확인하고 다시 지워 주세요.',
      )
    } finally {
      setBusy(false)
      close()
    }
  }

  return (
    <section className={`${styles.card} ${styles.dangerCard}`} aria-labelledby="delete-heading">
      <h2 id="delete-heading" className={styles.sec}>
        여행 수첩 데이터 모두 삭제
      </h2>
      <p className={styles.help}>
        모든 여행과 기록·사진·장소·경비·준비물·일정을 지워요. 로그인 계정과 같은 계정을 쓰는 다른
        여행 앱의 데이터는 지우지 않아요. 지우기 전에 위에서 JSON 파일로 내려받아 두세요.
      </p>
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}
      <div>
        <button
          type="button"
          className={ui.btnPrimary}
          disabled={!userId || busy}
          onClick={() => {
            setDone('')
            setStep(1)
          }}
        >
          데이터 모두 삭제…
        </button>
      </div>
      <p className={styles.help} role="status">
        {done}
      </p>

      <ConfirmDialog
        open={step === 1}
        title="여행 수첩 데이터를 모두 지울까요?"
        confirmLabel="계속"
        onConfirm={() => setStep(2)}
        onCancel={close}
      >
        <p>모든 여행 수첩과 그 안의 기록, 사진 파일, 장소, 경비, 준비물, 일정이 지워져요.</p>
        <p>로그인 계정은 남아서 같은 이메일로 다시 쓸 수 있어요.</p>
      </ConfirmDialog>
      <ConfirmDialog
        open={step === 2}
        title="정말 지울까요? 되돌릴 수 없어요"
        confirmLabel="모두 삭제"
        busy={busy}
        confirmDisabled={phrase.trim() !== DELETE_PHRASE}
        onConfirm={() => void run()}
        onCancel={close}
      >
        <div className={styles.form}>
          <label className={ui.label} htmlFor={inputId}>
            확인을 위해 "{DELETE_PHRASE}"라고 적어 주세요
          </label>
          <input
            id={inputId}
            className={ui.input}
            value={phrase}
            autoComplete="off"
            disabled={busy}
            onChange={(e) => setPhrase(e.target.value)}
          />
        </div>
      </ConfirmDialog>
    </section>
  )
}
