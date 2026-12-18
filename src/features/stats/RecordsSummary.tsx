import { useId } from 'react'
import { Link } from 'react-router'
import { Icon } from '../../components/icons/Icon'
import { useAtlas, useVisits } from '../records/api'
import { ATLASES, atlasVisits, visitedCounts, type AtlasName } from '../records/recordRules'
import styles from './RecordsSummary.module.css'

/**
 * 통계 맨 위 (세계 → 우리나라 → 서울 → 일본 순서). 세계 단위는 문장이 짧도록 "나라"로 씁니다.
 * 일본은 일본 지도에 기록이 있을 때만 보입니다.
 */
const ORDER: { atlas: AtlasName; unit: string }[] = [
  { atlas: 'world', unit: '나라' },
  { atlas: 'korea', unit: '시·군' },
  { atlas: 'seoul', unit: '구' },
  { atlas: 'japan', unit: '도도부현' },
]

/**
 * 통계의 여행기록 요약: "세계 n개 나라 · 우리나라 n개 시·군 · 서울 n개 구"와 다녀온 나라를 칠한 작은 세계 지도.
 * 수는 여행기록 화면과 같이 기록으로 셉니다(올려 세기 포함). 지도는 그림일 뿐이고 수는 글자로 읽습니다.
 */
export function RecordsSummary() {
  const id = useId()
  const visits = useVisits()
  const world = useAtlas('world')

  if (visits.isError) {
    return (
      <section className={styles.card} aria-labelledby={id}>
        <h2 id={id} className={styles.title}>
          다녀온 곳
        </h2>
        <p className={styles.sub}>여행기록을 불러오지 못했어요.</p>
      </section>
    )
  }

  const list = visits.data ?? []
  const counts = visitedCounts(list)
  const order = ORDER.filter((o) => o.atlas !== 'japan' || counts.japan > 0)
  const visitedCountries = atlasVisits('world', list)
  const none = visits.isSuccess && list.length === 0
  const sentence = order
    .map(({ atlas, unit }) => `${ATLASES[atlas].label} ${counts[atlas]}개 ${unit}`)
    .join(' · ')

  return (
    <section className={styles.card} aria-labelledby={id} aria-busy={visits.isPending}>
      <div className={styles.text}>
        <h2 id={id} className={styles.title}>
          <Icon name="records" size={22} />
          다녀온 곳
        </h2>
        {visits.isPending ? (
          <p className={styles.sub} role="status">
            여행기록을 세는 중…
          </p>
        ) : (
          <>
            {/* 큰 숫자 세 덩어리를 화면 낭독기는 한 문장으로 읽습니다 */}
            <p className="sr-only">{sentence}</p>
            <ul className={styles.counts} aria-hidden="true">
              {order.map(({ atlas, unit }) => {
                const a = ATLASES[atlas]
                const n = counts[atlas]
                return (
                  <li key={atlas}>
                    <span className={styles.label}>{a.label}</span>
                    <span className={`${styles.big} num`}>{n.toLocaleString('ko-KR')}</span>
                    <span className={styles.unit}>개 {unit}</span>
                    <span className={styles.meter}>
                      <span style={{ width: `${Math.min(100, (n / a.total) * 100)}%` }} />
                    </span>
                    <span className={`${styles.of} num`}>
                      {a.total}개 중 {Math.round((n / a.total) * 100)}%
                    </span>
                  </li>
                )
              })}
            </ul>
            {none ? (
              <p className={styles.sub}>
                여행기록 지도에 다녀온 곳을 남기면 여기에 모여요.{' '}
                <Link to="/records" className={styles.link}>
                  여행기록 남기러 가기
                </Link>
              </p>
            ) : (
              <Link to="/records/world" className={styles.link}>
                여행기록 지도 보기
              </Link>
            )}
          </>
        )}
      </div>
      <figure className={styles.mapBox}>
        {world.data && (
          <svg
            className={styles.map}
            viewBox={`0 0 ${world.data.width} ${world.data.height}`}
            role="img"
            aria-label={`다녀온 나라 ${counts.world}곳을 칠한 세계 지도`}
          >
            {world.data.regions.map((r) => (
              <path key={r.code} d={r.d} data-visited={visitedCountries.has(r.code) || undefined} />
            ))}
          </svg>
        )}
      </figure>
    </section>
  )
}
