import { useId, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { LoadError } from '../../components/LoadError'
import { PageHeader } from '../../components/PageHeader'
import ui from '../../components/ui.module.css'
import { shortDate, weekday } from '../../lib/dates'
import { josa } from '../../lib/josa'
import { useSearch } from './api'
import {
  groupHits,
  highlight,
  hitLink,
  normalizeQuery,
  QUERY_MAX,
  type SearchHit,
} from './searchRules'
import styles from './SearchPage.module.css'

/**
 * 검색 (PRD F-08): 여행 제목·여행지, 세 줄 기록, 장소 이름, 일정 제목을 한 번에 찾습니다.
 * 검색어는 주소(?q=)에 두어, 결과를 눌러 쪽을 본 뒤 뒤로 가면 같은 결과가 다시 보입니다.
 */
export function SearchPage() {
  const [params, setParams] = useSearchParams()
  const q = normalizeQuery(params.get('q'))

  return (
    <>
      <PageHeader crumb="여행 수첩" title="검색" />
      <div className={styles.wrap}>
        <SearchForm key={q} initial={q} onSearch={(next) => setParams(next ? { q: next } : {})} />
        {q && <Results q={q} />}
      </div>
    </>
  )
}

function SearchForm({ initial, onSearch }: { initial: string; onSearch: (q: string) => void }) {
  const [text, setText] = useState(initial)
  const inputId = useId()
  const hintId = useId()

  const submit = (e: FormEvent) => {
    e.preventDefault()
    onSearch(normalizeQuery(text))
  }

  return (
    <form className={styles.form} role="search" onSubmit={submit}>
      <label className={ui.label} htmlFor={inputId}>
        검색어
      </label>
      <div className={styles.row}>
        <input
          id={inputId}
          className={`${ui.input} ${styles.input}`}
          type="search"
          value={text}
          maxLength={QUERY_MAX}
          autoFocus={!initial}
          aria-describedby={hintId}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className={ui.btnPrimary}>
          찾기
        </button>
      </div>
      <p id={hintId} className={ui.hint}>
        여행 제목·여행지, 세 줄 기록, 장소 이름, 일정 제목에서 찾아요.
      </p>
    </form>
  )
}

function Results({ q }: { q: string }) {
  const search = useSearch(q)
  const baseId = useId()

  if (search.isError) {
    return <LoadError message="검색하지 못했어요." onRetry={() => void search.refetch()} />
  }

  const hits = search.data ?? []
  const groups = groupHits(hits)
  return (
    <>
      <p className={`${styles.status} num`} role="status">
        {search.isPending
          ? '찾는 중이에요…'
          : hits.length === 0
            ? `‘${q}’${josa(q, '과', '와')} 맞는 기록이 없어요.`
            : `‘${q}’${josa(q, '으로', '로')} ${hits.length}개를 찾았어요.`}
      </p>
      {groups.map((g) => {
        const headingId = `${baseId}-${g.kind}`
        return (
          <section key={g.kind} className={styles.card} aria-labelledby={headingId}>
            <h2 id={headingId} className={styles.kind}>
              {g.label} <span className={`${styles.count} num`}>{g.hits.length}</span>
            </h2>
            <ul className={styles.list}>
              {g.hits.map((h, i) => (
                <li key={i}>
                  <Link className={styles.hit} to={hitLink(h)}>
                    <span className={styles.snippet}>
                      {highlight(h.snippet, q).map((part, j) =>
                        part.match ? <mark key={j}>{part.text}</mark> : part.text,
                      )}
                    </span>
                    <span className={`${styles.meta} num`}>{metaLabel(h)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}

/** 결과 아래 작은 글씨: 어느 여행의 어느 날인지 */
function metaLabel(h: SearchHit): string {
  if (h.kind === 'trip' || !h.date) return '여행 표지'
  return `${h.trip_title} · ${shortDate(h.date)} (${weekday(h.date)})`
}
