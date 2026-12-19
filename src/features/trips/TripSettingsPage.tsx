import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { LoadError } from '../../components/LoadError'
import { PageHeader } from '../../components/PageHeader'
import ui from '../../components/ui.module.css'
import { dayNumber, shortDate } from '../../lib/dates'
import { DEFAULT_PHOTO_QUALITY } from '../../lib/photo'
import { useAuth } from '../auth/AuthContext'
import { useSignedUrls } from '../days/api'
import { photoQualityQuery } from '../settings/api'
import { datesWithContent, deleteTrip, tripKeys, updateTrip, useTrip } from './api'
import { applyCoverChange, type CoverChange } from './coverPhoto'
import { useRememberTrip } from './rememberTrip'
import { TripForm } from './TripForm'
import { dayChanges, tripToForm, type Trip, type TripFormValues } from './tripRules'
import { TripNotFound } from './TripNotFound'
import styles from './TripSettingsPage.module.css'

/** 지워질 쪽에 기록이 있을 때 확인받는 중인 저장 */
interface PendingSave {
  values: TripFormValues
  cover: CoverChange
  dates: string[]
}

/** 여행 설정 (/trips/:id/settings): 여행 정보 고치기, 여행 삭제 */
export function TripSettingsPage() {
  const { id = '' } = useParams()
  const detail = useTrip(id)
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [pending, setPending] = useState<PendingSave | null>(null)
  const [askDelete, setAskDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useRememberTrip(detail.data?.trip.id)
  const coverPath = detail.data?.trip.cover_photo_path
  const coverUrl = useSignedUrls(coverPath ? [coverPath] : []).data?.[coverPath ?? '']

  if (detail.isPending) return <p role="status">여행을 불러오는 중…</p>
  if (detail.isError)
    return <LoadError message="여행을 불러오지 못했어요." onRetry={() => detail.refetch()} />
  if (!detail.data) return <TripNotFound />
  const { trip, days } = detail.data

  async function save(t: Trip, values: TripFormValues, cover: CoverChange) {
    const saved = await updateTrip(t, values)
    if (cover.kind !== 'keep' && user) {
      const quality = await queryClient
        .ensureQueryData(photoQualityQuery)
        .catch(() => DEFAULT_PHOTO_QUALITY)
      // 기간을 줄여 표지였던 쪽 사진이 지워졌으면 saved에는 표지가 비어 있습니다
      await applyCoverChange(user.id, t.id, cover, quality, saved.cover_photo_path)
    }
    await queryClient.invalidateQueries({ queryKey: tripKeys.shelf })
    navigate(`/trips/${t.id}`)
  }

  async function onSubmit(values: TripFormValues, cover: CoverChange) {
    const { remove } = dayChanges(
      days.map((d) => d.date),
      values.startDate,
      values.endDate,
    )
    const dates = await datesWithContent(trip.id, remove)
    if (dates.length > 0) {
      setPending({ values, cover, dates })
      return
    }
    await save(trip, values, cover)
  }

  async function confirmSave() {
    if (!pending) return
    setBusy(true)
    setError(null)
    try {
      await save(trip, pending.values, pending.cover)
    } catch {
      setError('저장하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.')
      setPending(null)
    } finally {
      setBusy(false)
    }
  }

  async function confirmDelete() {
    if (!user) return
    setBusy(true)
    setError(null)
    try {
      await deleteTrip(user.id, trip.id)
      queryClient.removeQueries({ queryKey: tripKeys.detail(trip.id) })
      await queryClient.invalidateQueries({ queryKey: tripKeys.shelf })
      navigate('/', { replace: true })
    } catch {
      setError('여행을 지우지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.')
      setAskDelete(false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader crumb={trip.title} title="여행 설정" />
      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}
      <TripForm
        initial={tripToForm(trip)}
        submitLabel="저장하기"
        busyLabel="저장하는 중…"
        coverUrl={coverUrl ?? null}
        onSubmit={onSubmit}
      />

      <section className={styles.danger} aria-labelledby="delete-trip">
        <h2 id="delete-trip">여행 지우기</h2>
        <p>이 여행의 날짜별 쪽, 사진, 장소, 경비, 준비물, 일정이 모두 지워지고 되돌릴 수 없어요.</p>
        <button type="button" className={ui.btnGhost} onClick={() => setAskDelete(true)}>
          이 여행 지우기
        </button>
      </section>

      <ConfirmDialog
        open={pending !== null}
        title="기간 밖 쪽을 지울까요?"
        confirmLabel="지우고 저장"
        busy={busy}
        onConfirm={confirmSave}
        onCancel={() => setPending(null)}
      >
        <p>기간을 바꾸면 아래 쪽이 기간 밖으로 밀려나 기록과 사진이 함께 지워져요.</p>
        <ul>
          {pending?.dates.map((d) => (
            <li key={d}>
              DAY {dayNumber(trip.start_date, d)} · {shortDate(d)}
            </li>
          ))}
        </ul>
      </ConfirmDialog>

      <ConfirmDialog
        open={askDelete}
        title="이 여행을 지울까요?"
        confirmLabel="지우기"
        busy={busy}
        onConfirm={confirmDelete}
        onCancel={() => setAskDelete(false)}
      >
        <p>
          <strong>{trip.title}</strong>
        </p>
        <p>
          날짜별 쪽 {days.length}장과 사진, 장소, 경비, 준비물, 일정이 모두 지워지고 되돌릴 수
          없어요.
        </p>
      </ConfirmDialog>
    </>
  )
}
