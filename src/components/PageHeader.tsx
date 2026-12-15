import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Icon } from './icons/Icon'
import { ThemePicker } from './ThemePicker'
import styles from './PageHeader.module.css'

interface PageHeaderProps {
  /** 경로. 링크를 넣을 수 있습니다 (예: 책장 › 여행 제목) */
  crumb: ReactNode
  title: string
  /** 오른쪽 영역 (예: 날짜 탭과 이전·다음 버튼) */
  actions?: ReactNode
  /** 스마트폰·태블릿에서 제목 아래 테마 버튼을 보일지. 설정 화면처럼 따로 둔 곳에서는 끕니다. */
  themePicker?: boolean
}

/**
 * 화면 상단: 경로, 제목, 오른쪽 동작.
 * 스마트폰·태블릿에서는 제목 아래에 테마 버튼, 오른쪽 위에 여행기록·검색·설정 버튼을 둡니다 (DESIGN.md 3.2).
 * 여행기록은 하단 탭 바에 자리가 없어 여기서 엽니다.
 */
export function PageHeader({ crumb, title, actions, themePicker = true }: PageHeaderProps) {
  return (
    <header className={styles.head}>
      <div className={styles.titleRow}>
        <div>
          <p className={styles.crumb}>{crumb}</p>
          <h1 className={styles.title}>{title}</h1>
        </div>
        <div className={styles.tools}>
          <Link to="/records" className={styles.settings} aria-label="여행기록">
            <Icon name="records" size={22} />
          </Link>
          <Link to="/search" className={styles.settings} aria-label="검색">
            <Icon name="search" size={22} />
          </Link>
          <Link to="/settings" className={styles.settings} aria-label="설정">
            <Icon name="settings" size={22} />
          </Link>
        </div>
      </div>
      {themePicker && <ThemePicker variant="inline" className={styles.mobileTheme} />}
      {actions && <div className={styles.actions}>{actions}</div>}
    </header>
  )
}
