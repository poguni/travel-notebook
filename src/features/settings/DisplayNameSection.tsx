import { useId, useState, type FormEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import ui from '../../components/ui.module.css'
import {
  DISPLAY_NAME_MAX,
  normalizeDisplayName,
  profileKeys,
  saveDisplayName,
  useDisplayName,
} from './api'
import styles from './SettingsPage.module.css'

/** 표시 이름: 책장 제목에 "○○의 책장"으로 보입니다 (비우면 "내 책장") */
export function DisplayNameSection({ userId }: { userId: string | undefined }) {
  const name = useDisplayName()
  return (
    <section className={styles.card} aria-labelledby="name-heading">
      <h2 id="name-heading" className={styles.sec}>
        표시 이름
      </h2>
      {/* 불러오는 동안에도 같은 모양의 칸을 잠가 두어 아래 구역이 밀리지 않게 합니다.
          다 불러오면(데이터를 모두 지운 뒤 다시 불러올 때도) 한 번 새로 그려 새 값으로 채웁니다 */}
      <NameForm
        key={name.isPending ? 'loading' : 'ready'}
        userId={userId}
        initial={name.data ?? ''}
        loading={name.isPending}
      />
    </section>
  )
}

function NameForm({
  userId,
  initial,
  loading,
}: {
  userId: string | undefined
  initial: string
  loading: boolean
}) {
  const queryClient = useQueryClient()
  const [text, setText] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const [error, setError] = useState<string | null>(null)
  const inputId = useId()
  const hintId = useId()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!userId) return
    const next = normalizeDisplayName(text)
    setBusy(true)
    setError(null)
    setDone('')
    try {
      await saveDisplayName(userId, next)
      queryClient.setQueryData(profileKeys.name, next)
      setText(next ?? '')
      setDone(next ? `저장했어요. 책장 제목이 "${next}의 책장"이 돼요.` : '이름을 비웠어요.')
    } catch {
      setError('이름을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <label className={ui.label} htmlFor={inputId}>
        이름
      </label>
      <div className={styles.row}>
        <input
          id={inputId}
          className={`${ui.input} ${styles.grow}`}
          value={text}
          maxLength={DISPLAY_NAME_MAX}
          autoComplete="nickname"
          aria-describedby={hintId}
          disabled={loading}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className={ui.btnGhost} disabled={busy || loading || !userId}>
          {busy ? '저장하는 중…' : '저장'}
        </button>
      </div>
      <p id={hintId} className={styles.help}>
        책장 제목에 "○○의 책장"으로 보여요. 비우면 "내 책장"이에요. ({DISPLAY_NAME_MAX}자까지)
      </p>
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}
      <p className={styles.help} role="status">
        {done}
      </p>
    </form>
  )
}
