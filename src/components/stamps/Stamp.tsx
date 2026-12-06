import { useId } from 'react'
import {
  findStamp,
  tapeColorValue,
  type StampColor,
  type TapeColor,
  type TapePattern,
} from './catalog'

const COLOR_VAR: Record<StampColor, string> = {
  accent: 'var(--accent)',
  accent2: 'var(--accent-2)',
  // 밝은 테마에서는 노랑이 옅어 보여 스탬프용으로 조금 진한 금색을 씁니다
  gold: 'var(--stamp-gold, var(--gold))',
}

/**
 * 고무 도장 모양 스탬프: 이중 원 안에 선 그림. 장식이므로 이름은 감싼 요소가 붙입니다.
 * 잉크가 살짝 바랜 느낌으로 조금 투명하게 찍습니다.
 */
export function Stamp({
  stamp,
  size = 64,
  tone,
}: {
  stamp: string
  size?: number
  /** 정해진 색 대신 칠할 색 (예: 표지 위에서는 표지 글자색) */
  tone?: string
}) {
  const def = findStamp(stamp)
  if (!def) return null
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      style={{ color: tone ?? COLOR_VAR[def.color], display: 'block' }}
    >
      <g
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.9"
      >
        <circle cx="32" cy="32" r="29" strokeWidth="2.6" />
        <circle cx="32" cy="32" r="24.5" strokeWidth="1.2" strokeDasharray="2.5 2.5" />
        <path d={def.path} transform="translate(13 13) scale(1.583)" strokeWidth="1.45" />
      </g>
    </svg>
  )
}

/** 마스킹 테이프: 반투명(약 45%, 시안의 사진 테이프와 같은 정도), 양 끝은 손으로 찢은 듯 톱니 모양 */
export function Tape({
  color,
  pattern,
  width = 104,
}: {
  color: TapeColor
  pattern: TapePattern
  width?: number
}) {
  // url(#…) 안에서 깨지지 않도록 영문·숫자만 남깁니다
  const id = 'tape' + useId().replace(/[^a-zA-Z0-9]/g, '')
  const fill = tapeColorValue(color)
  // 104 × 28 기준: 양 끝 톱니
  const outline =
    'M3 0H101L104 3.5L101 7L104 10.5L101 14L104 17.5L101 21L104 24.5L101 28H3L0 24.5L3 21L0 17.5L3 14L0 10.5L3 7L0 3.5Z'
  return (
    <svg
      width={width}
      height={(width * 28) / 104}
      viewBox="0 0 104 28"
      aria-hidden="true"
      focusable="false"
      style={{ display: 'block' }}
    >
      <defs>
        <pattern
          id={`${id}-stripe`}
          width="8"
          height="8"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <rect width="4" height="8" fill="#ffffff" opacity="0.55" />
        </pattern>
        <pattern id={`${id}-dot`} width="9" height="9" patternUnits="userSpaceOnUse">
          <circle cx="4.5" cy="4.5" r="1.8" fill="#ffffff" opacity="0.7" />
        </pattern>
        <pattern id={`${id}-grid`} width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M0 5H10M5 0V10" stroke="#ffffff" strokeWidth="2" opacity="0.5" />
        </pattern>
        <clipPath id={`${id}-clip`}>
          <path d={outline} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`} opacity="0.48">
        <rect width="104" height="28" fill={fill} />
        {pattern !== 'plain' && <rect width="104" height="28" fill={`url(#${id}-${pattern})`} />}
      </g>
    </svg>
  )
}
