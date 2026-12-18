import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import ui from '../../components/ui.module.css'
import { BookCover } from '../../components/BookCover'
import { Icon } from '../../components/icons/Icon'
import { PageHeader } from '../../components/PageHeader'
import { LoadError } from '../../components/LoadError'
import { periodLabel, today } from '../../lib/dates'
import { useSignedUrls } from '../days/api'
import { useBackupInfo, useDisplayName } from '../settings/api'
import { backupReminder, backupReminderText } from '../settings/backup'
import { useShelf } from '../trips/api'
import {
  SORT_LABELS,
  applyFilter,
  filterLabel,
  filterOptions,
  sameFilter,
  sortTrips,
  type ShelfFilter,
  type ShelfSort,
} from './shelf'
import styles from './BookshelfPage.module.css'

/** 책장 (/) — 요약 수치, 필터·정렬, 여행 표지 목록 (PRD F-02, DESIGN.md 4.10) */
export function BookshelfPage() {
  const shelf = useShelf()
  // 표시 이름이 있으면 "○○의 책장" (설정에서 정함)
  const name = useDisplayName().data
  const title = name ? `${name}의 책장` : '내 책장'
  const backup = useBackupInfo().data
  const [filter, setFilter] = useState<ShelfFilter>({ kind: 'all' })
  const [sort, setSort] = useState<ShelfSort>('recent')
  const coverPaths = useMemo(
    () => (shelf.data ?? []).flatMap((t) => (t.cover_photo_path ? [t.cover_photo_path] : [])),
    [shelf.data],
  )
  const coverUrls = useSignedUrls(coverPaths).data ?? {}

  if (shelf.isPending) {
    return (
      <>
        <PageHeader crumb="여행 수첩" title={title} />
        <p role="status">책장을 불러오는 중…</p>
      </>
    )
  }
  if (shelf.isError) {
    return (
      <>
        <PageHeader crumb="여행 수첩" title={title} />
        <LoadError message="책장을 불러오지 못했어요." onRetry={() => shelf.refetch()} />
      </>
    )
  }

  const trips = shelf.data
  if (trips.length === 0) {
    return (
      <>
        <PageHeader crumb="여행 수첩" title={title} />
        <section className={styles.empty}>
          <p className={styles.emptyTitle}>아직 책장이 비어 있어요</p>
          <p>여행 제목과 기간만 정하면 날짜별 쪽이 준비됩니다.</p>
          <Link to="/trips/new" className={styles.emptyButton}>
            <Icon name="plus" />첫 여행 수첩 만들기
          </Link>
        </section>
      </>
    )
  }

  const year = today().slice(0, 4)
  const stats = [
    ['올해 여행', trips.filter((t) => t.start_date.startsWith(year)).length, '번'],
    ['여행 일수', trips.reduce((n, t) => n + t.dayCount, 0), '일'],
    ['기록한 쪽', trips.reduce((n, t) => n + t.recordedDays, 0), '쪽'],
    ['고른 사진', trips.reduce((n, t) => n + t.photoCount, 0), '장'],
  ] as const
  const options = filterOptions(trips)
  // 고른 태그가 더는 없으면(여행을 지웠거나 태그를 뺐으면) 전체를 보여 줍니다
  const current = options.some((o) => sameFilter(o, filter)) ? filter : options[0]
  const visible = sortTrips(applyFilter(trips, current), sort)
  const reminder = backup ? backupReminder(backup) : null

  return (
    <>
      <PageHeader crumb="여행 수첩" title={title} />
      {reminder && (
        <p className={`${ui.notice} ${styles.backup}`} role="status">
          <strong>백업 안내</strong> {backupReminderText(reminder)} 기록을 잃지 않도록 JSON 파일로
          내려받아 두세요. <Link to="/settings#export-heading">설정에서 내려받기</Link>
        </p>
      )}
      <dl className={styles.stats}>
        {stats.map(([label, value, unit]) => (
          <div key={label} className={styles.stat}>
            <dt>{label}</dt>
            <dd className="num">
              {value.toLocaleString('ko-KR')}
              {unit}
            </dd>
          </div>
        ))}
      </dl>

      <div className={styles.toolbar}>
        <div className={styles.filters} role="group" aria-label="필터">
          {options.map((o) => (
            <button
              key={`${o.kind}-${filterLabel(o)}`}
              type="button"
              className={styles.filter}
              aria-pressed={sameFilter(o, current)}
              onClick={() => setFilter(o)}
            >
              {filterLabel(o)}
            </button>
          ))}
        </div>
        <label className={styles.sort}>
          <span className="sr-only">정렬</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as ShelfSort)}>
            {Object.entries(SORT_LABELS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ul className={styles.shelf} aria-label="여행 수첩 목록">
        {visible.map((t, i) => {
          const period = periodLabel(t.start_date, t.end_date)
          return (
            <li key={t.id}>
              <Link to={`/trips/${t.id}`} className={styles.book}>
                <BookCover
                  title={t.title}
                  period={period}
                  startDate={t.start_date}
                  code={t.code}
                  destination={t.destination}
                  coverColor={t.cover_color}
                  photoUrl={t.cover_photo_path ? coverUrls[t.cover_photo_path] : null}
                  coverStamp={t.cover_stamp}
                  index={i}
                />
                {/* 표지 글자(그림)는 숨기고 이 문장으로 읽습니다. aria-label을 쓰면 보이는 글자와 이름이 어긋납니다 */}
                <span className="sr-only">
                  {`${t.title}, ${period}, ${t.dayCount}쪽 중 ${t.recordedDays}쪽 기록, 사진 ${t.photoCount}장`}
                </span>
                <span className={styles.meta} aria-hidden="true">
                  {t.recordedDays}/{t.dayCount}쪽 · 사진 {t.photoCount}장
                </span>
              </Link>
            </li>
          )
        })}
        <li>
          <Link to="/trips/new" className={styles.newBook}>
            <Icon name="plus" size={28} strokeWidth={2} />
            <span>새 여행 수첩</span>
          </Link>
        </li>
      </ul>
    </>
  )
}
