import { describe, expect, it } from 'vitest'
import seoul from '../../../public/atlas/seoul.json'
import world from '../../../public/atlas/world.json'
import { buildShape, type AtlasTopology } from './atlasGeo'
import { LABEL_FONT, labelWidth, layoutLabels, type LabelItem } from './labelLayout'

const item = (code: string, x: number, y: number, rank = 0, area = 100): LabelItem => ({
  code,
  text: code,
  x,
  y,
  rank,
  area,
})

/** 놓인 이름표끼리 겹치는 쌍의 수 */
function overlapCount(items: LabelItem[], spots: Map<string, { x: number; y: number }>) {
  const boxes = items.flatMap((it) => {
    const p = spots.get(it.code)
    if (!p) return []
    const w = labelWidth(it.text)
    return [
      { l: p.x - w / 2, r: p.x + w / 2, t: p.y - LABEL_FONT * 0.85, b: p.y + LABEL_FONT * 0.25 },
    ]
  })
  let n = 0
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]
      const b = boxes[j]
      if (a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b) n++
    }
  return n
}

describe('labelWidth', () => {
  it('한글은 글자 크기만큼, 영문·숫자는 더 좁게 어림한다', () => {
    expect(labelWidth('종로구')).toBe(33)
    expect(labelWidth('AB')).toBeCloseTo(13.2)
  })
})

describe('layoutLabels', () => {
  it('겹치지 않으면 제자리에 둔다', () => {
    const spots = layoutLabels([item('가', 50, 50), item('나', 150, 50)], 300, 200)
    expect(spots.get('가')).toEqual({ x: 50, y: 50 })
    expect(spots.get('나')).toEqual({ x: 150, y: 50 })
  })

  it('겹치면 작은 지역의 이름표를 위아래로 민다', () => {
    const spots = layoutLabels(
      [item('작은', 100, 50, 0, 10), item('큰', 102, 51, 0, 500)],
      300,
      200,
    )
    expect(spots.get('큰')).toEqual({ x: 102, y: 51 })
    expect(Math.abs(spots.get('작은')!.y - 50)).toBeGreaterThan(LABEL_FONT)
    expect(overlapCount([item('작은', 0, 0), item('큰', 0, 0)], spots)).toBe(0)
  })

  it('다녀온 곳은 넓이와 상관없이 먼저 자리를 잡는다', () => {
    const spots = layoutLabels(
      [item('다녀옴', 100, 50, 1, 1), item('넓음', 100, 50, 0, 999)],
      300,
      200,
    )
    expect(spots.get('다녀옴')).toEqual({ x: 100, y: 50 })
  })

  it('밀 자리가 없으면 숨기고, 고른 곳은 넓은 지역보다 먼저 보인다', () => {
    // 지도가 이름표 하나 크기라 밀 곳이 없습니다
    const small = layoutLabels([item('갑', 20, 12, 0, 9), item('을', 20, 12, 0, 1)], 40, 16)
    expect([...small.keys()]).toEqual(['갑'])
    const chosen = layoutLabels([item('갑', 20, 12, 0, 9), item('을', 20, 12, 2, 1)], 40, 16)
    expect([...chosen.keys()]).toEqual(['을'])
  })

  it('민 이름표는 지도 밖으로 나가지 않는다', () => {
    const spots = layoutLabels([item('위', 20, 10, 0, 9), item('아래', 20, 10, 0, 1)], 300, 200)
    const p = spots.get('아래')!
    expect(p.y - LABEL_FONT).toBeGreaterThanOrEqual(0)
  })

  it('서울 지도의 구 이름 25개가 서로 겹치지 않는다', () => {
    const shape = buildShape('seoul', seoul as unknown as AtlasTopology)
    const items = shape.regions.map((r) => ({
      code: r.code,
      text: r.name,
      x: r.x,
      y: r.y + 4,
      rank: 0,
      area: r.area,
    }))
    const spots = layoutLabels(items, shape.width, shape.height)
    expect(overlapCount(items, spots)).toBe(0)
    expect(spots.size).toBeGreaterThanOrEqual(23) // 대부분은 보입니다
  })

  it('세계 지도에서 다녀온 유럽 나라 이름이 겹치지 않는다', () => {
    const shape = buildShape('world', world as unknown as AtlasTopology)
    const codes = ['FR', 'BE', 'NL', 'LU', 'DE', 'CH', 'AT', 'LI', 'CZ']
    const items = shape.regions
      .filter((r) => codes.includes(r.code))
      .map((r) => ({ code: r.code, text: r.name, x: r.x, y: r.y + 4, rank: 1, area: r.area }))
    expect(items.length).toBeGreaterThanOrEqual(8)
    const spots = layoutLabels(items, shape.width, shape.height)
    expect(overlapCount(items, spots)).toBe(0)
    // 가장 넓은 프랑스는 제자리
    const fr = items.find((i) => i.code === 'FR')!
    expect(spots.get('FR')).toEqual({ x: fr.x, y: fr.y })
  })
})
