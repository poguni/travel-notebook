// 꾸미기 스탬프 24종과 마스킹 테이프 (PRD F-06, DESIGN.md 4.13)
// 스탬프 그림은 선 아이콘 규칙(24 × 24, 둥근 선 끝)으로 그렸고, 고무 도장처럼 이중 원 안에 찍습니다.
// 색은 테마 색 토큰(--accent, --accent-2, --gold)으로 칠해 테마마다 어울리게 보입니다.

import { ICON_PATHS, PLANE_PATH } from '../icons/iconPaths'

export type StampColor = 'accent' | 'accent2' | 'gold'

export interface StampDef {
  key: string
  name: string
  group: StampGroup
  color: StampColor
  path: string
}

export const STAMP_GROUPS = ['랜드마크', '음식', '교통', '자연·기념'] as const
export type StampGroup = (typeof STAMP_GROUPS)[number]

const s = (
  key: string,
  name: string,
  group: StampGroup,
  color: StampColor,
  path: string,
): StampDef => ({ key, name, group, color, path })

export const STAMPS: StampDef[] = [
  // 랜드마크
  s(
    'castle',
    '성',
    '랜드마크',
    'accent',
    'M4 20h16M6 20v-5h12v5M8 15v-3h8v3M10 12V9h4v3M5 15l1-2h12l1 2M7 12l1-2h8l1 2M9 9l1-2h4l1 2M11 20v-2h2v2',
  ),
  s(
    'tower',
    '전망 타워',
    '랜드마크',
    'accent2',
    'M12 2v3M10 5h4M10.5 5L8 20M13.5 5L16 20M6 20h12M9 14h6M9.6 10h4.8',
  ),
  s(
    'eiffel',
    '에펠탑',
    '랜드마크',
    'accent',
    'M12 2v2M10.5 4h3M10.8 4Q11 12 6 21M13.2 4Q13 12 18 21M9.5 10h5M8 15h8M10 21q2-4 4 0',
  ),
  s('torii', '도리이', '랜드마크', 'accent', 'M3 6q9 2 18 0M5 9h14M7 6v15M17 6v15M12 9v3'),
  s('pyramid', '피라미드', '랜드마크', 'gold', 'M2 20h20M4 20l8-14 8 14M12 6l-2 14M7 15h8'),
  s(
    'clocktower',
    '시계탑',
    '랜드마크',
    'accent2',
    'M8 21V9h8v12M8 9l4-6 4 6M12 11a2 2 0 1 0 0 4a2 2 0 1 0 0-4M6 21h12M10 21v-3h4v3',
  ),
  // 음식
  s('sushi', '초밥', '음식', 'accent', 'M4 14h16v4H4zM5 14q7-6 14 0M9 10.5l2 3.5M13 9.8l2 4'),
  s('ramen', '라멘', '음식', 'gold', 'M3 11h18a9 9 0 0 1-18 0zM9 20h6M14 3l-6 8M19 4l-8 7'),
  s(
    'coffee',
    '커피',
    '음식',
    'accent2',
    'M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3v3M12 3v3',
  ),
  s(
    'beer',
    '맥주',
    '음식',
    'gold',
    'M6 7h10v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2zM16 10h2a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-2M6 7a3 3 0 0 1 5-3a3 3 0 0 1 5 3M9 11v6M13 11v6',
  ),
  s('icecream', '아이스크림', '음식', 'accent', 'M8 11l4 11 4-11M7 11a5 5 0 0 1 10 0zM12 6V3'),
  s('onigiri', '주먹밥', '음식', 'accent2', 'M12 4c3 0 8 12 7 14H5c-1-2 4-14 7-14zM9 13h6v5H9z'),
  // 교통
  s('plane', '비행기', '교통', 'accent2', PLANE_PATH),
  s('train', '기차', '교통', 'accent', ICON_PATHS.train),
  s('bus', '버스', '교통', 'gold', ICON_PATHS.bus),
  s('ship', '배', '교통', 'accent2', ICON_PATHS.ship),
  s(
    'bicycle',
    '자전거',
    '교통',
    'accent',
    'M6 13a4 4 0 1 0 0 8a4 4 0 1 0 0-8M18 13a4 4 0 1 0 0 8a4 4 0 1 0 0-8M6 17l4-8h6l2 8M10 9l2 8M14 6h3',
  ),
  s(
    'car',
    '자동차',
    '교통',
    'gold',
    'M3 16v-4l2-5h14l2 5v4zM3 12h18M7 16v2M17 16v2M7.5 14h.01M16.5 14h.01',
  ),
  // 자연·기념
  s('mountain', '산', '자연·기념', 'accent2', 'M2 20l7-12 4 6 2-3 7 9zM7.5 10.5l1.5 1.5 1.5-1.5'),
  s(
    'palm',
    '바다',
    '자연·기념',
    'accent2',
    'M12 21c0-6 1-10 3-12M15 9c-2-3-6-3-8-1M15 9c1-3 5-4 7-2M15 9c3 0 5 2 5 5M15 9c-3 0-6 2-6 5M3 21h18',
  ),
  s(
    'camera',
    '사진',
    '자연·기념',
    'accent',
    'M4 7h4l2-3h4l2 3h4v13H4zM12 10a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7',
  ),
  s(
    'heart',
    '하트',
    '자연·기념',
    'accent',
    'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  ),
  s(
    'star',
    '별',
    '자연·기념',
    'gold',
    'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
  ),
  s(
    'passport',
    '여권',
    '자연·기념',
    'accent2',
    'M6 3h12v18H6zM12 8a3 3 0 1 0 0 6a3 3 0 1 0 0-6M9 17h6',
  ),
]

const BY_KEY = new Map(STAMPS.map((st) => [st.key, st]))
export const findStamp = (key: string | null | undefined) => (key ? BY_KEY.get(key) : undefined)

/** 마스킹 테이프 색 (테마 색 토큰 + 파스텔) */
export const TAPE_COLORS = [
  ['gold', '노랑', 'var(--gold)'],
  ['red', '빨강', 'var(--accent)'],
  ['blue', '파랑', 'var(--accent-2)'],
  ['pink', '분홍', '#f4a7b9'],
  ['mint', '민트', '#8fd3bb'],
  ['violet', '보라', '#b9a8f0'],
] as const
export type TapeColor = (typeof TAPE_COLORS)[number][0]

export const TAPE_PATTERNS = [
  ['plain', '무늬 없음'],
  ['stripe', '줄무늬'],
  ['dot', '물방울'],
  ['grid', '체크'],
] as const
export type TapePattern = (typeof TAPE_PATTERNS)[number][0]

export const tapeColorValue = (c: TapeColor) =>
  TAPE_COLORS.find(([k]) => k === c)?.[2] ?? 'var(--gold)'
export const tapeLabel = (c: TapeColor, p: TapePattern) =>
  `${TAPE_COLORS.find(([k]) => k === c)?.[1] ?? ''} ${TAPE_PATTERNS.find(([k]) => k === p)?.[1] ?? ''} 테이프`
