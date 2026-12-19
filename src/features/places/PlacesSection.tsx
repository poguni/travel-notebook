import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { TextField } from '../../components/TextField'
import ui from '../../components/ui.module.css'
import { josa } from '../../lib/josa'
import { LocationField } from './LocationField'
import { MiniRoute } from './MiniRoute'
import type { LatLng } from './LocationMap'
import { planKeys } from '../plans/api'
import { addPlace, deletePlace, placeKeys, reorderPlaces, updatePlace, usePlaces } from './api'
import {
  MEMO_MAX,
  NAME_MAX,
  emptyPlace,
  formToPlace,
  movePlace,
  nextOrder,
  placeProblem,
  timeLabel,
  toForm,
  type Place,
  type PlaceForm,
} from './placeRules'
import styles from './PlacesSection.module.css'

const SAVE_ERROR = '장소를 저장하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.'

interface PlacesSectionProps {
  tripId: string
  dayId: string
  title: string
  /** 날짜별 쪽은 h2, 지도 화면의 날짜 묶음 안에서는 h3 */
  level?: 2 | 3
  /** 번호 동그라미 색 (지도 화면에서 지도 핀의 날짜 색과 맞춥니다) */
  color?: string
  /** 날짜별 쪽: 작은 동선 지도를 누르면 갈 곳 (지도 화면에서 그날만) */
  mapHref?: string
}

/** 그날 들른 장소 (PRD F-09, DESIGN.md 4.8): 이름·방문 시각·메모·순서를 적고 고칩니다. */
export function PlacesSection({
  tripId,
  dayId,
  title,
  level = 2,
  color,
  mapHref,
}: PlacesSectionProps) {
  const queryClient = useQueryClient()
  const all = usePlaces(tripId)
  const places = (all.data ?? []).filter((p) => p.day_id === dayId)
  // 핀이 없는 장소의 지도는 그날(없으면 같은 여행) 마지막으로 핀을 꽂은 곳에서 시작합니다
  const near = lastPin(places) ?? lastPin(all.data ?? [])
  // 'new'면 새 장소, 장소 id면 그 장소를 고치는 중
  const [editing, setEditing] = useState<string | null>(null)
  const [askRemove, setAskRemove] = useState<Place | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const headingId = useId()
  const addId = useId()
  const Heading = level === 2 ? 'h2' : 'h3'

  const refresh = () => queryClient.invalidateQueries({ queryKey: placeKeys.trip(tripId) })

  // 양식을 닫으면 포커스를 그 장소의 "고치기"나 "+ 장소 더하기"로 돌려줍니다.
  // 버튼이 다시 그려지고 누를 수 있게 된 뒤(화면 반영 후)에 옮깁니다.
  const focusAfter = useRef<string | null>(null)
  useEffect(() => {
    const el = focusAfter.current && document.getElementById(focusAfter.current)
    if (el instanceof HTMLButtonElement && !el.disabled) {
      el.focus()
      focusAfter.current = null
    }
  })
  function close(target: string) {
    focusAfter.current = target
    setEditing(null)
  }

  async function run(job: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await job()
      await refresh()
    } catch {
      setError(SAVE_ERROR)
    } finally {
      setBusy(false)
    }
  }

  async function move(id: string, dir: -1 | 1) {
    const next = movePlace(places, id, dir)
    if (next) await run(() => reorderPlaces(next))
  }

  async function remove() {
    const target = askRemove
    if (!target) return
    await run(() => deletePlace(target.id))
    // 이 장소에 연결한 일정은 남고 연결만 풀립니다 (DB on delete set null)
    await queryClient.invalidateQueries({ queryKey: planKeys.trip(tripId) })
    setAskRemove(null)
    close(addId)
  }

  const editId = (p: Place) => `${addId}-${p.id}`

  return (
    <section className={styles.col} aria-labelledby={headingId}>
      <Heading id={headingId} className={styles.sec}>
        {title}
      </Heading>

      {all.isPending ? (
        <p role="status" className={styles.empty}>
          장소를 불러오는 중…
        </p>
      ) : all.isError ? (
        <p className={ui.alert} role="alert">
          장소를 불러오지 못했어요.{' '}
          <button type="button" className={ui.btnGhost} onClick={() => all.refetch()}>
            다시 불러오기
          </button>
        </p>
      ) : places.length === 0 && editing !== 'new' ? (
        <p className={styles.empty}>아직 적은 장소가 없어요.</p>
      ) : null}

      {mapHref && (
        <MiniRoute
          places={places}
          href={mapHref}
          label={`${title}${josa(title, '을', '를')} 지도에서 크게 보기`}
        />
      )}

      {places.length > 0 && (
        <ol className={styles.list} aria-label={`${title} 장소`}>
          {places.map((p, i) =>
            editing === p.id ? (
              <li key={p.id} className={styles.editing}>
                <PlaceEditor
                  initial={toForm(p)}
                  near={near}
                  submitLabel="고친 장소 저장"
                  onSave={async (v) => {
                    await updatePlace(p.id, formToPlace(v))
                    await refresh()
                    close(editId(p))
                  }}
                  onCancel={() => close(editId(p))}
                >
                  <div className={styles.tools} role="group" aria-label="순서와 빼기">
                    <button
                      type="button"
                      className={ui.btnGhost}
                      disabled={busy || i === 0}
                      onClick={() => move(p.id, -1)}
                    >
                      앞으로
                    </button>
                    <button
                      type="button"
                      className={ui.btnGhost}
                      disabled={busy || i === places.length - 1}
                      onClick={() => move(p.id, 1)}
                    >
                      뒤로
                    </button>
                    <button
                      type="button"
                      className={ui.btnGhost}
                      disabled={busy}
                      onClick={() => setAskRemove(p)}
                    >
                      빼기
                    </button>
                  </div>
                </PlaceEditor>
              </li>
            ) : (
              <li key={p.id} className={styles.item}>
                <span
                  className={`${styles.num} num`}
                  style={color ? { background: color } : undefined}
                  aria-label={`${i + 1}번째`}
                >
                  {i + 1}
                </span>
                <span className={styles.body}>
                  <span className={styles.name}>{p.name}</span>
                  {p.memo && <span className={styles.memo}>{p.memo}</span>}
                </span>
                {p.visit_time && (
                  <time className={`${styles.tm} num`}>{timeLabel(p.visit_time)}</time>
                )}
                <button
                  id={editId(p)}
                  type="button"
                  className={styles.edit}
                  aria-label={`${p.name} 고치기`}
                  disabled={editing !== null}
                  onClick={() => setEditing(p.id)}
                >
                  고치기
                </button>
              </li>
            ),
          )}
        </ol>
      )}

      {editing === 'new' ? (
        <PlaceEditor
          initial={emptyPlace()}
          near={near}
          submitLabel="장소 더하기"
          onSave={async (v) => {
            await addPlace({
              trip_id: tripId,
              day_id: dayId,
              visit_order: nextOrder(places),
              ...formToPlace(v),
            })
            await refresh()
            close(addId)
          }}
          onCancel={() => close(addId)}
        />
      ) : (
        <button
          id={addId}
          type="button"
          className={ui.btnGhost}
          disabled={editing !== null || !all.data}
          onClick={() => setEditing('new')}
        >
          + 장소 더하기
        </button>
      )}

      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}

      <ConfirmDialog
        open={askRemove !== null}
        title="장소를 뺄까요?"
        confirmLabel="빼기"
        busy={busy}
        onConfirm={remove}
        onCancel={() => setAskRemove(null)}
      >
        <p>{askRemove?.name} 장소가 이 날의 동선에서 지워져요.</p>
      </ConfirmDialog>
    </section>
  )
}

function lastPin(list: Place[]): LatLng | null {
  const p = list.findLast((x) => x.lat !== null && x.lng !== null)
  return p ? { lat: p.lat!, lng: p.lng! } : null
}

interface PlaceEditorProps {
  initial: PlaceForm
  near: LatLng | null
  submitLabel: string
  onSave: (v: PlaceForm) => Promise<void>
  onCancel: () => void
  children?: ReactNode
}

function PlaceEditor({ initial, near, submitLabel, onSave, onCancel, children }: PlaceEditorProps) {
  const [v, setV] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const memoId = useId()

  // 양식을 열면 이름 칸부터
  useEffect(() => {
    formRef.current?.querySelector<HTMLInputElement>('input')?.focus()
  }, [])

  const set = <K extends keyof PlaceForm>(key: K, value: PlaceForm[K]) =>
    setV((prev) => ({ ...prev, [key]: value }))

  async function submit(e: FormEvent) {
    e.preventDefault()
    const problem = placeProblem(v)
    if (problem) {
      setError(problem)
      return
    }
    setBusy(true)
    setError(null)
    try {
      await onSave(v)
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
        // 빼기 확인 대화상자의 Esc는 대화상자만 닫습니다
        if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onCancel()
      }}
    >
      <TextField
        label="장소 이름"
        placeholder="예: 오사카성"
        maxLength={NAME_MAX}
        required
        value={v.name}
        onChange={(e) => set('name', e.target.value)}
      />
      <TextField
        label="방문 시각"
        hint="선택"
        type="time"
        value={v.time}
        onChange={(e) => set('time', e.target.value)}
      />
      <LocationField
        pin={v.lat !== null && v.lng !== null ? { lat: v.lat, lng: v.lng } : null}
        near={near}
        name={v.name}
        onChange={(pin, result) =>
          setV((prev) => ({
            ...prev,
            lat: pin?.lat ?? null,
            lng: pin?.lng ?? null,
            // 이름을 아직 안 적었으면 찾은 곳의 이름을 씁니다
            name: prev.name.trim() || !result ? prev.name : result.name.slice(0, NAME_MAX),
          }))
        }
      />
      <div className={ui.field}>
        <label className={ui.label} htmlFor={memoId}>
          메모 (선택)
        </label>
        <textarea
          id={memoId}
          className={`${ui.input} ${styles.memoInput}`}
          rows={2}
          maxLength={MEMO_MAX}
          value={v.memo}
          onChange={(e) => set('memo', e.target.value)}
        />
      </div>
      {children}
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}
      <div className={styles.actions}>
        <button type="submit" className={ui.btnPrimary} disabled={busy}>
          {busy ? '저장하는 중…' : submitLabel}
        </button>
        <button type="button" className={ui.btnGhost} onClick={onCancel} disabled={busy}>
          취소
        </button>
      </div>
    </form>
  )
}
