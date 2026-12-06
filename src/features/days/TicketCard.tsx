import { Icon } from '../../components/icons/Icon'
import { PLANE_PATH } from '../../components/icons/iconPaths'
import { KIND_LABELS, type Ticket, type TicketKind } from './ticket'
import styles from './TicketCard.module.css'

// 바코드 막대 위치 (design/theme-2-voyage.html과 같음)
const BARCODE =
  'M2 0v26M5 0v26M9 0v26M11 0v26M16 0v26M18 0v26M22 0v26M27 0v26M29 0v26M33 0v26M37 0v26M40 0v26M44 0v26M46 0v26M51 0v26M55 0v26M57 0v26M61 0v26M64 0v26M69 0v26M71 0v26M75 0v26M78 0v26M82 0v26'

/** 교통편 아이콘: 비행기는 면, 나머지는 선 아이콘 */
export function KindIcon({ kind, size = 20 }: { kind: TicketKind; size?: number }) {
  if (kind === 'flight')
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <path d={PLANE_PATH} fill="currentColor" />
      </svg>
    )
  return <Icon name={kind} size={size} />
}

/**
 * 오늘의 티켓 (DESIGN.md 4.6). 같은 티켓 데이터를 테마마다 다른 모양으로 그립니다.
 * 종이 수첩: 절취선 승차권 / 항공 여행: 바코드 탑승권 / 말랑 깜찍: 홈 파인 파스텔 티켓
 * 지금 테마의 모양만 보이고(data-only) 나머지는 화면 낭독기에서도 빠집니다.
 */
export function TicketCard({ ticket: t, serial }: { ticket: Ticket; serial: number }) {
  const label = KIND_LABELS[t.kind]
  const time = t.time || '--:--'
  const extra = t.extra && <span className={styles.extra}>{t.extra}</span>

  return (
    <div className={styles.wrap}>
      <div className={`${styles.ticket} ${styles.paper} flex`} data-only="paper">
        <div className={styles.main}>
          <span className={styles.kind}>{label.ko}</span>
          <div className={styles.route}>
            <span>{t.from}</span>
            <em aria-hidden="true">→</em>
            <span className="sr-only">에서</span>
            <span>{t.to}</span>
          </div>
          {extra}
        </div>
        <div className={styles.stub}>
          <small>출발</small>
          <b className="num">{time}</b>
          <i>No. {String(serial).padStart(4, '0')}</i>
        </div>
      </div>

      <div className={`${styles.ticket} ${styles.voyage} flex`} data-only="voyage">
        <div className={styles.bar} aria-hidden="true" />
        <div className={styles.main}>
          <span className={styles.kind}>
            {label.en} · {label.ko}
          </span>
          <div className={styles.route}>
            <span className={styles.code}>
              <b>{t.fromCode || t.from}</b>
              {t.fromCode && <small>{t.from}</small>}
            </span>
            <span className="sr-only">에서</span>
            <span className={styles.path} aria-hidden="true">
              <span />
              <KindIcon kind={t.kind} />
              <span />
            </span>
            <span className={`${styles.code} ${styles.codeEnd}`}>
              <b>{t.toCode || t.to}</b>
              {t.toCode && <small>{t.to}</small>}
            </span>
          </div>
          {extra}
        </div>
        <div className={styles.stub}>
          <b className="num">{time}</b>
          <svg className={styles.barcode} viewBox="0 0 84 26" aria-hidden="true">
            <path d={BARCODE} stroke="currentColor" strokeWidth="1.6" />
          </svg>
        </div>
      </div>

      <div className={`${styles.ticket} ${styles.mallang} flex`} data-only="mallang">
        <span className={`${styles.notch} ${styles.notchT}`} aria-hidden="true" />
        <span className={`${styles.notch} ${styles.notchB}`} aria-hidden="true" />
        <div className={styles.main}>
          <span className={styles.kind}>{label.ko}</span>
          <div className={styles.route}>
            <span>{t.from}</span>
            <span className="sr-only">에서</span>
            <svg width="26" height="16" viewBox="0 0 26 16" aria-hidden="true">
              <path
                d="M1 8 q6 -7 12 0 t12 0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
            <span>{t.to}</span>
          </div>
          {extra}
        </div>
        <div className={styles.stub}>
          <span className={styles.go}>출발!</span>
          <b className="num">{time}</b>
        </div>
      </div>
    </div>
  )
}
