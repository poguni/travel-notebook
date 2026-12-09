import { Link, useLocation } from 'react-router'
import { Icon } from '../../components/icons/Icon'
import { TAB_NAV, isNavActive, writeAction } from '../nav'
import styles from './TabBar.module.css'

/** 스마트폰·태블릿(1023px 이하) 하단 탭 바 (DESIGN.md 4.11) */
export function TabBar() {
  const { pathname } = useLocation()
  const write = writeAction(pathname)
  return (
    <nav className={styles.tabbar} aria-label="하단 메뉴">
      {TAB_NAV.map((item) =>
        item === 'write' ? (
          <Link
            key="write"
            to={write.to}
            replace={write.replace}
            className={styles.fab}
            aria-label={write.label}
          >
            <Icon name="plus" size={26} />
          </Link>
        ) : (
          <Link
            key={item.label}
            to={item.to}
            className={styles.tb}
            aria-current={isNavActive(item, pathname) ? 'page' : undefined}
          >
            <Icon name={item.icon} size={24} />
            <span>{item.label}</span>
          </Link>
        ),
      )}
    </nav>
  )
}
