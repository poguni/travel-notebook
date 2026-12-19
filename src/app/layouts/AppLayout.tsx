import { Outlet } from 'react-router'
import { BackgroundDecor } from '../../components/decor/Decor'
import { Sidebar } from './Sidebar'
import { TabBar } from './TabBar'
import { useOnline } from '../useOnline'
import styles from './AppLayout.module.css'

/** 로그인 후 화면의 뼈대: 데스크탑은 사이드바, 스마트폰·태블릿은 하단 탭 바 */
export function AppLayout() {
  const online = useOnline()
  return (
    <div className={styles.app}>
      {/* 키보드 사용자가 사이드바 메뉴를 건너뛰고 바로 본문으로 (Tab을 처음 누르면 보임) */}
      <a
        href="#main"
        className={styles.skip}
        onClick={(e) => {
          // 주소에 #main을 남기지 않고 본문으로 포커스만 옮깁니다
          e.preventDefault()
          document.getElementById('main')?.focus()
        }}
      >
        본문으로 건너뛰기
      </a>
      <Sidebar />
      <main id="main" tabIndex={-1} className={styles.main}>
        <BackgroundDecor className={styles.deco} />
        <div className={styles.view}>
          {!online && (
            <p className={styles.offline} role="status">
              인터넷에 연결되어 있지 않아요. 최근에 연 여행은 그대로 읽을 수 있고, 새로 쓰거나
              고치려면 다시 연결해 주세요.
            </p>
          )}
          <Outlet />
        </div>
      </main>
      <TabBar />
    </div>
  )
}
