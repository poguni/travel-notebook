import { loadThemeFonts } from './fonts'
import type { Theme } from './themes'

/** 문서 최상위(html)에 테마를 적용하고 그 테마의 글꼴을 불러옵니다. 렌더링 전에도 부를 수 있습니다. */
export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme
  loadThemeFonts(theme)
}
