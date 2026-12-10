import { useEffect, useId, useRef, useState } from 'react'
import ui from '../../components/ui.module.css'
import dialogStyles from '../../components/ConfirmDialog.module.css'
import { periodLabel } from '../../lib/dates'
import { useShelf } from '../trips/api'
import type { Trip } from '../trips/tripRules'
import { addItems, useAllChecklists } from './api'
import {
  TEMPLATES,
  importRows,
  itemsToImport,
  type ChecklistItem,
  type ImportRow,
  type TemplateKey,
} from './checklistRules'
import styles from './ChecklistPage.module.css'

interface ImportDialogProps {
  open: boolean
  trip: Trip
  existing: ChecklistItem[]
  onClose: () => void
  onImported: () => Promise<unknown>
}

/** 목록 불러오기: 국내·해외 템플릿 또는 다른 여행의 체크리스트 (PRD F-11) */
export function ImportDialog({ open, trip, existing, onClose, onImported }: ImportDialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const name = useId()
  const shelf = useShelf()
  const all = useAllChecklists(open)
  // 고른 출처: 'tpl:domestic' · 'tpl:overseas' · 'trip:<id>'. 처음에는 현지 통화로 국내·해외를 짐작합니다.
  const [picked, setPicked] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const source = picked ?? (trip.currency_code === 'KRW' ? 'tpl:domestic' : 'tpl:overseas')

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  const others = (shelf.data ?? [])
    .filter((t) => t.id !== trip.id)
    .map((t) => ({ trip: t, items: (all.data ?? []).filter((i) => i.trip_id === t.id) }))
    .filter((o) => o.items.length > 0)

  function rowsOf(src: string): readonly ImportRow[] {
    if (src.startsWith('tpl:')) return TEMPLATES[src.slice(4) as TemplateKey].rows
    const other = others.find((o) => `trip:${o.trip.id}` === src)
    return other ? itemsToImport(other.items) : []
  }
  const incoming = rowsOf(source)
  const rows = importRows(existing, incoming)
  const skipped = incoming.length - rows.length

  function close() {
    setPicked(null)
    setError(null)
    onClose()
  }

  async function submit() {
    setBusy(true)
    setError(null)
    try {
      await addItems(rows.map((r) => ({ ...r, trip_id: trip.id })))
      await onImported()
      close()
    } catch {
      setError('불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  const option = (value: string, title: string, sub: string) => (
    <label key={value} className={styles.source}>
      <input
        type="radio"
        name={name}
        checked={source === value}
        onChange={() => setPicked(value)}
      />
      <span>
        {title}
        <small className="num">{sub}</small>
      </span>
    </label>
  )

  return (
    <dialog
      ref={ref}
      className={`${dialogStyles.dialog} ${styles.importDialog}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <h2 id={titleId} className={dialogStyles.title}>
        목록 불러오기
      </h2>
      {open && (
        <>
          <fieldset className={styles.sources}>
            <legend className={ui.label}>기본 템플릿</legend>
            {(Object.keys(TEMPLATES) as TemplateKey[]).map((k) =>
              option(`tpl:${k}`, TEMPLATES[k].name, `${TEMPLATES[k].rows.length}개`),
            )}
          </fieldset>
          <fieldset className={styles.sources}>
            <legend className={ui.label}>다른 여행에서</legend>
            {all.isPending || shelf.isPending ? (
              <p role="status" className={ui.hint}>
                다른 여행의 목록을 불러오는 중…
              </p>
            ) : all.isError || shelf.isError ? (
              <p className={ui.hint}>다른 여행의 목록을 불러오지 못했어요.</p>
            ) : others.length === 0 ? (
              <p className={ui.hint}>준비물을 적어 둔 다른 여행이 없어요.</p>
            ) : (
              others.map((o) =>
                option(
                  `trip:${o.trip.id}`,
                  o.trip.title,
                  `${periodLabel(o.trip.start_date, o.trip.end_date)} · ${o.items.length}개`,
                ),
              )
            )}
          </fieldset>
          <p className={`${dialogStyles.body} num`} role="status">
            {rows.length > 0
              ? `${rows.length}개를 "안 챙김"으로 더해요.`
              : '새로 더할 항목이 없어요.'}
            {skipped > 0 && ` 이미 있는 ${skipped}개는 건너뛰어요.`}
          </p>
          {error && (
            <p className={ui.alert} role="alert">
              {error}
            </p>
          )}
        </>
      )}
      <div className={dialogStyles.actions}>
        <button type="button" className={ui.btnGhost} onClick={close} disabled={busy}>
          취소
        </button>
        <button
          type="button"
          className={ui.btnPrimary}
          onClick={submit}
          disabled={busy || rows.length === 0}
        >
          {busy ? '불러오는 중…' : '불러오기'}
        </button>
      </div>
    </dialog>
  )
}
