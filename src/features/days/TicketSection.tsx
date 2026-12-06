import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { TextField } from '../../components/TextField'
import ui from '../../components/ui.module.css'
import { dayKeys, saveDecorations, type Day, type DayDetail } from './api'
import { DECOR_MAX, decorCount } from './decorItems'
import {
  EXTRA_MAX,
  KIND_LABELS,
  PLACE_MAX,
  TICKET_KINDS,
  cleanTicket,
  emptyTicket,
  readTicket,
  ticketProblem,
  withTicket,
  type Ticket,
} from './ticket'
import { KindIcon, TicketCard } from './TicketCard'
import styles from './TicketSection.module.css'

const SAVE_ERROR = '티켓을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'

/** 오늘의 티켓 칸 (PRD F-06): 기록 쪽에 고정된 티켓 하나를 붙이고, 고치고, 뗍니다. */
export function TicketSection({ day, serial }: { day: Day; serial: number }) {
  const queryClient = useQueryClient()
  const ticket = readTicket(day.decorations)
  const [draft, setDraft] = useState<Ticket | null>(null)
  const [askRemove, setAskRemove] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const headingId = `ticket-${day.id}`
  // 티켓도 꾸미기 5개에 들어갑니다
  const full = !ticket && decorCount(day.decorations) >= DECOR_MAX

  async function save(next: Ticket | null) {
    const decorations = withTicket(day.decorations, next)
    await saveDecorations(day.id, decorations)
    queryClient.setQueryData<DayDetail | null>(dayKeys.detail(day.trip_id, day.date), (old) =>
      old ? { ...old, day: { ...old.day, decorations } } : old,
    )
  }

  async function remove() {
    setBusy(true)
    setError(null)
    try {
      await save(null)
    } catch {
      setError(SAVE_ERROR)
    } finally {
      setBusy(false)
      setAskRemove(false)
    }
  }

  return (
    <section className={styles.col} aria-labelledby={headingId}>
      <h2 id={headingId} className={styles.sec}>
        오늘의 티켓
      </h2>

      {draft ? (
        <TicketForm
          initial={draft}
          isNew={!ticket}
          onCancel={() => setDraft(null)}
          onSave={async (t) => {
            await save(t)
            setDraft(null)
          }}
        />
      ) : ticket ? (
        <>
          <TicketCard ticket={ticket} serial={serial} />
          <div className={styles.actions}>
            <button type="button" className={ui.btnGhost} onClick={() => setDraft(ticket)}>
              티켓 고치기
            </button>
            <button
              type="button"
              className={ui.btnGhost}
              disabled={busy}
              onClick={() => setAskRemove(true)}
            >
              티켓 떼기
            </button>
          </div>
        </>
      ) : (
        <button
          type="button"
          className={styles.empty}
          disabled={full}
          onClick={() => setDraft(emptyTicket())}
        >
          <b>+ 티켓 붙이기</b>
          <span>
            {full
              ? `꾸미기가 ${DECOR_MAX}개라 더 붙일 수 없어요. 스탬프·테이프를 하나 떼어 주세요`
              : '비행기·기차·버스·배 표를 한 장 붙여 두세요'}
          </span>
        </button>
      )}

      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}

      <ConfirmDialog
        open={askRemove}
        title="티켓을 뗄까요?"
        confirmLabel="떼기"
        busy={busy}
        onConfirm={remove}
        onCancel={() => setAskRemove(false)}
      >
        <p>
          {ticket && `${ticket.from} → ${ticket.to} `}
          티켓이 이 쪽에서 지워져요.
        </p>
      </ConfirmDialog>
    </section>
  )
}

interface TicketFormProps {
  initial: Ticket
  isNew: boolean
  onSave: (t: Ticket) => Promise<void>
  onCancel: () => void
}

function TicketForm({ initial, isNew, onSave, onCancel }: TicketFormProps) {
  const [v, setV] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  // 양식을 열면 교통편 고르기부터 (키보드·화면 낭독기)
  useEffect(() => {
    formRef.current?.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.focus()
  }, [])

  const set = <K extends keyof Ticket>(key: K, value: Ticket[K]) =>
    setV((prev) => ({ ...prev, [key]: value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const problem = ticketProblem(v)
    if (problem) {
      setError(problem)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSave(cleanTicket(v))
    } catch {
      setError(SAVE_ERROR)
      setBusy(false)
    }
  }

  return (
    <form
      ref={formRef}
      className={styles.form}
      onSubmit={submit}
      noValidate
      onKeyDown={(e) => {
        if (e.key === 'Escape') onCancel()
      }}
    >
      <fieldset className={styles.kinds}>
        <legend className={ui.label}>교통편</legend>
        {TICKET_KINDS.map((kind) => (
          <label key={kind} className={styles.kind}>
            <input
              type="radio"
              name="ticket-kind"
              value={kind}
              checked={v.kind === kind}
              onChange={() => set('kind', kind)}
            />
            <KindIcon kind={kind} />
            <span>{KIND_LABELS[kind].name}</span>
          </label>
        ))}
      </fieldset>
      <div className={styles.row}>
        <TextField
          label="출발지"
          placeholder="예: 인천"
          maxLength={PLACE_MAX}
          required
          value={v.from}
          onChange={(e) => set('from', e.target.value)}
        />
        <TextField
          label="출발 코드"
          hint="선택, 2~4자"
          placeholder="ICN"
          maxLength={4}
          autoCapitalize="characters"
          value={v.fromCode}
          onChange={(e) => set('fromCode', e.target.value.toUpperCase())}
        />
      </div>
      <div className={styles.row}>
        <TextField
          label="도착지"
          placeholder="예: 간사이"
          maxLength={PLACE_MAX}
          required
          value={v.to}
          onChange={(e) => set('to', e.target.value)}
        />
        <TextField
          label="도착 코드"
          hint="선택, 2~4자"
          placeholder="KIX"
          maxLength={4}
          autoCapitalize="characters"
          value={v.toCode}
          onChange={(e) => set('toCode', e.target.value.toUpperCase())}
        />
      </div>
      <div className={`${styles.row} ${styles.rowTime}`}>
        <TextField
          label="출발 시각"
          type="time"
          value={v.time}
          onChange={(e) => set('time', e.target.value)}
        />
        <TextField
          label="부가 정보"
          hint="선택 (예: 좌석 32A · 탑승구 23)"
          maxLength={EXTRA_MAX}
          value={v.extra}
          onChange={(e) => set('extra', e.target.value)}
        />
      </div>
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <button type="submit" className={ui.btnPrimary} disabled={busy}>
          {busy ? '붙이는 중…' : isNew ? '티켓 붙이기' : '고친 티켓 붙이기'}
        </button>
        <button type="button" className={ui.btnGhost} onClick={onCancel} disabled={busy}>
          취소
        </button>
      </div>
    </form>
  )
}
