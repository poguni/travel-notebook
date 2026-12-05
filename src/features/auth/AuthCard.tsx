import type { ReactNode } from 'react'
import { BrandLogo } from '../../components/decor/Decor'
import styles from './auth.module.css'

/** 로그인·가입·재설정 화면의 공통 틀: 책상 위에 놓인 수첩 한 쪽 */
export function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className={styles.screen}>
      <section className={styles.card} aria-labelledby="auth-title">
        <div className={styles.brand}>
          <BrandLogo />
          <span>
            <span className={styles.brandName}>여행 수첩</span>
            <span className={styles.brandSub}>TRAVEL NOTEBOOK</span>
          </span>
        </div>
        <h1 id="auth-title" className={styles.title}>
          {title}
        </h1>
        {children}
      </section>
    </main>
  )
}
