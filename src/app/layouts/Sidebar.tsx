import { Link, useLocation } from 'react-router'
import { BrandLogo, Skyline } from '../../components/decor/Decor'
import { Icon } from '../../components/icons/Icon'
import { ThemePicker } from '../../components/ThemePicker'
import { SIDE_NAV, isNavActive } from '../nav'
import styles from './Sidebar.module.css'

/** 데스크탑(1024px 이상) 왼쪽 사이드바 (DESIGN.md 3.1) */
export function Sidebar() {
  const { pathname } = useLocation()
  return (
    <aside className={styles.side} aria-label="주 메뉴">
      <Link to="/" className={styles.brand}>
        <BrandLogo />
        <span>
          <span className={styles.brandName}>여행 수첩</span>
          <span className={styles.brandSub}>TRAVEL NOTEBOOK</span>
        </span>
      </Link>
      <nav className={styles.nav} aria-label="수첩 메뉴">
        {SIDE_NAV.map((item) => (
          <Link
            key={item.label}
            to={item.to}
            className={styles.navBtn}
            aria-current={isNavActive(item, pathname) ? 'page' : undefined}
          >
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>
      <div className={styles.foot}>
        <Skyline className={styles.skyline} />
        <Link
          to="/settings"
          className={styles.navBtn}
          aria-current={pathname === '/settings' ? 'page' : undefined}
        >
          <Icon name="settings" />
          <span>설정</span>
        </Link>
        <p className={styles.label}>테마</p>
        <ThemePicker variant="side" />
      </div>
    </aside>
  )
}
