import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react'
import { Stamp, Tape } from '../../components/stamps/Stamp'
import {
  clampRatio,
  decorName,
  normalizeRot,
  nudge,
  type DecorItem,
  type DecorPage,
} from './decorItems'
import styles from './DecorLayer.module.css'
import type { PlacePatch } from './useDecorations'

interface DecorLayerProps {
  items: DecorItem[]
  page: DecorPage
  /** 자리 옮기기 중이면 요소를 고르고 끌고 돌릴 수 있습니다 */
  arranging?: boolean
  selectedId?: string | null
  onSelect?: (id: string | null) => void
  onPlace?: (id: string, patch: PlacePatch) => void
  onRemove?: (id: string) => void
  /** 키보드로 뗀 뒤 포커스를 돌려줄 요소 id ("다 옮겼어요" 버튼) */
  returnFocusId?: string
}

/** 끄는 중인 상태: 눌렀을 때의 손가락 자리와 요소 자리 */
type Drag =
  | { kind: 'move'; id: string; px: number; py: number; x: number; top: number; moved: boolean }
  | { kind: 'turn'; id: string; cx: number; cy: number }

const KEY_SAVE_DELAY = 500

/**
 * 쪽 위에 놓인 스탬프·테이프 (DESIGN.md 4.13).
 * 자리는 쪽 크기에 대한 비율이라 화면 크기·테마가 바뀌어도 같은 곳에 놓이고, 쪽 밖으로 나가지 않게 안쪽으로 맞춥니다.
 * 평소에는 누르기를 아래로 통과시켜 입력 칸을 가리지 않고, "자리 옮기기" 중에만 끌기·돌리기·키보드 조작을 받습니다.
 */
export function DecorLayer({
  items,
  page,
  arranging = false,
  selectedId = null,
  onSelect,
  onPlace,
  onRemove,
  returnFocusId,
}: DecorLayerProps) {
  const layerRef = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  // 끄는 중·키를 누르는 중의 자리 (저장 전 미리 보기)
  const [draft, setDraft] = useState<Record<string, PlacePatch>>({})
  const keyTimer = useRef<number | undefined>(undefined)
  const pendingKey = useRef<{ id: string; patch: PlacePatch } | null>(null)
  const hintId = useId()

  const here = items.filter((i) => i.page === page)

  // 키보드로 바꾼 자리는 잠깐 멈춘 뒤 한 번에 저장합니다
  function flushKeys() {
    window.clearTimeout(keyTimer.current)
    const pending = pendingKey.current
    pendingKey.current = null
    if (!pending) return
    onPlace?.(pending.id, pending.patch)
    setDraft((d) => {
      const next = { ...d }
      delete next[pending.id]
      return next
    })
  }
  useEffect(() => () => window.clearTimeout(keyTimer.current), [])

  if (here.length === 0) return null

  const shown = (item: DecorItem) => ({ ...item, ...draft[item.id] })

  /**
   * 요소가 쪽 밖으로 나가지 않는 범위.
   * 가로는 쪽 너비 비율, 세로는 쪽 위에서부터의 거리를 쪽 너비로 나눈 값(top)입니다.
   */
  function bounds(el: HTMLElement) {
    const layer = layerRef.current!
    const w = layer.offsetWidth
    const hh = el.offsetHeight / 2
    return {
      w,
      hx: el.offsetWidth / 2 / w,
      clampTop: (v: number) => Math.min((layer.offsetHeight - hh) / w, Math.max(hh / w, v)),
      // 지금 보이는 자리 (CSS로 쪽 안에 맞춘 뒤의 가운데). 높이 비율(y)로 저장된 요소도 이 값으로 옮깁니다
      top: el.offsetTop / w,
    }
  }

  function onPointerDown(e: PointerEvent<HTMLElement>, item: DecorItem) {
    if (!arranging || e.button > 0) return
    e.preventDefault()
    onSelect?.(item.id)
    e.currentTarget.focus({ preventScroll: true })
    e.currentTarget.setPointerCapture(e.pointerId)
    const s = shown(item)
    drag.current = {
      kind: 'move',
      id: item.id,
      px: e.clientX,
      py: e.clientY,
      x: s.x,
      top: bounds(e.currentTarget).top,
      moved: false,
    }
  }

  function onTurnDown(e: PointerEvent<HTMLElement>, item: DecorItem) {
    e.preventDefault()
    e.stopPropagation()
    const itemEl = e.currentTarget.closest<HTMLElement>('[data-decor-item]')!
    const r = itemEl.getBoundingClientRect()
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { kind: 'turn', id: item.id, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }
  }

  function onPointerMove(e: PointerEvent<HTMLElement>) {
    const d = drag.current
    if (!d) return
    if (d.kind === 'move') {
      const el = e.currentTarget.closest<HTMLElement>('[data-decor-item]')!
      const { w, hx, clampTop } = bounds(el)
      const dx = e.clientX - d.px
      const dy = e.clientY - d.py
      if (!d.moved && Math.hypot(dx, dy) < 3) return
      d.moved = true
      setDraft((prev) => ({
        ...prev,
        [d.id]: { x: clampRatio(d.x + dx / w, hx), top: clampTop(d.top + dy / w) },
      }))
    } else {
      // 손잡이는 요소 위쪽에 있으므로 위쪽을 0도로 셉니다
      const deg = (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) * 180) / Math.PI + 90
      setDraft((prev) => ({ ...prev, [d.id]: { rot: normalizeRot(deg) } }))
    }
  }

  function onPointerUp() {
    const d = drag.current
    drag.current = null
    if (!d) return
    const patch = draft[d.id]
    if (patch && (d.kind === 'turn' || d.moved)) onPlace?.(d.id, patch)
    setDraft((prev) => {
      const next = { ...prev }
      delete next[d.id]
      return next
    })
  }

  function onKeyDown(e: KeyboardEvent<HTMLElement>, item: DecorItem) {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      window.clearTimeout(keyTimer.current)
      pendingKey.current = null
      onRemove?.(item.id)
      onSelect?.(null)
      if (returnFocusId) document.getElementById(returnFocusId)?.focus()
      return
    }
    if (e.key === 'Escape') {
      onSelect?.(null)
      return
    }
    const s = shown(item)
    const b = bounds(e.currentTarget)
    const patch = nudge({ x: s.x, top: s.top ?? b.top, rot: s.rot }, e.key, e.shiftKey)
    if (!patch) return
    e.preventDefault()
    onSelect?.(item.id)
    // 쪽 밖으로 나가지 않게 요소 크기만큼 안쪽으로
    if (patch.x !== undefined) patch.x = clampRatio(patch.x, b.hx)
    if (patch.top !== undefined) patch.top = b.clampTop(patch.top)
    const merged = { ...draft[item.id], ...patch }
    setDraft((prev) => ({ ...prev, [item.id]: merged }))
    pendingKey.current = { id: item.id, patch: merged }
    window.clearTimeout(keyTimer.current)
    keyTimer.current = window.setTimeout(flushKeys, KEY_SAVE_DELAY)
  }

  return (
    <div className={styles.layer} ref={layerRef} data-arranging={arranging ? '' : undefined}>
      {arranging && (
        <span id={hintId} className="sr-only">
          화살표로 옮기고, Shift와 함께 누르면 크게 옮겨요. 대괄호 키로 돌리고, Delete로 떼요.
        </span>
      )}
      {here.map((item) => {
        const s = shown(item)
        const selected = arranging && selectedId === item.id
        const style = {
          '--x': `${s.x * 100}%`,
          // top이 있으면 쪽 너비 기준이라 쪽 높이가 바뀌어도 자리가 그대로입니다
          '--y': s.top === undefined ? `${s.y * 100}%` : `calc(${s.top} * 100cqw)`,
          '--rot': `${s.rot}deg`,
        } as CSSProperties
        const art =
          item.type === 'stamp' ? (
            <Stamp stamp={item.stamp} />
          ) : (
            <Tape color={item.color} pattern={item.pattern} />
          )
        const cls = `${styles.item} ${item.type === 'tape' ? styles.tape : styles.stamp}`

        if (!arranging)
          return (
            <span
              key={item.id}
              role="img"
              aria-label={decorName(item)}
              className={cls}
              style={style}
            >
              {art}
            </span>
          )
        return (
          <button
            key={item.id}
            type="button"
            className={cls}
            style={style}
            data-decor-item=""
            data-no-swipe=""
            data-selected={selected ? '' : undefined}
            // 날짜별 쪽의 ←·→ 쪽 넘기기가 이 요소의 화살표 키를 가로채지 않게 합니다
            aria-roledescription="꾸미기"
            aria-label={decorName(item)}
            aria-describedby={hintId}
            aria-pressed={selected}
            onFocus={() => onSelect?.(item.id)}
            onBlur={flushKeys}
            onPointerDown={(e) => onPointerDown(e, item)}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onKeyDown={(e) => onKeyDown(e, item)}
          >
            {art}
            {selected && (
              <span
                className={styles.handle}
                aria-hidden="true"
                title="끌어서 돌리기"
                onPointerDown={(e) => onTurnDown(e, item)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              />
            )}
          </button>
        )
      })}
    </div>
  )
}
