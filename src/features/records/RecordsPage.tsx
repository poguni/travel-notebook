import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, NavLink, useNavigate, useParams, useSearchParams } from 'react-router'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Icon } from '../../components/icons/Icon'
import { LoadError } from '../../components/LoadError'
import { PageHeader } from '../../components/PageHeader'
import ui from '../../components/ui.module.css'
import { DEFAULT_PHOTO_QUALITY, PhotoError } from '../../lib/photo'
import { useAuth } from '../auth/AuthContext'
import { useSignedUrls } from '../days/api'
import { photoQualityQuery } from '../settings/api'
import { useShelf } from '../trips/api'
import {
  createVisit,
  deleteVisit,
  recordKeys,
  saveAtlasFill,
  saveAtlasMark,
  updateVisit,
  useAtlas,
  useAtlasFill,
  useAtlasMark,
  useVisits,
  type PhotoChange,
  type VisitInput,
} from './api'
import { AtlasMap } from './AtlasMap'
import { ImportPanel } from './ImportPanel'
import { JapanList } from './JapanList'
import { JAPAN_AREAS, type JapanArea } from './japan'
import { SaveMapButton } from './SaveMapButton'
import { YearBar } from './YearBar'
import { unionBounds, type AtlasRegion } from './atlasGeo'
import {
  ATLASES,
  atlasVisits,
  DEFAULT_FILL,
  DEFAULT_MARK,
  FILL_COLORS,
  fillColorOf,
  isFillColor,
  MARKS,
  isAtlasName,
  linkedAtlas,
  orderRegions,
  parseYear,
  progressText,
  regionSummary,
  stickerOf,
  STICKERS,
  visitDateText,
  visitYears,
  visitedCount as countVisited,
  type AtlasName,
  type FillColor,
  type Mark,
  type Visit,
} from './recordRules'
import { VisitForm } from './VisitForm'
import styles from './RecordsPage.module.css'

const header = <PageHeader crumb="여행 수첩" title="여행기록" />

/** 여행기록 (PRD F-20, DESIGN.md 4.9.6): 다녀온 곳을 그림 지도에 모아 봅니다. */
export function RecordsPage() {
  const { atlas } = useParams()
  if (!isAtlasName(atlas)) return <Navigate to="/records/seoul" replace />
  return <AtlasView key={atlas} atlas={atlas} />
}

function AtlasView({ atlas }: { atlas: AtlasName }) {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const shape = useAtlas(atlas)
  const visits = useVisits()
  const mark = useAtlasMark()
  const fill = useAtlasFill()
  const shelf = useShelf()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const selected = params.get('region')
  /** 여행에서 불러오기 칸 (?import=여행 id 또는 'new'로 열림) */
  const importing = params.get('import')
  /** 연도별 보기에서 고른 해 (?year=, 없으면 전체). 지도 탭을 바꿔도 이어집니다 */
  const year = parseYear(params.get('year'))
  /** 여행 표지에서 들어온 여행 (?trip=여행 id): 그 여행의 기록만 봅니다 */
  const tripId = params.get('trip')
  /** 지도 탭·지역을 오가도 이어 가는 주소 값 */
  const keep: Record<string, string> = {}
  if (tripId) keep.trip = tripId
  if (year != null) keep.year = String(year)
  const keepQuery = Object.keys(keep).length ? `?${new URLSearchParams(keep)}` : ''
  const [query, setQuery] = useState('')
  /** 일본 지도의 지방 바로가기 (null은 전국) */
  const [area, setArea] = useState<JapanArea | null>(null)
  /** 열린 양식: 'new'는 새 기록, 그 밖에는 고치는 기록 id */
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<Visit | null>(null)
  const panelRef = useRef<HTMLElement>(null)
  const mapCardRef = useRef<HTMLDivElement>(null)

  const mine = useMemo(
    () => (visits.data ?? []).filter((v) => v.atlas === atlas),
    [visits.data, atlas],
  )
  /** 지역 칸에는 해와 상관없이 그 지역의 기록을 모두 보여 줍니다 (고치고 더하는 곳) */
  const allByRegion = useMemo(() => atlasVisits(atlas, visits.data ?? []), [visits.data, atlas])
  /** 여행 하나를 고르면 그 여행의 기록만 */
  const scoped = useMemo(
    () => (tripId ? (visits.data ?? []).filter((v) => v.trip_id === tripId) : (visits.data ?? [])),
    [visits.data, tripId],
  )
  /** 지도·지역 목록·셈에는 고른 여행·해의 기록만 */
  const byRegion = useMemo(
    () => atlasVisits(atlas, year == null ? scoped : scoped.filter((v) => v.year === year)),
    [scoped, atlas, year],
  )
  const years = useMemo(() => visitYears(atlas, scoped), [scoped, atlas])
  const regions = shape.data?.regions ?? []
  const region = regions.find((r) => r.code === selected) ?? null
  const regionVisits = (region && allByRegion.get(region.code)) || []
  const thumbs = regionVisits.flatMap((v) => (v.thumb_path ? [v.thumb_path] : []))
  const urls = useSignedUrls(thumbs)
  const trips = shelf.data ?? []
  const tripTitle = tripId ? trips.find((t) => t.id === tripId)?.title : undefined
  const currentMark = mark.data ?? DEFAULT_MARK
  const currentFill = fill.data ?? DEFAULT_FILL

  if (shape.isError || visits.isError)
    return (
      <>
        {header}
        <LoadError
          message="여행기록을 불러오지 못했어요."
          onRetry={() => {
            void shape.refetch()
            void visits.refetch()
          }}
        />
      </>
    )
  if (!shape.data || !visits.data)
    return (
      <>
        {header}
        <p role="status">지도를 펼치는 중…</p>
      </>
    )

  // 우리나라 지도의 '서울'은 서울 지도에서 구 단위로 기록합니다
  const linked = selected ? linkedAtlas(atlas, selected) : null
  if (linked) return <Navigate to={`/records/${linked}${keepQuery}`} replace />

  function select(code: string | null) {
    const to = code ? linkedAtlas(atlas, code) : null
    if (to) return void navigate(`/records/${to}${keepQuery}`)
    setEditing(null)
    setError(null)
    setStatus('')
    setParams(withKeep(code ? { region: code } : {}), { replace: true })
    if (code) requestAnimationFrame(() => panelRef.current?.focus())
  }

  /** 주소 값을 바꿀 때 고른 여행·해는 그대로 둡니다 */
  function withKeep(next: Record<string, string>): Record<string, string> {
    return { ...next, ...keep }
  }

  function leaveTrip() {
    const p = new URLSearchParams(params)
    p.delete('trip')
    setParams(p, { replace: true })
  }

  function pickYear(next: number | null) {
    const p = new URLSearchParams(params)
    if (next == null) p.delete('year')
    else p.set('year', String(next))
    setParams(p, { replace: true })
  }

  function openImport(open: boolean) {
    setError(null)
    setStatus('')
    setParams(withKeep(open ? { import: 'new' } : {}), { replace: true })
    requestAnimationFrame(() => panelRef.current?.focus())
  }

  async function pickMark(next: Mark) {
    if (!user || next === currentMark) return
    queryClient.setQueryData(recordKeys.mark, next)
    try {
      await saveAtlasMark(user.id, next)
    } catch {
      queryClient.setQueryData(recordKeys.mark, currentMark)
      setError('표시 방식을 저장하지 못했어요. 인터넷 연결을 확인해 주세요.')
    }
  }

  async function pickFill(next: FillColor) {
    if (!user || next === currentFill) return
    queryClient.setQueryData(recordKeys.fill, next)
    try {
      await saveAtlasFill(user.id, next)
    } catch {
      queryClient.setQueryData(recordKeys.fill, currentFill)
      setError('색칠 색을 저장하지 못했어요. 인터넷 연결을 확인해 주세요.')
    }
  }

  async function save(input: VisitInput, photo: PhotoChange) {
    if (!user) return
    const target = mine.find((v) => v.id === editing)
    setBusy(true)
    setError(null)
    try {
      const quality = await queryClient
        .ensureQueryData(photoQualityQuery)
        .catch(() => DEFAULT_PHOTO_QUALITY)
      if (target) await updateVisit(user.id, target, input, photo, quality)
      else await createVisit(user.id, input, photo, quality)
      await queryClient.invalidateQueries({ queryKey: recordKeys.visits })
      setEditing(null)
      setStatus(`${region?.name} 기록을 저장했어요.`)
    } catch (e) {
      setError(
        e instanceof PhotoError
          ? e.message
          : '기록을 저장하지 못했어요. 인터넷 연결을 확인하고 다시 저장해 주세요.',
      )
    } finally {
      setBusy(false)
    }
  }

  async function remove(visit: Visit) {
    setBusy(true)
    setError(null)
    try {
      await deleteVisit(visit)
      await queryClient.invalidateQueries({ queryKey: recordKeys.visits })
      setConfirm(null)
      setEditing(null)
      setStatus(`${region?.name} 기록을 지웠어요.`)
    } catch {
      setError('기록을 지우지 못했어요. 다시 시도해 주세요.')
      setConfirm(null)
    } finally {
      setBusy(false)
    }
  }

  const visitedCount = countVisited(atlas, byRegion)
  const areaPrefs = JAPAN_AREAS.find((a) => a.key === area)?.prefs as readonly string[] | undefined
  const focus = areaPrefs
    ? unionBounds(regions.filter((r) => areaPrefs.includes(r.code)).flatMap((r) => r.bounds ?? []))
    : null
  // 지역 칸: 현이면 그 현의 도시들, 도시면 속한 현으로 오갑니다 (일본 지도)
  const parentRegion = region?.parent ? regions.find((r) => r.code === region.parent) : undefined
  const cityLinks = region
    ? regions
        .filter((r) => r.parent === region.code)
        .map((r) => ({ code: r.code, name: r.name, count: allByRegion.get(r.code)?.length ?? 0 }))
    : []
  const progress = progressText(atlas, visitedCount, year)
  const editingVisit = mine.find((v) => v.id === editing) ?? null

  return (
    <>
      {header}
      <nav className={styles.tabs} aria-label="지도 고르기">
        {(Object.keys(ATLASES) as AtlasName[]).map((name) => (
          <NavLink key={name} to={`/records/${name}${keepQuery}`} className={styles.tab}>
            {ATLASES[name].label}
          </NavLink>
        ))}
      </nav>
      <div className={styles.toolbar}>
        <p className={styles.progress} aria-live="polite">
          {progress}
        </p>
        <div className={styles.markPicker} role="group" aria-label="표시 방식">
          {MARKS.map((m) => (
            <button
              key={m.value}
              type="button"
              className={styles.markBtn}
              aria-pressed={currentMark === m.value}
              disabled={mark.isPending}
              onClick={() => void pickMark(m.value)}
            >
              <Icon name={m.icon} size={18} />
              {m.label}
            </button>
          ))}
        </div>
      </div>
      {tripId && (
        <div className={styles.tripBanner}>
          <p>
            <Icon name="shelf" size={18} />
            <span>
              <b>{tripTitle ?? '이 여행'}</b>의 기록만 보는 중
            </span>
          </p>
          <div className={styles.tripBannerActions}>
            {tripTitle && (
              <Link to={`/trips/${tripId}`} className={ui.btnGhost}>
                수첩 펼치기
              </Link>
            )}
            <button type="button" className={ui.btnGhost} onClick={leaveTrip}>
              모든 기록 보기
            </button>
          </div>
        </div>
      )}
      {years.length > 0 && <YearBar years={years} year={year} onPick={pickYear} />}
      {atlas === 'japan' && (
        <div className={styles.areaBar} role="group" aria-label="지방 바로가기">
          {[null, ...JAPAN_AREAS.map((a) => a.key)].map((key) => (
            <button
              key={key ?? 'all'}
              type="button"
              className={styles.yearBtn}
              aria-pressed={area === key}
              onClick={() => setArea(key)}
            >
              {key ? JAPAN_AREAS.find((a) => a.key === key)!.label : '전국'}
            </button>
          ))}
        </div>
      )}
      {currentMark === 'fill' && (
        // 색칠을 고르면 색상표를 보여 줍니다. 마우스로 쓰는 넓은 화면에서는 칸을 작게 (DESIGN.md 4.9.6)
        <fieldset className={styles.colors} disabled={fill.isPending} data-compact-targets="">
          <legend className={styles.colorsLegend}>색칠 색</legend>
          {FILL_COLORS.map((c) => (
            <label key={c.value} className={styles.swatch} title={c.label}>
              <input
                type="radio"
                className="sr-only"
                name="atlas-fill"
                value={c.value}
                checked={currentFill === c.value}
                onChange={() => void pickFill(c.value)}
              />
              <span
                className={styles.chip}
                data-theme-color={c.color ? undefined : ''}
                style={{ background: fillColorOf(c.value) }}
              />
              <span className="sr-only">{c.label}</span>
            </label>
          ))}
        </fieldset>
      )}

      <div className={styles.layout}>
        <div ref={mapCardRef} className={styles.mapCard}>
          <AtlasMap
            key={area ?? 'all'}
            focus={focus}
            shape={shape.data}
            byRegion={byRegion}
            mark={currentMark}
            fill={currentFill}
            selected={selected}
            label={`${ATLASES[atlas].label} 지도: ${progress}`}
            zoomable={atlas !== 'seoul'}
            labels={atlas === 'seoul' ? 'all' : 'visited'}
            onSelect={(code) => select(code)}
          />
          {visitedCount === 0 && (
            <p className={styles.empty}>
              {tripId
                ? `이 여행${year == null ? '' : `의 ${year}년`}에는 이 지도에 남긴 기록이 없어요.`
                : year == null
                  ? '아직 다녀온 곳을 적지 않았어요. 지도에서 지역을 눌러 보세요.'
                  : `${year}년에 이 지도에 남긴 기록이 없어요.`}
            </p>
          )}
          <SaveMapButton atlas={atlas} year={year} boxRef={mapCardRef} />
        </div>

        <section
          ref={panelRef}
          tabIndex={-1}
          className={styles.side}
          aria-label={
            region ? `${region.name} 기록` : importing ? '여행에서 불러오기' : '지역 목록'
          }
        >
          {status && (
            <p className={ui.notice} role="status">
              {status}
            </p>
          )}
          {error && (
            <p className={ui.alert} role="alert">
              {error}
            </p>
          )}
          {region ? (
            <RegionPanel
              region={region}
              visits={regionVisits}
              urls={urls.data ?? {}}
              tripTitle={(id) => trips.find((t) => t.id === id)?.title}
              parentRegion={parentRegion}
              cityLinks={cityLinks}
              onPick={(code) => select(code)}
              onBack={() => select(null)}
              onAdd={() => {
                setStatus('')
                setEditing('new')
              }}
              onEdit={(v) => {
                setStatus('')
                setEditing(v.id)
              }}
              form={
                editing && (
                  <VisitForm
                    key={editing}
                    atlas={atlas}
                    regionCode={region.code}
                    regionName={region.name}
                    visit={editingVisit}
                    photoUrl={
                      editingVisit?.thumb_path ? urls.data?.[editingVisit.thumb_path] : undefined
                    }
                    trips={trips}
                    busy={busy}
                    onSave={(input, photo) => void save(input, photo)}
                    onCancel={() => setEditing(null)}
                    onDelete={() => editingVisit && setConfirm(editingVisit)}
                  />
                )
              }
            />
          ) : importing ? (
            <ImportPanel
              trips={trips}
              visits={visits.data}
              initialTrip={importing}
              onDone={(message) => {
                openImport(false)
                setStatus(message)
              }}
              onClose={() => openImport(false)}
            />
          ) : atlas === 'japan' ? (
            <JapanList
              onImport={trips.length > 0 ? () => openImport(true) : undefined}
              regions={regions}
              byRegion={byRegion}
              area={area}
              query={query}
              onQuery={setQuery}
              onPick={(code) => select(code)}
            />
          ) : (
            <RegionList
              onImport={trips.length > 0 ? () => openImport(true) : undefined}
              regions={orderRegions(regions, byRegion, query)}
              byRegion={byRegion}
              query={query}
              onQuery={setQuery}
              onPick={(code) => select(code)}
            />
          )}
        </section>
      </div>

      {atlas === 'japan' ? (
        <p className={styles.source}>
          지도 경계:{' '}
          <a href="https://www.naturalearthdata.com" target="_blank" rel="noreferrer">
            Natural Earth
          </a>{' '}
          1:10m 도도부현 경계(퍼블릭 도메인). 도시는 점으로만 그렸어요(경계 아님).
        </p>
      ) : atlas === 'world' ? (
        <p className={styles.source}>
          지도 경계:{' '}
          <a href="https://www.naturalearthdata.com" target="_blank" rel="noreferrer">
            Natural Earth
          </a>{' '}
          대한민국 관점 지도(퍼블릭 도메인). 분쟁 지역의 경계는 대한민국 정부 관점을 따랐어요.
        </p>
      ) : (
        <p className={styles.source}>
          지도 경계: 통계청 SGIS 행정동 경계(공공누리 제1유형)를 가공한{' '}
          <a href="https://github.com/vuski/admdongkor" target="_blank" rel="noreferrer">
            vuski/admdongkor
          </a>{' '}
          (CC BY 4.0)
        </p>
      )}

      <ConfirmDialog
        open={!!confirm}
        title="이 기록을 지울까요?"
        confirmLabel="지우기"
        busy={busy}
        onConfirm={() => confirm && void remove(confirm)}
        onCancel={() => setConfirm(null)}
      >
        <p>
          {region?.name} · {confirm && visitDateText(confirm)} 기록과 사진을 지워요. 되돌릴 수
          없어요.
        </p>
      </ConfirmDialog>
    </>
  )
}

function RegionList({
  regions,
  byRegion,
  query,
  onQuery,
  onPick,
  onImport,
}: {
  regions: AtlasRegion[]
  byRegion: Map<string, Visit[]>
  query: string
  onQuery: (q: string) => void
  onPick: (code: string) => void
  /** 여행에서 불러오기 (여행이 하나도 없으면 단추를 숨김) */
  onImport?: () => void
}) {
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
        <span className="sr-only">지역 이름 찾기</span>
        <input
          className={ui.input}
          type="search"
          placeholder="지역 이름 찾기"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
      </label>
      {regions.length === 0 ? (
        <p className={ui.hint}>찾는 지역이 없어요.</p>
      ) : (
        <ul className={styles.regionList}>
          {regions.map((r) => {
            const list = byRegion.get(r.code)
            return (
              <li key={r.code}>
                <button
                  type="button"
                  className={styles.regionBtn}
                  data-visited={!!list || undefined}
                  onClick={() => onPick(r.code)}
                >
                  <b>{r.name}</b>
                  <small>{regionSummary(list)}</small>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

function RegionPanel({
  region,
  visits,
  urls,
  tripTitle,
  parentRegion,
  cityLinks,
  onPick,
  onBack,
  onAdd,
  onEdit,
  form,
}: {
  region: AtlasRegion
  visits: Visit[]
  urls: Record<string, string>
  tripTitle: (id: string) => string | undefined
  /** 도시면 속한 현 (일본 지도) */
  parentRegion?: AtlasRegion
  /** 현이면 그 현의 도시들과 기록 수 (일본 지도) */
  cityLinks: { code: string; name: string; count: number }[]
  onPick: (code: string) => void
  onBack: () => void
  onAdd: () => void
  onEdit: (v: Visit) => void
  form: ReactNode
}) {
  return (
    <>
      <button type="button" className={styles.back} onClick={onBack}>
        <Icon name="chevronLeft" size={18} />
        지역 목록
      </button>
      <h2 className={styles.sideTitle}>{region.name}</h2>
      <p className={ui.hint}>{regionSummary(visits)}</p>
      {parentRegion && (
        <button type="button" className={styles.cityChip} onClick={() => onPick(parentRegion.code)}>
          {parentRegion.name} 보기
        </button>
      )}
      {cityLinks.length > 0 && (
        <div className={styles.related}>
          <h3>{region.name}의 도시</h3>
          <ul className={styles.cityChips} aria-label={`${region.name}의 도시`}>
            {cityLinks.map((c) => (
              <li key={c.code}>
                <button
                  type="button"
                  className={styles.cityChip}
                  data-visited={c.count > 0 || undefined}
                  onClick={() => onPick(c.code)}
                >
                  {c.name}
                  {c.count > 0 && <small>{c.count}번</small>}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {visits.length > 0 && (
        <ul className={styles.visitList}>
          {visits.map((v) => {
            const title = v.trip_id ? tripTitle(v.trip_id) : undefined
            return (
              <li key={v.id} className={styles.visit}>
                {v.thumb_path && urls[v.thumb_path] ? (
                  <img className={styles.visitThumb} src={urls[v.thumb_path]} alt="" />
                ) : (
                  <span className={styles.visitIcon} aria-hidden="true">
                    <Icon name={stickerOf(v)} size={22} />
                  </span>
                )}
                <div className={styles.visitBody}>
                  <b className={styles.visitDate}>
                    {visitDateText(v)}
                    {isFillColor(v.fill_color) && (
                      <span
                        className={styles.visitColor}
                        style={{ background: fillColorOf(v.fill_color) }}
                        title={`색칠 색 ${FILL_COLORS.find((c) => c.value === v.fill_color)?.label}`}
                      >
                        <span className="sr-only">
                          색칠 색 {FILL_COLORS.find((c) => c.value === v.fill_color)?.label}
                        </span>
                      </span>
                    )}
                  </b>
                  {v.memo && <p>{v.memo}</p>}
                  {v.companions && <p className={ui.hint}>함께: {v.companions}</p>}
                  {v.trip_id && title && (
                    <Link to={`/trips/${v.trip_id}`} className={styles.tripLink}>
                      {title} 수첩 펼치기
                    </Link>
                  )}
                  {v.sticker && (
                    <span className="sr-only">
                      스티커 {STICKERS.find((s) => s.value === v.sticker)?.label}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  className={ui.btnGhost}
                  onClick={() => onEdit(v)}
                  aria-label={`${visitDateText(v)} 기록 고치기`}
                >
                  고치기
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {form ?? (
        <button type="button" className={ui.btnPrimary} onClick={onAdd}>
          <Icon name="plus" size={18} />
          기록 더하기
        </button>
      )}
    </>
  )
}
