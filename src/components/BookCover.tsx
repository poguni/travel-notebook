import type { CSSProperties } from 'react'
import { PLANE_PATH } from './icons/iconPaths'
import { Stamp } from './stamps/Stamp'
import styles from './BookCover.module.css'

// 말랑 깜찍 표지에 붙이는 스티커 4가지 (별, 하트, 구름, 반짝이) — design/theme-3-mallang.html
const STICKERS = [
  ['M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z', '--sticker-yellow'],
  ['M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z', '--sticker-pink'],
  ['M6 18h11a4 4 0 0 0 .4-8A5.5 5.5 0 0 0 6.6 9.6A4.2 4.2 0 0 0 6 18z', '--pastel-violet'],
  ['M12 2l2 6.5H21l-5.5 4 2 6.5-5.5-4-5.5 4 2-6.5L3 8.5h7z', '--sticker-mint'],
] as const

// 책장에 꽂힌 책이 조금씩 기울어 보이도록 (시안과 같은 각도)
const TILTS = [-1, 0.8, -0.6, 1.2]

interface BookCoverProps {
  title: string
  period: string
  startDate: string
  /** 공항·도시 코드. 없으면 여행지(또는 제목)를 대신 씁니다. */
  code: string | null
  destination: string | null
  /** 표지 색 번호 0~7 */
  coverColor: number
  /** 책장에서 몇 번째 책인지 (기울기·스티커를 바꿔 가며 씀) */
  index?: number
  /** 표지 스탬프 (스탬프 이름표, 없으면 null) */
  coverStamp?: string | null
  /** 표지 사진 임시 주소 (없으면 색 표지만) */
  photoUrl?: string | null
  /** 기울이지 않고 반듯하게 (미리보기, 표지 화면) */
  straight?: boolean
  className?: string
}

/**
 * 여행 표지 (DESIGN.md 4.10). 같은 정보를 테마마다 다른 모양으로 그립니다.
 * 종이 수첩: 천 표지 + 이름표 / 항공 여행: 수하물 꼬리표 / 말랑 깜찍: 웃는 얼굴 표지
 * 장식이므로 화면 낭독기에는 숨기고, 표지를 감싼 링크에 제목과 기간을 붙입니다.
 */
export function BookCover({
  title,
  period,
  startDate,
  code,
  destination,
  coverColor,
  index = 0,
  photoUrl,
  coverStamp,
  straight = false,
  className,
}: BookCoverProps) {
  // 코드가 없으면 여행지(또는 제목)의 첫 낱말을 크게 씁니다. 예: '오사카, 일본' → '오사카'
  const big = code || (destination || title).split(/[\s,·/]+/).find(Boolean) || title
  const [sticker, stickerColor] = STICKERS[index % STICKERS.length]
  const style = {
    background: `var(--cover-${coverColor})`,
    transform: straight ? undefined : `rotate(${TILTS[index % TILTS.length]}deg)`,
  } satisfies CSSProperties

  return (
    <span
      className={[styles.cover, className].filter(Boolean).join(' ')}
      style={style}
      data-photo={photoUrl ? '' : undefined}
      // 8번부터는 밝은 톤·파스텔 표지: 흰 글자 대신 어두운 글자
      data-tone={coverColor >= 8 ? 'light' : undefined}
      aria-hidden="true"
    >
      {photoUrl && <img className={styles.photo} src={photoUrl} alt="" />}
      {coverStamp && (
        <span className={styles.coverStamp}>
          <Stamp stamp={coverStamp} size={52} tone="currentColor" />
        </span>
      )}
      {/* 종이 수첩 */}
      <span className={`${styles.label} flex`} data-only="paper">
        <b>{title}</b>
        <small className="num">{period}</small>
      </span>

      {/* 항공 여행 */}
      <span className={styles.tagHole} data-only="voyage" />
      <span className={styles.vYear} data-only="voyage">
        {startDate.slice(0, 4)}
      </span>
      <span
        className={code ? styles.vCode : `${styles.vCode} ${styles.vCodeText}`}
        data-only="voyage"
      >
        {big}
      </span>
      <span className={`${styles.vLine} flex`} data-only="voyage">
        <span />
        <svg width="16" height="16" viewBox="0 0 24 24">
          <path d={PLANE_PATH} fill="currentColor" />
        </svg>
      </span>
      <span className={styles.vTitle} data-only="voyage">
        {title}
      </span>
      <span className={`${styles.vPeriod} num`} data-only="voyage">
        {period}
      </span>

      {/* 말랑 깜찍 */}
      <span className={styles.mSticker} data-only="mallang">
        <svg width="38" height="38" viewBox="0 0 24 24">
          <path
            d={sticker}
            fill={`var(${stickerColor})`}
            stroke="var(--ink)"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
      </span>
      <span className={`${styles.mEyes} flex`} data-only="mallang">
        <i />
        <i />
      </span>
      <span className={styles.mMouth} data-only="mallang" />
      <span className={styles.mTitle} data-only="mallang">
        {title}
      </span>
      <span className={`${styles.mPeriod} num`} data-only="mallang">
        {period}
      </span>
    </span>
  )
}
