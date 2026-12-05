import { useTheme } from '../theme/ThemeContext'
import { THEMES, THEME_LABELS } from '../theme/themes'
import styles from './ThemePicker.module.css'

interface ThemePickerProps {
  /** side: 사이드바 아래 3칸, inline: 스마트폰·설정 화면의 가로 버튼 */
  variant: 'side' | 'inline'
  className?: string
}

/** 테마 선택 버튼 (DESIGN.md 4.12). 선택 상태는 aria-pressed로 알립니다. */
export function ThemePicker({ variant, className }: ThemePickerProps) {
  const { theme, setTheme } = useTheme()
  return (
    <div
      className={`${styles.group} ${styles[variant]} ${className ?? ''}`}
      role="group"
      aria-label="테마 선택"
    >
      {THEMES.map((t) => (
        <button
          key={t}
          type="button"
          className={styles.btn}
          aria-pressed={theme === t}
          onClick={() => setTheme(t)}
        >
          <span className={`${styles.swatch} ${styles[`sw_${t}`]}`} aria-hidden="true" />
          <span>{THEME_LABELS[t]}</span>
        </button>
      ))}
    </div>
  )
}
