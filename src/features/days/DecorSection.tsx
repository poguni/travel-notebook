import { useId, useState } from 'react'
import {
  STAMPS,
  STAMP_GROUPS,
  TAPE_COLORS,
  TAPE_PATTERNS,
  tapeColorValue,
  type TapeColor,
  type TapePattern,
} from '../../components/stamps/catalog'
import { Stamp, Tape } from '../../components/stamps/Stamp'
import ui from '../../components/ui.module.css'
import type { Day } from './api'
import {
  DECOR_MAX,
  decorCount,
  decorName,
  nextSlot,
  readItems,
  withItems,
  type DecorItem,
  type DecorPage,
} from './decorItems'
import styles from './DecorSection.module.css'
import type { Decorations } from './useDecorations'

/**
 * 꾸미기 고르기 (PRD F-06, DESIGN.md 4.13): 스탬프·마스킹 테이프를 골라 쪽에 붙이고, 붙인 것을 뗍니다.
 * 쪽 하나에 티켓을 포함해 5개까지 둘 수 있습니다.
 */
interface DecorSectionProps {
  day: Day
  decorations: Decorations
  arranging: boolean
  onArrange: (on: boolean) => void
  /** "자리 옮기기" 버튼 id (키보드로 뗀 뒤 돌아올 곳) */
  arrangeButtonId: string
}

export function DecorSection({
  day,
  decorations,
  arranging,
  onArrange,
  arrangeButtonId,
}: DecorSectionProps) {
  const { update, remove, error } = decorations
  const [target, setTarget] = useState<DecorPage>('photo')
  const [open, setOpen] = useState(false)
  const [tapeColor, setTapeColor] = useState<TapeColor>('gold')
  const [tapePattern, setTapePattern] = useState<TapePattern>('stripe')
  const headingId = useId()
  const panelId = useId()

  const items = readItems(day.decorations)
  const count = decorCount(day.decorations)
  const full = count >= DECOR_MAX

  function add(make: (place: ReturnType<typeof nextSlot>) => DecorItem) {
    update((current) => {
      const now = readItems(current)
      if (decorCount(current) >= DECOR_MAX) return withItems(current, now)
      return withItems(current, [...now, make(nextSlot(now, target))])
    })
  }

  return (
    <section className={styles.col} aria-labelledby={headingId}>
      <div className={styles.head}>
        <h2 id={headingId} className={styles.sec}>
          꾸미기
        </h2>
        <span className={`${styles.count} num`}>
          티켓 포함 {count}/{DECOR_MAX}
        </span>
      </div>

      {items.length > 0 && (
        <ul className={styles.placed} aria-label="붙인 꾸미기">
          {items.map((item) => (
            <li key={item.id}>
              <span className={styles.mini} aria-hidden="true">
                {item.type === 'stamp' ? (
                  <Stamp stamp={item.stamp} size={36} />
                ) : (
                  <Tape color={item.color} pattern={item.pattern} width={44} />
                )}
              </span>
              <span className={styles.name}>{decorName(item)}</span>
              <button
                type="button"
                className={styles.removeBtn}
                aria-label={`${decorName(item)} 떼기`}
                onClick={() => remove(item.id)}
              >
                떼기
              </button>
            </li>
          ))}
        </ul>
      )}

      {items.length > 0 && (
        <button
          id={arrangeButtonId}
          type="button"
          className={arranging ? ui.btnPrimary : ui.btnGhost}
          aria-pressed={arranging}
          onClick={() => onArrange(!arranging)}
        >
          {arranging ? '다 옮겼어요' : '자리 옮기기'}
        </button>
      )}
      {arranging && (
        <p className={ui.hint}>
          스탬프·테이프를 끌어서 옮기고, 고른 것 위의 동그란 손잡이를 끌어 돌려요. 키보드는 Tab으로
          고른 뒤 화살표(Shift와 함께 크게)로 옮기고, [ ]로 돌리고, Delete로 떼요.
        </p>
      )}

      <button
        type="button"
        className={ui.btnGhost}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? '고르기 닫기' : '스탬프·테이프 고르기'}
      </button>

      {error && (
        <p className={ui.alert} role="alert">
          {error}
        </p>
      )}

      <div id={panelId} className={styles.panel} hidden={!open}>
        {full ? (
          <p className={ui.notice}>
            쪽 하나에 꾸미기는 티켓을 포함해 {DECOR_MAX}개까지 둘 수 있어요. 새로 붙이려면 하나를
            떼어 주세요.
          </p>
        ) : null}
        <fieldset className={styles.choices}>
          <legend className={styles.legend}>붙일 쪽</legend>
          {(
            [
              ['photo', '사진 쪽'],
              ['record', '기록 쪽'],
            ] as const
          ).map(([key, name]) => (
            <label key={key} className={styles.pattern}>
              <input
                type="radio"
                name={`${panelId}-target`}
                checked={target === key}
                onChange={() => setTarget(key)}
              />
              <span>{name}</span>
            </label>
          ))}
        </fieldset>

        {STAMP_GROUPS.map((group) => (
          <div key={group} className={styles.group} role="group" aria-label={`${group} 스탬프`}>
            <h3 className={styles.groupName}>{group}</h3>
            <div className={styles.grid}>
              {STAMPS.filter((s) => s.group === group).map((s) => (
                <button
                  key={s.key}
                  type="button"
                  className={styles.pick}
                  disabled={full}
                  aria-label={`${s.name} 스탬프 붙이기`}
                  title={s.name}
                  onClick={() =>
                    add((place) => ({
                      id: crypto.randomUUID(),
                      type: 'stamp',
                      stamp: s.key,
                      ...place,
                    }))
                  }
                >
                  <Stamp stamp={s.key} size={44} />
                </button>
              ))}
            </div>
          </div>
        ))}

        <div className={styles.group}>
          <h3 className={styles.groupName}>마스킹 테이프</h3>
          <fieldset className={styles.choices}>
            <legend className={styles.legend}>색</legend>
            {TAPE_COLORS.map(([key, name]) => (
              <label
                key={key}
                className={styles.swatch}
                style={{ background: tapeColorValue(key) }}
                title={name}
              >
                <input
                  type="radio"
                  name={`${panelId}-tape-color`}
                  checked={tapeColor === key}
                  onChange={() => setTapeColor(key)}
                  aria-label={name}
                />
              </label>
            ))}
          </fieldset>
          <fieldset className={styles.choices}>
            <legend className={styles.legend}>무늬</legend>
            {TAPE_PATTERNS.map(([key, name]) => (
              <label key={key} className={styles.pattern}>
                <input
                  type="radio"
                  name={`${panelId}-tape-pattern`}
                  checked={tapePattern === key}
                  onChange={() => setTapePattern(key)}
                />
                <Tape color={tapeColor} pattern={key} width={52} />
                <span>{name}</span>
              </label>
            ))}
          </fieldset>
          <button
            type="button"
            className={ui.btnPrimary}
            disabled={full}
            onClick={() =>
              add((place) => ({
                id: crypto.randomUUID(),
                type: 'tape',
                color: tapeColor,
                pattern: tapePattern,
                ...place,
                rot: place.rot * 2,
              }))
            }
          >
            테이프 붙이기
          </button>
        </div>
      </div>
    </section>
  )
}
