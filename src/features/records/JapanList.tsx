import ui from '../../components/ui.module.css'
import { Icon } from '../../components/icons/Icon'
import type { AtlasRegion } from './atlasGeo'
import { JAPAN_AREAS, matchesQuery, type JapanArea } from './japan'
import { compareVisitsDesc, regionSummary, type Visit } from './recordRules'
import styles from './RecordsPage.module.css'

/**
 * 일본 지역 목록: 지방 → 도도부현 → 도시로 묶어 보여 줍니다. 지방 바로가기를 고르면 그 지방만,
 * 찾는 말이 있으면 맞는 현·도시만 (한글 표기가 달라도, 로마자로도 찾음) 보여 줍니다.
 */
export function JapanList({
  regions,
  byRegion,
  area,
  query,
  onQuery,
  onPick,
  onImport,
}: {
  regions: AtlasRegion[]
  byRegion: Map<string, Visit[]>
  area: JapanArea | null
  query: string
  onQuery: (q: string) => void
  onPick: (code: string) => void
  onImport?: () => void
}) {
  const prefs = regions.filter((r) => !r.parent)
  const citiesOf = (pref: string) => regions.filter((r) => r.parent === pref)
  /** 현의 기록: 현에 남긴 기록과 그 현 도시들의 기록 (최근순) */
  const prefVisits = (pref: string) => {
    const list = [pref, ...citiesOf(pref).map((c) => c.code)].flatMap((c) => byRegion.get(c) ?? [])
    return list.length ? list.sort(compareVisitsDesc) : undefined
  }
  const q = query.trim()
  const hits = q ? regions.filter((r) => matchesQuery(q, r.name, r.en)) : []
  const prefName = (code: string) => prefs.find((p) => p.code === code)?.name

  return (
    <>
      {onImport && (
        <button type="button" className={ui.btnGhost} onClick={onImport}>
          <Icon name="shelf" size={18} />
          여행에서 불러오기
        </button>
      )}
      <h2 className={styles.sideTitle}>지역 목록</h2>
      <label className={ui.field}>
        <span className="sr-only">현·도시 이름 찾기</span>
        <input
          className={ui.input}
          type="search"
          placeholder="현·도시 이름 찾기 (예: 다카마쓰)"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
      </label>
      {q ? (
        hits.length === 0 ? (
          <p className={ui.hint}>찾는 현·도시가 없어요.</p>
        ) : (
          <ul className={styles.regionList}>
            {hits.map((r) => {
              const list = r.parent ? byRegion.get(r.code) : prefVisits(r.code)
              return (
                <li key={r.code}>
                  <button
                    type="button"
                    className={styles.regionBtn}
                    data-visited={!!list || undefined}
                    onClick={() => onPick(r.code)}
                  >
                    <b>{r.parent ? `${r.name} (${prefName(r.parent)})` : r.name}</b>
                    <small>{regionSummary(list)}</small>
                  </button>
                </li>
              )
            })}
          </ul>
        )
      ) : (
        JAPAN_AREAS.filter((a) => !area || a.key === area).map((a) => {
          const list = prefs
            .filter((p) => (a.prefs as readonly string[]).includes(p.code))
            .sort((x, y) => x.code.localeCompare(y.code))
          const done = list.filter((p) => prefVisits(p.code)).length
          return (
            // 전국일 때는 지방마다 접어 두어 목록이 길지 않게 하고, 지방을 고르면 펼쳐 둡니다
            <details key={`${a.key}-${area ?? ''}`} open={!!area} className={styles.areaGroup}>
              <summary className={styles.areaSummary}>
                <h3 className={styles.areaTitle}>
                  {a.label} <small>{`${list.length}곳 중 ${done}곳`}</small>
                </h3>
              </summary>
              <ul className={styles.prefList}>
                {list.map((p) => {
                  const pv = prefVisits(p.code)
                  const cities = citiesOf(p.code)
                  return (
                    <li key={p.code}>
                      <button
                        type="button"
                        className={styles.regionBtn}
                        data-visited={!!pv || undefined}
                        onClick={() => onPick(p.code)}
                      >
                        <b>{p.name}</b>
                        <small>{regionSummary(pv)}</small>
                      </button>
                      {cities.length > 0 && (
                        <ul className={styles.cityChips} aria-label={`${p.name}의 도시`}>
                          {cities.map((c) => {
                            const n = byRegion.get(c.code)?.length
                            return (
                              <li key={c.code}>
                                <button
                                  type="button"
                                  className={styles.cityChip}
                                  data-visited={!!n || undefined}
                                  onClick={() => onPick(c.code)}
                                >
                                  {c.name}
                                  {n ? <small>{n}번</small> : null}
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ul>
            </details>
          )
        })
      )}
    </>
  )
}
