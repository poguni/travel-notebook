import { PageHeader } from '../components/PageHeader'
import styles from './PendingPage.module.css'

interface PendingPageProps {
  crumb?: string
  title: string
  /** 이 화면을 만드는 단계 (구현 계획 6장) */
  milestone: string
}

/**
 * 아직 만들지 않은 화면 자리 (M0 레이아웃 확인용).
 * 각 단계에서 실제 화면으로 바꾸며, M7 전에는 모두 사라져야 합니다.
 */
export function PendingPage({ crumb = '여행 수첩', title, milestone }: PendingPageProps) {
  return (
    <>
      <PageHeader crumb={crumb} title={title} />
      <section className={styles.card}>
        <p>이 화면은 {milestone} 단계에서 만듭니다.</p>
      </section>
    </>
  )
}
