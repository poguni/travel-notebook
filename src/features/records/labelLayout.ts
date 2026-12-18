// 지도 이름표 겹침 줄이기 (개발 보고서 v2 업데이트 계획): 중요한 이름표부터 자리를 잡고,
// 앞서 놓인 이름표와 겹치면 위·아래·옆으로 밀어 보고, 그래도 겹치면 숨깁니다.
// 숨긴 이름은 지역 목록과 지역에 마우스를 올렸을 때의 이름(title)으로 볼 수 있습니다.

/** 이름표 글자 크기 (지도 좌표). RecordsPage.module.css의 .labels text와 같아야 합니다 */
export const LABEL_FONT = 11

export interface LabelItem {
  code: string
  text: string
  /** 처음 놓을 글자 기준선 가운데 (지도 좌표) */
  x: number
  y: number
  /** 클수록 먼저 자리를 잡습니다: 고른 곳 2, 다녀온 곳 1, 나머지 0 */
  rank: number
  /** 지역 넓이. 같은 순위면 넓은 지역이 먼저 (작은 쪽이 밀리거나 숨음) */
  area: number
}

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

/** 글자 폭 어림: 한글·한자는 글자 크기만큼, 그 밖(영문·숫자·공백)은 0.6배 */
export function labelWidth(text: string, font = LABEL_FONT): number {
  let w = 0
  for (const ch of text)
    w += /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af\u4e00-\u9fff]/.test(ch) ? 1 : 0.6
  return w * font
}

/** 이름표 둘레 여유 (지도 좌표) */
const GAP = 2

function boxOf(x: number, y: number, w: number, font: number): Box {
  return {
    left: x - w / 2 - GAP,
    right: x + w / 2 + GAP,
    top: y - font * 0.85 - GAP,
    bottom: y + font * 0.25 + GAP,
  }
}

const overlaps = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/**
 * 이름표 자리 정하기. 돌려준 Map에 없는 지역은 이름표를 숨깁니다.
 * - 고른 곳은 가장 먼저 제자리에 놓이므로 늘 보입니다.
 * - 민 자리는 지도(width×height) 밖으로 나가지 않아야 합니다.
 */
export function layoutLabels(
  items: LabelItem[],
  width: number,
  height: number,
  font = LABEL_FONT,
): Map<string, { x: number; y: number }> {
  const order = [...items].sort((a, b) => b.rank - a.rank || b.area - a.area)
  const placed: Box[] = []
  const result = new Map<string, { x: number; y: number }>()
  // 위아래로 밀 때 두 이름표 상자(여유 포함)가 딱 떨어지는 거리
  const line = font * 1.1 + GAP * 2
  for (const it of order) {
    const w = labelWidth(it.text, font)
    const side = w + GAP * 2
    // 제자리, 아래, 위, 오른쪽, 왼쪽 순서로 빈자리를 찾습니다
    const tries: [number, number][] = [
      [0, 0],
      [0, line],
      [0, -line],
      [side, 0],
      [-side, 0],
    ]
    let spot: { x: number; y: number; box: Box } | null = null
    for (const [dx, dy] of tries) {
      const x = it.x + dx
      const y = it.y + dy
      const box = boxOf(x, y, w, font)
      const moved = dx !== 0 || dy !== 0
      const inside = box.left >= 0 && box.right <= width && box.top >= 0 && box.bottom <= height
      if (moved && !inside) continue
      if (placed.some((p) => overlaps(p, box))) continue
      spot = { x, y, box }
      break
    }
    if (!spot) continue
    placed.push(spot.box)
    result.set(it.code, { x: spot.x, y: spot.y })
  }
  return result
}
