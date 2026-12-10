import { MOODS, WEATHERS } from '../days/dayRules'
import { CATEGORIES } from '../expenses/expenseRules'

/** DB 함수 tn_stats가 돌려주는 수치 (마이그레이션 20261210130000_tn_stats) */
export interface Stats {
  trips: number
  /** 모든 여행 기간을 더한 날 수 */
  days: number
  longest: { id: string; title: string; days: number } | null
  by_year: { year: number; trips: number; days: number }[]
  /** 여행지 칸에 적은 곳 (띄어쓰기·대소문자를 무시하고 같은 곳은 한 번) */
  destinations: number
  places: number
  spent_krw: number
  by_trip: { id: string; title: string; krw: number }[]
  by_category: { category: string; krw: number }[]
  /** 기록이나 사진이 있는 쪽 */
  pages: number
  photos: number
  weather: { weather: string; days: number }[]
  mood: { mood: number; days: number }[]
}

export interface CountRow {
  code: string
  label: string
  value: number
}

/** 가장 많았던 날씨들 (같은 수면 모두). 날씨를 고른 날이 없으면 빈 배열 */
export function topWeathers(stats: Stats): CountRow[] {
  const rows = weatherRows(stats)
  const max = rows[0]?.value ?? 0
  return max > 0 ? rows.filter((r) => r.value === max) : []
}

/** 고른 적 있는 날씨만, 많은 순 (같으면 날씨 7종 순서) */
export function weatherRows(stats: Stats): CountRow[] {
  return WEATHERS.map(([code, label]) => ({
    code,
    label,
    value: stats.weather.find((w) => w.weather === code)?.days ?? 0,
  }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value)
}

/** 기분 5단계 모두 (고른 날이 없는 단계는 0), 최고부터 */
export function moodRows(stats: Stats): CountRow[] {
  return MOODS.map((label, i) => ({
    code: String(i + 1),
    label,
    value: stats.mood.find((m) => m.mood === i + 1)?.days ?? 0,
  })).reverse()
}

/** 경비 분류 비율 막대에 넣을 값 (분류 순서는 경비 화면과 같게) */
export function categoryParts(stats: Stats): { code: string; name: string; value: number }[] {
  return CATEGORIES.map(([code, name]) => ({
    code,
    name,
    value: stats.by_category.find((c) => c.category === code)?.krw ?? 0,
  }))
}

/** 막대 길이 (가장 큰 값이 100%) */
export function barWidth(value: number, max: number): string {
  return max > 0 ? `${(value / max) * 100}%` : '0%'
}
