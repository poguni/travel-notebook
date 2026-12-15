import { DragDropProvider, PointerSensor } from '@dnd-kit/react'
import { isSortable, useSortable } from '@dnd-kit/react/sortable'
import { useQueryClient } from '@tanstack/react-query'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type Ref,
} from 'react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Icon } from '../../components/icons/Icon'
import { SaveStatusText } from '../../components/SaveStatusText'
import ui from '../../components/ui.module.css'
import { DEFAULT_PHOTO_QUALITY, PhotoError } from '../../lib/photo'
import { readDraft, useAutosave } from '../../lib/useAutosave'
import { useAuth } from '../auth/AuthContext'
import { placeKeys } from '../places/api'
import { photoQualityQuery } from '../settings/api'
import { tripKeys } from '../trips/api'
import type { Trip } from '../trips/tripRules'
import {
  dayKeys,
  deletePhoto,
  reorderPhotos,
  saveCaption,
  setCoverPhoto,
  PartialPhotoError,
  replacePhoto,
  uploadPhoto,
  useSignedUrls,
  type Day,
  type DayDetail,
  type Photo,
} from './api'
import { CAPTION_MAX, PHOTO_MAX, clockTime, isImageFile, moveItem, photoSlots } from './dayRules'
import { PhotoViewer } from './PhotoViewer'
import styles from './PhotoSection.module.css'

const COUNT_WORDS = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉']

// 말랑 깜찍 사진 틀에 붙는 작은 스티커 (별, 하트, 구름)
const STICKERS = [
  ['M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z', '--sticker-yellow'],
  ['M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z', '--sticker-pink'],
  ['M6 18h11a4 4 0 0 0 .4-8A5.5 5.5 0 0 0 6.6 9.6A4.2 4.2 0 0 0 6 18z', '--pastel-violet'],
] as const

/** 끌고 온 것이 파일인지 (글자·링크를 끌 때는 무시) */
const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes('Files')

interface PhotoSectionProps {
  trip: Trip
  day: Day
  photos: Photo[]
}

/** 사진 쪽의 사진들 (PRD F-04, DESIGN.md 4.4): 올리기, 설명, 순서 바꾸기, 빼기, 제한 안내 */
export function PhotoSection({ trip, day, photos }: PhotoSectionProps) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  // 설정에서 고른 사진 화질. 올리기 직전에 확인해, 아직 불러오는 중이면 끝날 때까지 기다립니다 (실패 시 기본)
  const photoQuality = () =>
    queryClient.ensureQueryData(photoQualityQuery).catch(() => DEFAULT_PHOTO_QUALITY)
  const inputId = useId()
  // "다른 사진으로 바꾸기": 숨긴 파일 칸 하나를 여러 사진이 함께 씁니다
  const replaceInput = useRef<HTMLInputElement>(null)
  const replaceTarget = useRef<Photo | null>(null)
  const [replacingId, setReplacingId] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [message, setMessage] = useState<{ kind: 'error' | 'notice'; text: string } | null>(null)
  const [viewing, setViewing] = useState<Photo | null>(null)
  const [askRemove, setAskRemove] = useState<Photo | null>(null)
  const [dropping, setDropping] = useState(false)
  // 안쪽 요소를 지날 때마다 들어옴·나감이 반복되므로 깊이를 세어 진짜로 벗어났을 때만 표시를 끕니다
  const dragDepth = useRef(0)

  // 사진을 칸 밖(쪽의 다른 곳)에 놓쳐도 브라우저가 사진 파일을 열어 버리지 않게 막습니다
  useEffect(() => {
    const block = (e: globalThis.DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
    }
    window.addEventListener('dragover', block)
    window.addEventListener('drop', block)
    return () => {
      window.removeEventListener('dragover', block)
      window.removeEventListener('drop', block)
    }
  }, [])

  const thumbPaths = useMemo(() => photos.map((p) => p.thumb_path), [photos])
  const urls = useSignedUrls(thumbPaths).data ?? {}
  const slots = photoSlots(photos.length, trip.photo_limit)
  const dayKey = dayKeys.detail(trip.id, day.date)

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: dayKey, exact: true }),
      queryClient.invalidateQueries({ queryKey: tripKeys.detail(trip.id), exact: true }),
      queryClient.invalidateQueries({ queryKey: tripKeys.shelf, exact: true }),
      // 지도 화면의 사진 표시
      queryClient.invalidateQueries({ queryKey: placeKeys.photos(trip.id), exact: true }),
    ])
  }

  function onFiles(e: ChangeEvent<HTMLInputElement>) {
    const all = Array.from(e.target.files ?? [])
    e.target.value = '' // 같은 사진을 다시 골라도 올라가도록
    void uploadFiles(all)
  }

  /** 탐색기·사진 앱에서 끌어다 놓은 파일 */
  function onDrop(e: DragEvent) {
    if (!hasFiles(e)) return
    e.preventDefault()
    dragDepth.current = 0
    setDropping(false)
    if (editing || progress) return
    const dropped = Array.from(e.dataTransfer.files)
    const images = dropped.filter(isImageFile)
    if (images.length === 0) {
      setMessage({ kind: 'error', text: '사진 파일만 올릴 수 있어요.' })
      return
    }
    if (!slots.canAdd) {
      setMessage({
        kind: 'error',
        text: `하루에 사진은 ${PHOTO_MAX}장까지예요. 바꾸려면 "사진 바꾸기"에서 먼저 빼 주세요.`,
      })
      return
    }
    void uploadFiles(images)
  }

  async function uploadFiles(all: File[]) {
    if (!user || all.length === 0) return
    const files = all.slice(0, slots.room)
    setMessage(
      all.length > files.length
        ? {
            kind: 'notice',
            text: `하루에 사진은 ${PHOTO_MAX}장까지라 앞의 ${files.length}장만 올렸어요.`,
          }
        : null,
    )
    let position = photos.reduce((max, p) => Math.max(max, p.position + 1), 0)
    setProgress({ done: 0, total: files.length })
    try {
      for (const [i, file] of files.entries()) {
        await uploadPhoto(user.id, trip.id, day.id, file, position++, await photoQuality())
        setProgress({ done: i + 1, total: files.length })
        await refresh()
      }
    } catch (err) {
      setMessage({
        kind: 'error',
        text:
          err instanceof PhotoError
            ? err.message
            : '사진을 올리지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
      })
      await refresh()
    } finally {
      setProgress(null)
    }
  }

  function startReplace(photo: Photo) {
    replaceTarget.current = photo
    replaceInput.current?.click()
  }

  async function onReplaceFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    const photo = replaceTarget.current
    replaceTarget.current = null
    if (!user || !photo || !file) return
    if (!isImageFile(file)) {
      setMessage({ kind: 'error', text: '사진 파일만 올릴 수 있어요.' })
      return
    }
    setMessage(null)
    setReplacingId(photo.id)
    try {
      await replacePhoto(user.id, photo, file, trip.cover_photo_path, await photoQuality())
      setMessage({ kind: 'notice', text: '사진을 바꿨어요. 예전 사진 파일은 지웠어요.' })
    } catch (err) {
      setMessage({
        kind: 'error',
        text:
          err instanceof PhotoError || err instanceof PartialPhotoError
            ? err.message
            : '사진을 바꾸지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
      })
    } finally {
      setReplacingId(null)
    }
    await refresh()
  }

  async function onRemove(photo: Photo) {
    setAskRemove(null)
    setMessage(null)
    try {
      await deletePhoto(photo, trip.cover_photo_path)
    } catch {
      setMessage({ kind: 'error', text: '사진을 빼지 못했어요. 다시 시도해 주세요.' })
    }
    await refresh()
  }

  async function onCover(photo: Photo) {
    setMessage(null)
    const isCover = trip.cover_photo_path === photo.thumb_path
    try {
      await setCoverPhoto(trip.id, isCover ? null : photo.thumb_path)
      setMessage({
        kind: 'notice',
        text: isCover ? '표지에서 사진을 뺐어요.' : '이 사진을 표지에 붙였어요.',
      })
    } catch {
      setMessage({ kind: 'error', text: '표지를 바꾸지 못했어요. 다시 시도해 주세요.' })
    }
    await queryClient.invalidateQueries({ queryKey: tripKeys.shelf })
  }

  async function onReorder(from: number, to: number) {
    const next = moveItem(photos, from, to)
    // 바로 새 순서로 보여 주고 저장합니다
    queryClient.setQueryData<DayDetail | null>(dayKey, (old) =>
      old ? { ...old, photos: next.map((p, i) => ({ ...p, position: i })) } : old,
    )
    try {
      await reorderPhotos(next)
    } catch {
      setMessage({ kind: 'error', text: '순서를 저장하지 못했어요. 다시 시도해 주세요.' })
    }
    await queryClient.invalidateQueries({ queryKey: dayKey, exact: true })
  }

  const busy = progress !== null
  const canDrop = !editing && !busy
  const summary = slots.over
    ? `사진 ${photos.length}/${trip.photo_limit} · 정한 장수보다 ${photos.length - trip.photo_limit}장 더 올렸어요`
    : slots.full
      ? `사진 ${photos.length}/${trip.photo_limit} · 오늘의 ${COUNT_WORDS[trip.photo_limit] ?? trip.photo_limit} 장을 골랐어요`
      : `사진 ${photos.length}/${trip.photo_limit}`

  return (
    <section
      className={styles.section}
      aria-label="오늘의 사진"
      data-dropping={dropping || undefined}
      onDragEnter={(e) => {
        if (!hasFiles(e) || !canDrop) return
        dragDepth.current++
        setDropping(true)
      }}
      onDragOver={(e) => {
        if (!hasFiles(e)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = canDrop && slots.canAdd ? 'copy' : 'none'
      }}
      onDragLeave={(e) => {
        if (!hasFiles(e)) return
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (dragDepth.current === 0) setDropping(false)
      }}
      onDrop={onDrop}
    >
      {dropping && (
        <div className={styles.dropHint} aria-hidden="true">
          {!slots.canAdd
            ? `하루에 사진은 ${PHOTO_MAX}장까지예요`
            : slots.full
              ? `여기에 놓으면 사진을 더 올려요 (${slots.room}장까지)`
              : `여기에 놓으면 사진이 올라가요 (${slots.remaining}장 더)`}
        </div>
      )}
      {/* 끌기는 손가락·마우스로만. 키보드는 앞으로·뒤로 버튼을 씁니다 */}
      <DragDropProvider
        sensors={[PointerSensor]}
        onDragEnd={(event) => {
          if (event.canceled) return
          const { source } = event.operation
          if (isSortable(source) && source.initialIndex !== source.index)
            void onReorder(source.initialIndex, source.index)
        }}
      >
        {/* 정리할 때는 모든 사진을 같은 크기로 보여 끄는 동안 자리가 흔들리지 않게 합니다 */}
        <ul className={styles.photos} data-editing={editing || undefined}>
          {photos.map((p, i) => (
            <PhotoItem
              key={p.id}
              photo={p}
              index={i}
              url={urls[p.thumb_path]}
              editing={editing}
              isCover={trip.cover_photo_path === p.thumb_path}
              onOpen={() => setViewing(p)}
              onRemove={() => setAskRemove(p)}
              onReplace={() => startReplace(p)}
              replacing={replacingId === p.id}
              locked={replacingId !== null}
              onCover={() => onCover(p)}
              onMove={(delta) => onReorder(i, i + delta)}
              total={photos.length}
            />
          ))}
          {slots.canAdd && !editing && (
            <li className={styles.add} data-extra={slots.full || undefined}>
              <input
                id={inputId}
                className="sr-only"
                type="file"
                accept="image/*"
                multiple
                disabled={busy}
                onChange={onFiles}
              />
              <label htmlFor={inputId} aria-disabled={busy}>
                <Icon name="plus" size={26} />
                <span>
                  {busy
                    ? `올리는 중… (${progress.done}/${progress.total})`
                    : slots.full
                      ? '사진 더 올리기'
                      : '사진 더하기'}
                </span>
                {!busy && (
                  <small>
                    {slots.full
                      ? `정한 ${trip.photo_limit}장을 넘겨 ${slots.room}장까지 더 올릴 수 있어요`
                      : `${slots.remaining}장 더 고를 수 있어요`}
                  </small>
                )}
                {!busy && <small className={styles.dropTip}>사진을 여기로 끌어 놓아도 돼요</small>}
              </label>
            </li>
          )}
        </ul>
      </DragDropProvider>

      {message && (
        <p
          className={message.kind === 'error' ? ui.alert : ui.notice}
          role={message.kind === 'error' ? 'alert' : 'status'}
        >
          {message.text}
        </p>
      )}

      <div className={styles.limit}>
        <span className={styles.dots} aria-hidden="true">
          {Array.from({ length: Math.max(trip.photo_limit, photos.length) }, (_, i) => (
            <i
              key={i}
              data-on={i < photos.length}
              data-extra={i >= trip.photo_limit || undefined}
            />
          ))}
        </span>
        <span>{summary}</span>
        {photos.length > 0 && (
          <button
            type="button"
            className={styles.ghost}
            aria-pressed={editing}
            onClick={() => setEditing(!editing)}
          >
            {editing ? '다 했어요' : slots.full ? '사진 바꾸기' : '사진 정리'}
          </button>
        )}
      </div>
      {editing && (
        <p className={ui.hint}>
          손잡이를 끌거나 앞으로·뒤로 버튼으로 순서를 바꿔요. 다른 사진으로 바꿔도 순서와 설명은
          그대로 남아요.
        </p>
      )}

      <input
        ref={replaceInput}
        className="sr-only"
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden="true"
        onChange={onReplaceFile}
      />
      <PhotoViewer photo={viewing} onClose={() => setViewing(null)} />
      {askRemove && (
        <RemoveConfirm onConfirm={() => onRemove(askRemove)} onCancel={() => setAskRemove(null)} />
      )}
    </section>
  )
}

interface PhotoItemProps {
  photo: Photo
  index: number
  url: string | undefined
  editing: boolean
  isCover: boolean
  onOpen: () => void
  onRemove: () => void
  onCover: () => void
  onReplace: () => void
  /** 이 사진을 바꾸는 중 */
  replacing: boolean
  /** 어느 사진이든 바꾸는 중이면 다른 정리 버튼을 잠급니다 */
  locked: boolean
  /** -1: 앞으로, 1: 뒤로 */
  onMove: (delta: -1 | 1) => void
  total: number
}

/**
 * 사진 한 장. 정리할 때만 끌어 옮길 수 있게 합니다.
 * (끌기 도구는 처음 붙을 때 손잡이가 없으면 사진 전체에 '사용 안 함' 표시를 남기므로, 정리할 때만 붙입니다)
 */
function PhotoItem(props: PhotoItemProps) {
  if (props.editing) return <SortablePhotoItem {...props} />
  return (
    <li className={styles.photo}>
      <PhotoBody {...props} />
    </li>
  )
}

function SortablePhotoItem(props: PhotoItemProps) {
  const { ref, handleRef, isDragging } = useSortable({ id: props.photo.id, index: props.index })
  return (
    <li ref={ref} className={styles.photo} data-dragging={isDragging || undefined}>
      <PhotoBody {...props} handleRef={handleRef} />
    </li>
  )
}

function PhotoBody({
  photo,
  index,
  url,
  editing,
  isCover,
  onOpen,
  onRemove,
  onCover,
  onReplace,
  replacing,
  locked,
  onMove,
  total,
  handleRef,
}: PhotoItemProps & { handleRef?: Ref<HTMLButtonElement> }) {
  const n = index + 1
  const alt = photo.caption || `${n}번째 사진`
  const [sticker, stickerColor] = STICKERS[index % STICKERS.length]

  return (
    <>
      <div className={styles.frame}>
        <button type="button" className={styles.open} onClick={onOpen} disabled={editing}>
          {url ? <img src={url} alt={alt} /> : <span className={styles.loading}>{alt}</span>}
          <span className="sr-only">크게 보기</span>
        </button>
        <span className={styles.tape} data-only="paper" aria-hidden="true" />
        <span data-only="voyage" aria-hidden="true">
          <span className={`${styles.vf} ${styles.tl}`} />
          <span className={`${styles.vf} ${styles.tr}`} />
          <span className={`${styles.vf} ${styles.bl}`} />
          <span className={`${styles.vf} ${styles.br}`} />
          {photo.taken_at && <span className={styles.rec}>● {clockTime(photo.taken_at)}</span>}
        </span>
        <span className={styles.sticker} data-only="mallang" aria-hidden="true">
          <svg width="30" height="30" viewBox="0 0 24 24">
            <path
              d={sticker}
              fill={`var(${stickerColor})`}
              stroke="var(--ink)"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        {isCover && <span className={styles.coverBadge}>표지</span>}
      </div>
      <CaptionInput photo={photo} n={n} />
      {editing && (
        <div className={styles.tools}>
          <button
            type="button"
            ref={handleRef}
            className={styles.handle}
            title="끌어서 옮기기"
            // 손가락·마우스용 손잡이. 키보드·화면 낭독기는 옆의 앞으로·뒤로 버튼을 씁니다
            aria-hidden="true"
            tabIndex={-1}
            data-no-swipe
          >
            <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          </button>
          <button
            type="button"
            className={styles.tool}
            aria-label={`${n}번째 사진을 앞으로`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
          >
            ‹ 앞으로
          </button>
          <button
            type="button"
            className={styles.tool}
            aria-label={`${n}번째 사진을 뒤로`}
            disabled={index === total - 1}
            onClick={() => onMove(1)}
          >
            뒤로 ›
          </button>
          <button type="button" className={styles.tool} onClick={onCover} aria-pressed={isCover}>
            {isCover ? '표지에서 빼기' : '표지로'}
          </button>
          <button
            type="button"
            className={styles.tool}
            aria-label={`${n}번째 사진을 다른 사진으로 바꾸기`}
            disabled={locked}
            onClick={onReplace}
          >
            {replacing ? '바꾸는 중…' : '다른 사진으로 바꾸기'}
          </button>
          <button type="button" className={styles.tool} onClick={onRemove} disabled={locked}>
            빼기
          </button>
        </div>
      )}
    </>
  )
}

/** 사진 설명 (40자, 자동 저장) */
function CaptionInput({ photo, n }: { photo: Photo; n: number }) {
  const queryClient = useQueryClient()
  const draftKey = `tn-draft:caption:${photo.id}`
  const [caption, setCaption] = useState(() => readDraft<string>(draftKey) ?? photo.caption ?? '')
  const { status, retry } = useAutosave({
    draftKey,
    value: caption.trim(),
    savedValue: photo.caption ?? '',
    save: async (value) => {
      await saveCaption(photo.id, value)
      queryClient.setQueriesData<DayDetail | null>(
        { queryKey: ['trips', photo.trip_id, 'day'] },
        (old) =>
          old
            ? {
                ...old,
                photos: old.photos.map((p) =>
                  p.id === photo.id ? { ...p, caption: value || null } : p,
                ),
              }
            : old,
      )
    },
  })
  return (
    <div className={styles.cap}>
      <input
        className={styles.capInput}
        aria-label={`${n}번째 사진 설명`}
        placeholder="사진 설명"
        maxLength={CAPTION_MAX}
        value={caption}
        onChange={(e) => setCaption(e.target.value)}
      />
      {status === 'error' && <SaveStatusText status={status} onRetry={retry} />}
    </div>
  )
}

/** 사진 빼기 확인 */
function RemoveConfirm({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  return (
    <ConfirmDialog
      open
      title="이 사진을 뺄까요?"
      confirmLabel="빼기"
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      <p>사진 파일과 설명이 지워지고 되돌릴 수 없어요.</p>
    </ConfirmDialog>
  )
}
