export const THEMES = ['paper', 'voyage', 'mallang'] as const
export type Theme = (typeof THEMES)[number]

export const DEFAULT_THEME: Theme = 'paper'
export const THEME_STORAGE_KEY = 'tn-theme'

/** 테마 버튼에 쓰는 짧은 이름 (DESIGN.md 4.12) */
export const THEME_LABELS: Record<Theme, string> = {
  paper: '수첩',
  voyage: '여행',
  mallang: '깜찍',
}

export function isTheme(value: unknown): value is Theme {
  return typeof value === 'string' && (THEMES as readonly string[]).includes(value)
}

/** 저장된 테마를 읽습니다. 값이 없거나 잘못되었으면 기본 테마를 씁니다. */
export function readStoredTheme(): Theme {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY)
    return isTheme(saved) ? saved : DEFAULT_THEME
  } catch {
    return DEFAULT_THEME
  }
}
