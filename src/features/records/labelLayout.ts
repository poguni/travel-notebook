// 지도 이름표 겹침 줄이기 (개발 보고서 v2 업데이트 계획): 중요한 이름표부터 자리를 잡고,
// 앞서 놓인 이름표나 도장·핀·스티커와 겹치면 아래·위·옆으로 밀어 보고, 그래도 겹치면 숨깁니다.
// 숨긴 이름은 지역 목록과 지역에 마우스를 올렸을 때의 이름(title)으로 볼 수 있습니다.
// 도장·핀·스티커끼리도 같은 방식으로 조금 밀어 보고, 그래도 겹치면 작은 지역 쪽을 숨깁니다(layoutMarks).

/** 이름표 글자 크기 (지도 좌표). RecordsPage.module.css의 .labels text와 같아야 합니다 */
export const LABEL_FONT = 11

/** 지도 위 네모 (지도 좌표) */
export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

export interface LabelItem {
  code: string
  text: string
  /** 지역의 표시 점 (도장·핀을 놓는 곳, 지도 좌표) */
  x: number
  y: number
  /** 클수록 먼저 자리를 잡습니다: 고른 곳 2, 다녀온 곳 1, 나머지 0 */
  rank: number
  /** 지역 넓이. 같은 순위면 넓은 지역이 먼저 (작은 쪽이 밀리거나 숨음) */
  area: number
  /** 이 지역에 그린 표시가 차지하는 곳 (표시 점 기준). 있으면 그 둘레에 이름을 둡니다 */
  mark?: Box
}

/** 글자 폭 어림: 한글·한자는 글자 크기만큼, 그 밖(영문·숫자·공백)은 0.6배 */
export function labelWidth(text: string, font = LABEL_FONT): number {
  let w = 0
  for (const ch of text)
    w += /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af\u4e00-\u9fff]/.test(ch) ? 1 : 0.6
  return w * font
}

/** 글자 기준선 위로 차지하는 높이 (글자 크기 배율). 브라우저에서 잰 Noto Sans KR 글자 상자와 맞춥니다 */
const ASCENT = 1.2

/** 표시에 딱 붙인 자리가 계산 오차로 겹침으로 잡히지 않게 조금 더 띄웁니다 */
const EDGE = 0.5

/** 이름표 둘레 여유 (지도 좌표) */
const GAP = 2

/** 글자 기준선 가운데 (x, y)에 놓은 이름표의 네모 (여유 포함) */
function boxOf(x: number, y: number, w: number, font: number): Box {
  return {
    left: x - w / 2 - GAP,
    right: x + w / 2 + GAP,
    top: y - font * ASCENT - GAP,
    bottom: y + font * 0.25 + GAP,
  }
}

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/**
 * 표시 크기 (표시 점 기준, 지도 좌표). AtlasMap의 RegionMark 모양과 맞춥니다.
 * k는 표시 배율입니다. 색칠은 지역 자체를 칠하므로 표시가 없습니다.
 */
export function markBox(mark: 'stamp' | 'pin' | 'sticker', k: number): Box {
  // 도장: 반지름 15 + 흔들림 4, 핀: 몸통(폭 18·높이 24)과 오른쪽 위 횟수 동그라미,
  // 스티커: 반지름 14 동그라미를 좌우 10씩 겹쳐 3장까지
  const [l, t, r, b] =
    mark === 'stamp' ? [19, 19, 19, 19] : mark === 'pin' ? [9, 33, 17, 0] : [24, 14, 24, 14]
  return { left: -l * k, top: -t * k, right: r * k, bottom: b * k }
}

/** 이름표를 놓아 볼 자리 (글자 기준선 가운데), 앞의 것부터 */
function candidates(it: LabelItem, w: number, font: number): [number, number][] {
  const line = font * (ASCENT + 0.25) + GAP * 2 // 위아래로 밀 때 두 이름표 상자가 딱 떨어지는 거리
  const m = it.mark
  if (m) {
    const below = it.y + m.bottom + font * ASCENT + GAP + EDGE
    const above = it.y + m.top - font * 0.25 - GAP - EDGE
    const middle = it.y + (font * (ASCENT - 0.25)) / 2 // 글자 상자 가운데가 표시 점 높이에 오게
    return [
      [it.x, below],
      [it.x, above],
      [it.x + m.right + w / 2 + GAP + EDGE, middle],
      [it.x + m.left - w / 2 - GAP - EDGE, middle],
      [it.x, below + line],
    ]
  }
  const y = it.y + 4
  const side = w + GAP * 2
  return [
    [it.x, y],
    [it.x, y + line],
    [it.x, y - line],
    [it.x + side, y],
    [it.x - side, y],
  ]
}

/**
 * 이름표 자리 정하기. 돌려준 Map에 없는 지역은 이름표를 숨깁니다.
 * - 이름표끼리, 그리고 이름표와 모든 표시(marks)가 겹치지 않게 놓습니다.
 * - 첫 자리(표시 아래, 표시가 없으면 표시 점 바로 아래) 말고는 지도(width×height) 밖으로 나가지 않습니다.
 * - 고른 곳은 가장 먼저 자리를 잡고, 빈자리가 없어도 첫 자리에 보입니다.
 */
export function layoutLabels(
  items: LabelItem[],
  width: number,
  height: number,
  font = LABEL_FONT,
): Map<string, { x: number; y: number }> {
  const order = [...items].sort((a, b) => b.rank - a.rank || b.area - a.area)
  const blocked: Box[] = items.flatMap((it) =>
    it.mark
      ? [
          {
            left: it.x + it.mark.left,
            top: it.y + it.mark.top,
            right: it.x + it.mark.right,
            bottom: it.y + it.mark.bottom,
          },
        ]
      : [],
  )
  const result = new Map<string, { x: number; y: number }>()
  for (const it of order) {
    const w = labelWidth(it.text, font)
    const tries = candidates(it, w, font)
    let spot: { x: number; y: number; box: Box } | null = null
    for (const [i, [x, y]] of tries.entries()) {
      const box = boxOf(x, y, w, font)
      const inside = box.left >= 0 && box.right <= width && box.top >= 0 && box.bottom <= height
      if (i > 0 && !inside) continue
      if (blocked.some((p) => overlaps(p, box))) continue
      spot = { x, y, box }
      break
    }
    if (!spot && it.rank >= 2) {
      const [x, y] = tries[0]
      spot = { x, y, box: boxOf(x, y, w, font) }
    }
    if (!spot) continue
    blocked.push(spot.box)
    result.set(it.code, { x: spot.x, y: spot.y })
  }
  return result
}

export interface MarkItem {
  code: string
  /** 지역의 표시 점 (지도 좌표) */
  x: number
  y: number
  /** 고른 곳이면 true: 가장 먼저 제자리에 놓여 늘 보입니다 */
  chosen: boolean
  /** 지역 넓이. 넓은 지역의 표시가 먼저 자리를 잡습니다 */
  area: number
}

/**
 * 다녀온 지역의 표시(도장·핀·스티커) 자리 정하기. 돌려준 Map에 없는 지역은 표시를 숨깁니다.
 * 다른 지역 표시와 겹치면 표시 크기의 절반만큼 여덟 방향으로 밀어 보고(지역을 크게 벗어나지 않게),
 * 그래도 겹치면 숨깁니다. 확대하면 사이가 벌어져 다시 보이고, 지역 목록에는 늘 나옵니다.
 * 한 지역에 여러 번 찍은 도장끼리 겹치는 것은 일부러 그린 모양이라 그대로 둡니다.
 */
export function layoutMarks(items: MarkItem[], mark: Box): Map<string, { x: number; y: number }> {
  const order = [...items].sort((a, b) => Number(b.chosen) - Number(a.chosen) || b.area - a.area)
  const dx = (mark.right - mark.left) / 2
  const dy = (mark.bottom - mark.top) / 2
  const tries: [number, number][] = [
    [0, 0],
    [0, dy],
    [0, -dy],
    [dx, 0],
    [-dx, 0],
    [dx, dy],
    [-dx, dy],
    [dx, -dy],
    [-dx, -dy],
  ]
  const placed: Box[] = []
  const result = new Map<string, { x: number; y: number }>()
  for (const it of order) {
    let spot: { x: number; y: number } | null = null
    for (const [ox, oy] of tries) {
      const x = it.x + ox
      const y = it.y + oy
      const box = {
        left: x + mark.left,
        top: y + mark.top,
        right: x + mark.right,
        bottom: y + mark.bottom,
      }
      if (placed.some((p) => overlaps(p, box))) continue
      spot = { x, y }
      placed.push(box)
      break
    }
    if (!spot && it.chosen) {
      spot = { x: it.x, y: it.y }
      placed.push({
        left: it.x + mark.left,
        top: it.y + mark.top,
        right: it.x + mark.right,
        bottom: it.y + mark.bottom,
      })
    }
    if (spot) result.set(it.code, spot)
  }
  return result
}
