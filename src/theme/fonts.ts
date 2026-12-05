import type { Theme } from './themes'

// 현재 테마의 글꼴만, 쓰는 굵기만 불러옵니다 (PRD 11장, DESIGN.md 2.2)
const FONT_FAMILIES: Record<Theme, string[]> = {
  paper: ['Gowun+Batang:wght@400;700', 'Nanum+Pen+Script', 'Noto+Sans+KR:wght@400;500;700'],
  voyage: ['IBM+Plex+Sans+KR:wght@400;500;700', 'Space+Mono:wght@400;700'],
  mallang: ['Gaegu:wght@400;700', 'Gowun+Dodum'],
}

export function fontHref(theme: Theme): string {
  const families = FONT_FAMILIES[theme].map((f) => `family=${f}`).join('&')
  return `https://fonts.googleapis.com/css2?${families}&display=swap`
}

/** 테마 글꼴 스타일시트를 한 번만 추가합니다. 이미 불러온 테마는 다시 받지 않습니다. */
export function loadThemeFonts(theme: Theme): void {
  if (document.head.querySelector(`link[data-font-theme="${theme}"]`)) return
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = fontHref(theme)
  link.dataset.fontTheme = theme
  document.head.appendChild(link)
}
