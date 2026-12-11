import { Link } from 'react-router'
import { PageHeader } from '../components/PageHeader'
import ui from '../components/ui.module.css'
import styles from './NotFoundPage.module.css'

/** 없는 주소 (잘못 적었거나 지운 여행의 옛 링크) */
export function NotFoundPage() {
  return (
    <>
      <PageHeader crumb="여행 수첩" title="찾을 수 없는 쪽" />
      <section className={styles.card}>
        <p>주소가 바뀌었거나 지운 쪽이에요. 책장에서 다시 찾아 주세요.</p>
        <Link to="/" className={ui.btnGhost}>
          책장으로 가기
        </Link>
      </section>
    </>
  )
}
