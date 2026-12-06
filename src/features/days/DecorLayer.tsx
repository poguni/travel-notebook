import type { CSSProperties } from 'react'
import { Stamp, Tape } from '../../components/stamps/Stamp'
import { decorName, type DecorItem, type DecorPage } from './decorItems'
import styles from './DecorLayer.module.css'

/**
 * 쪽 위에 놓인 스탬프·테이프 (DESIGN.md 4.13).
 * 자리는 쪽 크기에 대한 비율이라 화면 크기·테마가 바뀌어도 같은 곳에 놓이고,
 * 쪽 가장자리 밖으로 나가지 않도록 안쪽으로 맞춥니다. 아래의 입력 칸을 누를 수 있게 손가락·마우스는 통과시킵니다.
 */
export function DecorLayer({ items, page }: { items: DecorItem[]; page: DecorPage }) {
  const here = items.filter((i) => i.page === page)
  if (here.length === 0) return null
  return (
    <div className={styles.layer}>
      {here.map((item) => (
        <span
          key={item.id}
          role="img"
          aria-label={decorName(item)}
          className={`${styles.item} ${item.type === 'tape' ? styles.tape : styles.stamp}`}
          style={
            {
              '--x': `${item.x * 100}%`,
              '--y': `${item.y * 100}%`,
              '--rot': `${item.rot}deg`,
            } as CSSProperties
          }
        >
          {item.type === 'stamp' ? (
            <Stamp stamp={item.stamp} />
          ) : (
            <Tape color={item.color} pattern={item.pattern} />
          )}
        </span>
      ))}
    </div>
  )
}
