// 선 아이콘 경로 (DESIGN.md 6장). design/theme-1-paper.html의 ICON 값을 그대로 옮겼고, settings만 같은 규칙으로 새로 그렸습니다.
export const ICON_PATHS = {
  shelf: 'M3 4h4v16H3zM9 4h4v16H9zM15 5l3.6-1 3.9 15-3.6 1z',
  day: 'M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2zM5 17a2 2 0 0 1 2-2h12M9 7h6',
  map: 'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
  money: 'M3 7h18v12H3zM3 11h18M16 15h2M7 4h10',
  check: 'M10 6h10M10 12h10M10 18h10M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17',
  plan: 'M4 5h16v15H4zM4 10h16M8 3v4M16 3v4M8 14h3',
  stats: 'M5 20V11M11 20V5M17 20v-7M3 20h18',
  search: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14M21 21l-5-5',
  settings: 'M4 6h9M17 6h3M15 4v4M4 12h3M11 12h9M9 10v4M4 18h11M19 18h1M17 16v4',
  plus: 'M12 5v14M5 12h14',
  chevronLeft: 'M15 5l-7 7 7 7',
  chevronRight: 'M9 5l7 7-7 7',
} as const

export type IconName = keyof typeof ICON_PATHS

/** 비행기는 선이 아니라 면으로 칠한 모양입니다 (항공 여행 로고, 탑승권, 여행 표지) */
export const PLANE_PATH =
  'M2 13l8-1.5L14.5 4h2l-2.5 7.5 5.5-.8 1.8-2.2h1.5l-.8 3.5.8 3.5h-1.5l-1.8-2.2-5.5-.8 2.5 7.5h-2L10 14.5 2 13z'
