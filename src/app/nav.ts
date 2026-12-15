import type { IconName } from '../components/icons/iconPaths'

/** 여행 안의 화면 (주소 /trips/:id/<section>) */
export type TripSection = 'days' | 'map' | 'expenses' | 'checklist' | 'plans'

export interface NavItem {
  label: string
  icon: IconName
  to: string
  /** 여행 안 화면이면 해당 구역. 현재 여행 규칙으로 여행을 정합니다 (구현 계획 4.3). */
  section?: TripSection
}

/** "현재 여행"의 구역으로 가는 주소. 날짜별 쪽은 /today가 오늘 쪽을 엽니다. */
export function currentTripPath(section: TripSection): string {
  return section === 'days' ? '/today' : `/current/${section}`
}

// 사이드바 메뉴 9개 (DESIGN.md 3.1). 여행기록은 모든 여행을 아우르는 화면이라 현재 여행을 따르지 않음
export const SIDE_NAV: NavItem[] = [
  { label: '책장', icon: 'shelf', to: '/' },
  { label: '날짜별 쪽', icon: 'day', to: currentTripPath('days'), section: 'days' },
  { label: '지도', icon: 'map', to: currentTripPath('map'), section: 'map' },
  { label: '여행기록', icon: 'records', to: '/records' },
  { label: '경비', icon: 'money', to: currentTripPath('expenses'), section: 'expenses' },
  { label: '준비물', icon: 'check', to: currentTripPath('checklist'), section: 'checklist' },
  { label: '일정', icon: 'plan', to: currentTripPath('plans'), section: 'plans' },
  { label: '통계', icon: 'stats', to: '/stats' },
  { label: '검색', icon: 'search', to: '/search' },
]

// 하단 탭 바 (DESIGN.md 4.11): 책장, 오늘 쪽, + (쓰기), 지도, 통계
export const TAB_NAV: (NavItem | 'write')[] = [
  { label: '책장', icon: 'shelf', to: '/' },
  { label: '오늘 쪽', icon: 'day', to: currentTripPath('days'), section: 'days' },
  'write',
  { label: '지도', icon: 'map', to: currentTripPath('map'), section: 'map' },
  { label: '통계', icon: 'stats', to: '/stats' },
]

/**
 * 하단 탭 바 가운데 "+"가 할 일. 보통은 오늘의 쪽 쓰기이고,
 * 경비 화면에서는 지출 빠르게 적기입니다 (PRD 5.3: 경비 탭 → "+" → 금액·분류).
 */
export function writeAction(pathname: string): { to: string; label: string; replace: boolean } {
  const m = pathname.match(/^\/trips\/([^/]+)\/expenses\/?$/)
  if (m) return { to: `/trips/${m[1]}/expenses?add=1`, label: '지출 빠르게 적기', replace: true }
  return { to: currentTripPath('days'), label: '오늘의 쪽 쓰기', replace: false }
}

/** 메뉴가 지금 화면을 가리키는지 판단합니다. */
export function isNavActive(item: NavItem, pathname: string): boolean {
  if (item.section) {
    if (pathname === item.to) return true
    const m = pathname.match(/^\/trips\/[^/]+\/([^/]+)/)
    return m?.[1] === item.section
  }
  if (item.to === '/') return pathname === '/'
  return pathname === item.to || pathname.startsWith(item.to + '/')
}
