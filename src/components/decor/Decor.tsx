// 테마별 장식 (DESIGN.md 5장). 모두 data-only 슬롯에 넣고 aria-hidden으로 화면 낭독기가 건너뛰게 합니다.
// SVG 모양은 design/theme-1-paper.html에서 그대로 옮겼습니다.
// 장식 고유색(마스코트 분홍 등)은 테마 전용 보조색이라 토큰이 아닌 값으로 둡니다 (DESIGN.md 2.1 테마 전용 보조색).
import { PLANE_PATH } from '../icons/iconPaths'

/** 말랑 깜찍 마스코트 '짐꾼이' (웃는 캐리어) */
export function Jimkkuni({ size = 52, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect
        x="10"
        y="16"
        width="44"
        height="40"
        rx="12"
        fill="#FFD9E4"
        stroke="#4A3540"
        strokeWidth="2.5"
      />
      <path
        d="M24 16 V10 a4 4 0 0 1 4 -4 h8 a4 4 0 0 1 4 4 V16"
        fill="none"
        stroke="#4A3540"
        strokeWidth="2.5"
      />
      <circle cx="25" cy="34" r="2.6" fill="#4A3540" />
      <circle cx="39" cy="34" r="2.6" fill="#4A3540" />
      <path
        d="M28 41 q4 4 8 0"
        fill="none"
        stroke="#4A3540"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="20" cy="40" r="3" fill="#F49AB5" />
      <circle cx="44" cy="40" r="3" fill="#F49AB5" />
    </svg>
  )
}

/** 사이드바 로고: 테마마다 하나만 보입니다 */
export function BrandLogo() {
  return (
    <>
      <span data-only="paper" aria-hidden="true">
        <svg width="44" height="54" viewBox="0 0 44 54">
          <rect width="44" height="54" rx="5" fill="#A8432C" />
          <rect width="6" height="54" fill="rgba(0,0,0,.18)" />
          <rect x="32" width="4" height="54" fill="#2B2A28" />
          <rect x="11" y="14" width="20" height="12" rx="2" fill="#F8F2E4" />
        </svg>
      </span>
      <span data-only="voyage" aria-hidden="true">
        <svg width="48" height="48" viewBox="0 0 48 48">
          <circle cx="24" cy="24" r="24" fill="#C0501C" />
          <path transform="translate(10 10)" d={PLANE_PATH} fill="#FFFFFF" />
        </svg>
      </span>
      <span data-only="mallang" aria-hidden="true">
        <Jimkkuni size={52} />
      </span>
    </>
  )
}

/** 항공 여행: 사이드바 아래 관광지 스카이라인 (에펠탑, 피라미드, 빅벤, 오사카성, 남산타워, 도리이) */
export function Skyline({ className }: { className?: string }) {
  return (
    <svg
      data-only="voyage"
      className={className}
      width="220"
      height="92"
      viewBox="0 0 250 92"
      aria-hidden="true"
      style={{ margin: '0 auto' }}
    >
      <path
        d="M20 88 L30 40 L34 10 L36 10 L40 40 L50 88 L44 88 L36 60 L34 60 L26 88 Z M56 88 L82 52 L108 88 Z M114 88 V38 L121 24 L128 38 V88 Z M136 88 V72 H142 V64 H168 V72 H174 V88 Z M144 64 V57 H166 V64 Z M148 57 L155 49 L162 57 Z M187 88 L189 42 H193 L195 88 Z M184 42 H198 V35 H184 Z M190 35 V16 H192 V35 Z M206 58 H244 V63 H206 Z M211 66 H215 V88 H211 Z M235 66 H239 V88 H235 Z M209 69 H241 V72 H209 Z"
        fill="var(--side-line)"
      />
      <path d="M0 88.5 H250" stroke="var(--side-line)" strokeWidth="1.5" />
    </svg>
  )
}

/** 본문 배경 장식: 항공 여행은 점 세계 지도와 비행 경로, 말랑 깜찍은 스티커. 스마트폰·태블릿에서는 숨깁니다. */
export function BackgroundDecor({ className }: { className?: string }) {
  return (
    <>
      <svg
        data-only="voyage"
        className={`${className ?? ''} desktop-only`}
        viewBox="0 0 1000 500"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <pattern id="tn-map-dots" width="7" height="7" patternUnits="userSpaceOnUse">
            <circle cx="3.5" cy="3.5" r="1.4" fill="var(--map-dot)" />
          </pattern>
        </defs>
        <path
          fill="url(#tn-map-dots)"
          d="M60 90 L170 60 L260 70 L300 120 L260 160 L230 210 L190 230 L160 260 L120 210 L80 170 Z M230 270 L290 280 L320 330 L290 410 L260 460 L240 400 L220 320 Z M440 80 L520 60 L560 90 L540 130 L480 150 L450 130 Z M450 170 L540 160 L590 210 L580 290 L540 360 L500 380 L480 300 L440 240 Z M560 60 L760 50 L880 90 L900 150 L840 200 L780 230 L720 260 L660 230 L600 180 L570 130 Z M790 330 L870 320 L900 370 L860 410 L800 400 Z"
        />
        <path
          d="M818 150 C 840 110, 880 110, 905 150"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="1.6"
          strokeDasharray="4 5"
        />
        <circle cx="818" cy="150" r="3.5" fill="var(--accent-2)" />
        <circle cx="905" cy="150" r="3.5" fill="var(--accent)" />
      </svg>
      <svg
        data-only="mallang"
        className={`${className ?? ''} desktop-only`}
        viewBox="0 0 1192 960"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <path
          d="M600 36 l6 14 15 2 -11 10 3 15 -13 -8 -13 8 3 -15 -11 -10 15 -2z"
          fill="var(--sticker-yellow)"
          stroke="var(--ink)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M1110 120 c-8 -14 -28 -6 -22 8 l22 20 22 -20 c6 -14 -14 -22 -22 -8z"
          fill="var(--sticker-pink)"
          stroke="var(--ink)"
          strokeWidth="2"
        />
        <path
          d="M1060 880 h70 a18 18 0 0 0 0 -36 a26 26 0 0 0 -50 -6 a20 20 0 0 0 -20 42z"
          fill="#FFFFFF"
          stroke="var(--ink)"
          strokeWidth="2"
        />
        <circle
          cx="40"
          cy="900"
          r="9"
          fill="var(--sticker-mint)"
          stroke="var(--ink)"
          strokeWidth="2"
        />
        <circle
          cx="1150"
          cy="520"
          r="6"
          fill="var(--pastel-violet)"
          stroke="var(--ink)"
          strokeWidth="2"
        />
      </svg>
    </>
  )
}
