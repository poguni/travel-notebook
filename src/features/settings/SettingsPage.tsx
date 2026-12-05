import { PageHeader } from '../../components/PageHeader'
import { ThemePicker } from '../../components/ThemePicker'
import styles from './SettingsPage.module.css'

/** 설정 (/settings). 0-5에서는 테마만, 계정·내보내기·데이터 삭제는 M6에서 더합니다. */
export function SettingsPage() {
  return (
    <>
      <PageHeader crumb="여행 수첩" title="설정" themePicker={false} />
      <section className={styles.card} aria-labelledby="theme-heading">
        <h2 id="theme-heading" className={styles.sec}>
          테마
        </h2>
        <p className={styles.help}>테마를 바꿔도 기록과 버튼 위치는 그대로입니다.</p>
        <ThemePicker variant="inline" />
      </section>
    </>
  )
}
