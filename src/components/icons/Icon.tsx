import { ICON_PATHS, type IconName } from './iconPaths'

// 선 아이콘 (DESIGN.md 6장): 24 × 24, 기본 선 굵기 1.8px, 색은 글자색을 따라갑니다.

/** 화살표와 "+"는 강조를 위해 굵게 그립니다 */
const BOLD: ReadonlySet<IconName> = new Set(['plus', 'chevronLeft', 'chevronRight'])

interface IconProps {
  name: IconName
  size?: number
  strokeWidth?: number
}

export function Icon({ name, size = 20, strokeWidth }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth ?? (BOLD.has(name) ? 2.2 : 1.8)}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={ICON_PATHS[name]} />
    </svg>
  )
}
