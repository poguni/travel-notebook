import { percent } from './expenseRules'
import styles from './CategoryBar.module.css'

interface Part {
  code: string
  name: string
  value: number
}

interface CategoryBarProps {
  parts: Part[]
  format: (value: number) => string
  label: string
}

/**
 * 분류별 비율 막대와 범례 (DESIGN.md 4.9). 색으로만 구분하지 않도록 범례에 분류 이름·금액·비율을 씁니다.
 * 0원인 분류는 막대와 범례에서 뺍니다.
 */
export function CategoryBar({ parts, format, label }: CategoryBarProps) {
  const shown = parts.filter((p) => p.value > 0)
  const total = shown.reduce((n, p) => n + p.value, 0)
  if (total === 0) return null
  return (
    <div className={styles.wrap}>
      <div className={styles.track} aria-hidden="true">
        {shown.map((p) => (
          <span
            key={p.code}
            className={styles.part}
            data-cat={p.code}
            style={{ width: `${(p.value / total) * 100}%` }}
          />
        ))}
      </div>
      <ul className={styles.legend} aria-label={label}>
        {shown.map((p) => (
          <li key={p.code}>
            <i className={styles.dot} data-cat={p.code} aria-hidden="true" />
            <span>{p.name}</span>
            <small className="num">
              {format(p.value)} · {percent(p.value, total)}%
            </small>
          </li>
        ))}
      </ul>
    </div>
  )
}
