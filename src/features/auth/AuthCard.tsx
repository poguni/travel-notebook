import type { ReactNode } from 'react'
import styles from './auth.module.css'

/**
 * 로그인·가입·재설정 화면의 공통 틀.
 * 배경 그림(public/travel-notebook-home*.webp)에 앱 제목이 그려져 있어, 카드는 그림 가운데 아래의
 * 빈 종이 자리에 놓고 제목은 화면 낭독기용 글자로만 둡니다.
 */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className={styles.screen}>
      <p className="sr-only">여행 수첩 Travel Notebook</p>
      <section className={styles.card} aria-labelledby="auth-title">
        <h1 id="auth-title" className={styles.title}>
          {title}
        </h1>
        {children}
      </section>
    </main>
  )
}
