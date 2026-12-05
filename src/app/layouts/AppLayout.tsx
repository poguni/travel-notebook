import { Outlet } from 'react-router'
import { BackgroundDecor } from '../../components/decor/Decor'
import { Sidebar } from './Sidebar'
import { TabBar } from './TabBar'
import styles from './AppLayout.module.css'

/** 로그인 후 화면의 뼈대: 데스크탑은 사이드바, 스마트폰·태블릿은 하단 탭 바 */
export function AppLayout() {
  return (
    <div className={styles.app}>
      <Sidebar />
      <main className={styles.main}>
        <BackgroundDecor className={styles.deco} />
        <div className={styles.view}>
          <Outlet />
        </div>
      </main>
      <TabBar />
    </div>
  )
}
