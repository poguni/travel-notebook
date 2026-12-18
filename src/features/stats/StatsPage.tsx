import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../components/icons/Icon'
import { LoadError } from '../../components/LoadError'
import { PageHeader } from '../../components/PageHeader'
import { CategoryBar } from '../expenses/CategoryBar'
import { formatKrw } from '../expenses/expenseRules'
import type { Weather } from '../days/dayRules'
import { useVisits } from '../records/api'
import { visitedCounts } from '../records/recordRules'
import { RecordsSummary } from './RecordsSummary'
import { useStats } from './api'
import {
  barWidth,
  categoryParts,
  moodRows,
  topWeathers,
  weatherRows,
  type CountRow,
  type Stats,
} from './statsRules'
import styles from './StatsPage.module.css'

const header = <PageHeader crumb="여행 수첩" title="통계" />

/** 여행 통계 (PRD F-13): 여행기록 요약, 요약 수치, 연도별 여행, 경비 비율, 날씨·기분 분포 */
export function StatsPage() {
  const stats = useStats()
  // 다녀온 나라는 여행지 문구가 아니라 여행기록으로 셉니다 (같은 나라를 다르게 적어도 한 번)
  const visits = useVisits()

  if (stats.isPending) {
    return (
      <>
        {header}
        <p role="status">통계를 내는 중…</p>
      </>
    )
  }
  if (stats.isError) {
    return (
      <>
        {header}
        <LoadError message="통계를 불러오지 못했어요." onRetry={() => void stats.refetch()} />
      </>
    )
  }

  const s = stats.data
  if (s.trips === 0) {
    return (
      <>
        {header}
        <div className={styles.wrap}>
          <RecordsSummary />
          <section className={styles.card}>
            <p className={styles.emptyTitle}>아직 셀 여행이 없어요</p>
            <p>여행을 만들고 기록을 쓰면 그동안의 여행을 여기서 돌아볼 수 있어요.</p>
            <Link to="/" className={styles.more}>
              책장으로 가기
            </Link>
          </section>
        </div>
      </>
    )
  }

  const countries = visits.data ? visitedCounts(visits.data).world : null
  const tiles = [
    ['여행', s.trips, '번'],
    ['여행한 날', s.days, '일'],
    ['다녀온 나라', countries, '개'],
    ['방문 장소', s.places, '곳'],
    ['쓴 쪽', s.pages, '쪽'],
    ['사진', s.photos, '장'],
  ] as const

  return (
    <>
      {header}
      <div className={styles.wrap}>
        <RecordsSummary />
        <dl className={styles.tiles}>
          {tiles.map(([label, value, unit]) => (
            <div key={label} className={styles.tile}>
              <dt>{label}</dt>
              <dd className="num">
                {value === null ? '…' : `${value.toLocaleString('ko-KR')}${unit}`}
              </dd>
            </div>
          ))}
        </dl>
        {s.longest && (
          <p className={`${styles.note} num`}>
            가장 긴 여행은{' '}
            <Link to={`/trips/${s.longest.id}`} className={styles.inline}>
              {s.longest.title}
            </Link>{' '}
            ({s.longest.days}일)이에요.
          </p>
        )}

        <div className={styles.grid}>
          <YearCard s={s} />
          <MoneyCard s={s} />
          <WeatherMoodCard s={s} />
        </div>
      </div>
    </>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  const id = useId()
  return (
    <section className={styles.card} aria-labelledby={id}>
      <h2 id={id} className={styles.sec}>
        {title}
      </h2>
      {children}
    </section>
  )
}

/** 이름 · 막대 · 값 한 줄씩 (막대는 그림일 뿐, 값은 글자로 씀) */
function Bars({
  label,
  rows,
}: {
  label: string
  rows: { key: string; name: ReactNode; value: number; text: string }[]
}) {
  const max = Math.max(0, ...rows.map((r) => r.value))
  return (
    <ul className={styles.bars} aria-label={label}>
      {rows.map((r) => (
        <li key={r.key}>
          <span className={`${styles.barName} num`}>{r.name}</span>
          <span className={styles.bar} aria-hidden="true">
            <span style={{ width: barWidth(r.value, max) }} />
          </span>
          <span className={`${styles.barValue} num`}>{r.text}</span>
        </li>
      ))}
    </ul>
  )
}

function YearCard({ s }: { s: Stats }) {
  return (
    <Card title="연도별 여행">
      <Bars
        label="연도별 여행 횟수와 날 수"
        rows={s.by_year.map((y) => ({
          key: String(y.year),
          name: `${y.year}년`,
          value: y.trips,
          text: `${y.trips}번 · ${y.days}일`,
        }))}
      />
    </Card>
  )
}

function MoneyCard({ s }: { s: Stats }) {
  return (
    <Card title="경비">
      <div>
        <p className={styles.label}>모든 여행의 지출 (원화로 바꾼 값)</p>
        <p className={`${styles.money} num`}>{formatKrw(s.spent_krw)}</p>
      </div>
      {s.spent_krw === 0 ? (
        <p className={styles.sub}>아직 적은 지출이 없어요.</p>
      ) : (
        <>
          <h3 className={styles.h3}>분류별 비율</h3>
          <CategoryBar label="분류별 지출" parts={categoryParts(s)} format={formatKrw} />
          <h3 className={styles.h3}>여행별 지출</h3>
          <Bars
            label="여행별 지출"
            rows={s.by_trip.map((t) => ({
              key: t.id,
              name: (
                <Link to={`/trips/${t.id}/expenses`} className={styles.inline}>
                  {t.title}
                </Link>
              ),
              value: t.krw,
              text: formatKrw(t.krw),
            }))}
          />
        </>
      )}
    </Card>
  )
}

function WeatherMoodCard({ s }: { s: Stats }) {
  const top = topWeathers(s)
  const weathers = weatherRows(s)
  const moods = moodRows(s)
  const iconName = (r: CountRow) => (
    <>
      <Icon name={r.code as Weather} size={18} /> {r.label}
    </>
  )
  return (
    <Card title="날씨·기분">
      {top.length === 0 ? (
        <p className={styles.sub}>쪽에 날씨 도장을 찍으면 여기에 모여요.</p>
      ) : (
        <>
          <p className={`${styles.note} num`}>
            가장 많았던 날씨는 <strong>{top.map((r) => r.label).join(', ')}</strong> ({top[0].value}
            일)이에요.
          </p>
          <Bars
            label="날씨별 날 수"
            rows={weathers.map((r) => ({
              key: r.code,
              name: iconName(r),
              value: r.value,
              text: `${r.value}일`,
            }))}
          />
        </>
      )}
      <h3 className={styles.h3}>기분</h3>
      {moods.every((r) => r.value === 0) ? (
        <p className={styles.sub}>쪽에 기분 도장을 찍으면 여기에 모여요.</p>
      ) : (
        <Bars
          label="기분별 날 수"
          rows={moods.map((r) => ({
            key: r.code,
            name: (
              <>
                <Icon name={`mood${r.code}` as `mood${1 | 2 | 3 | 4 | 5}`} size={18} /> {r.label}
              </>
            ),
            value: r.value,
            text: `${r.value}일`,
          }))}
        />
      )}
    </Card>
  )
}
