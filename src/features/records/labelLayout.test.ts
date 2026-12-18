import { describe, expect, it } from 'vitest'
import seoul from '../../../public/atlas/seoul.json'
import world from '../../../public/atlas/world.json'
import { buildShape, type AtlasTopology } from './atlasGeo'
import {
  LABEL_FONT,
  labelWidth,
  layoutLabels,
  layoutMarks,
  markBox,
  type LabelItem,
} from './labelLayout'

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
      { l: p.x - w / 2, r: p.x + w / 2, t: p.y - LABEL_FONT * 1.2, b: p.y + LABEL_FONT * 0.25 },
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
  // 표시가 없는 이름표는 표시 점 4 아래가 기준선입니다
  it('겹치지 않으면 표시 점 바로 아래에 둔다', () => {
    const spots = layoutLabels([item('가', 50, 50), item('나', 150, 50)], 300, 200)
    expect(spots.get('가')).toEqual({ x: 50, y: 54 })
    expect(spots.get('나')).toEqual({ x: 150, y: 54 })
  })

  it('겹치면 작은 지역의 이름표를 위아래로 민다', () => {
    const spots = layoutLabels(
      [item('작은', 100, 50, 0, 10), item('큰', 102, 51, 0, 500)],
      300,
      200,
    )
    expect(spots.get('큰')).toEqual({ x: 102, y: 55 })
    expect(Math.abs(spots.get('작은')!.y - 54)).toBeGreaterThan(LABEL_FONT)
    expect(overlapCount([item('작은', 0, 0), item('큰', 0, 0)], spots)).toBe(0)
  })

  it('다녀온 곳은 넓이와 상관없이 먼저 자리를 잡는다', () => {
    const spots = layoutLabels(
      [item('다녀옴', 100, 50, 1, 1), item('넓음', 100, 50, 0, 999)],
      300,
      200,
    )
    expect(spots.get('다녀옴')).toEqual({ x: 100, y: 54 })
  })

  it('밀 자리가 없으면 숨기고, 고른 곳은 넓은 지역보다 먼저 보인다', () => {
    // 지도가 이름표 하나 크기라 밀 곳이 없습니다
    const small = layoutLabels([item('갑', 20, 8, 0, 9), item('을', 20, 8, 0, 1)], 40, 16)
    expect([...small.keys()]).toEqual(['갑'])
    const chosen = layoutLabels([item('갑', 20, 8, 0, 9), item('을', 20, 8, 2, 1)], 40, 16)
    expect([...chosen.keys()]).toEqual(['을'])
  })

  it('민 이름표는 지도 밖으로 나가지 않는다', () => {
    const spots = layoutLabels([item('위', 20, 6, 0, 9), item('아래', 20, 6, 0, 1)], 300, 200)
    const p = spots.get('아래')!
    expect(p.y - LABEL_FONT).toBeGreaterThanOrEqual(0)
  })

  it('다녀온 곳이 없는 서울 지도의 구 이름 25개가 모두 겹치지 않고 보인다', () => {
    const shape = buildShape('seoul', seoul as unknown as AtlasTopology)
    const items = shape.regions.map((r) => ({ ...item(r.code, r.x, r.y, 0, r.area), text: r.name }))
    const spots = layoutLabels(items, shape.width, shape.height)
    expect(overlapCount(items, spots)).toBe(0)
    expect(spots.size).toBe(25)
  })
})

describe('layoutLabels와 도장', () => {
  const stamp = markBox('stamp', 1)

  it('도장이 있으면 이름표를 도장 바로 아래에 둔다', () => {
    const spots = layoutLabels([{ ...item('종로구', 100, 100, 1), mark: stamp }], 300, 300)
    const p = spots.get('종로구')!
    expect(p.x).toBe(100)
    expect(p.y - LABEL_FONT * 1.2).toBeGreaterThanOrEqual(100 + stamp.bottom)
  })

  it('다른 지역 도장에 덮이는 이름표는 옆으로 밀거나 숨긴다', () => {
    // '중구' 이름표 자리(점 바로 아래)에 이웃 '종로구'의 도장이 있습니다
    const items = [{ ...item('종로구', 100, 105, 1), mark: stamp }, item('중구', 100, 95, 0, 999)]
    const spots = layoutLabels(items, 300, 300)
    expect(spots.get('중구')).not.toEqual({ x: 100, y: 99 })
    expect(markOverlaps(items, spots)).toEqual([])
  })

  it('세계 지도에서 다녀온 유럽 나라에 도장을 찍어도 이름표가 도장·이름표와 겹치지 않는다', () => {
    const shape = buildShape('world', world as unknown as AtlasTopology)
    const codes = ['FR', 'BE', 'NL', 'LU', 'DE', 'CH', 'AT', 'LI', 'CZ']
    const box = markBox('stamp', 0.6)
    const items = shape.regions
      .filter((r) => codes.includes(r.code))
      .map((r) => ({
        code: r.code,
        text: r.name,
        x: r.x,
        y: r.y,
        rank: 1,
        area: r.area,
        mark: box,
      }))
    expect(items.length).toBeGreaterThanOrEqual(8)
    const spots = layoutLabels(items, shape.width, shape.height)
    expect(overlapCount(items, spots)).toBe(0)
    expect(markOverlaps(items, spots)).toEqual([])
    expect(spots.has('FR')).toBe(true) // 가장 넓은 프랑스는 보입니다
  })

  it('서울 지도에 도장 9개를 찍어도 구 이름이 도장·이름표와 겹치지 않는다', () => {
    const shape = buildShape('seoul', seoul as unknown as AtlasTopology)
    const visited = [
      '11110',
      '11140',
      '11170',
      '11200',
      '11215',
      '11230',
      '11290',
      '11410',
      '11440',
    ]
    const items = shape.regions.map((r) => ({
      code: r.code,
      text: r.name,
      x: r.x,
      y: r.y,
      rank: visited.includes(r.code) ? 1 : 0,
      area: r.area,
      mark: visited.includes(r.code) ? stamp : undefined,
    }))
    const spots = layoutLabels(items, shape.width, shape.height)
    expect(overlapCount(items, spots)).toBe(0)
    expect(markOverlaps(items, spots)).toEqual([])
    for (const code of visited) expect(spots.has(code)).toBe(true) // 다녀온 구 이름은 모두 보입니다
  })
})

describe('layoutMarks', () => {
  const stamp = markBox('stamp', 1) // 가로·세로 38
  const mk = (code: string, x: number, y: number, area = 100, chosen = false) => ({
    code,
    x,
    y,
    area,
    chosen,
  })
  /** 놓인 표시끼리 겹치는 쌍의 수 */
  const clashes = (spots: Map<string, { x: number; y: number }>) => {
    const ps = [...spots.values()]
    let n = 0
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++)
        if (Math.abs(ps[i].x - ps[j].x) < 38 && Math.abs(ps[i].y - ps[j].y) < 38) n++
    return n
  }

  it('겹치지 않으면 제자리에 둔다', () => {
    const spots = layoutMarks([mk('가', 0, 0), mk('나', 100, 0)], stamp)
    expect(spots.get('가')).toEqual({ x: 0, y: 0 })
    expect(spots.get('나')).toEqual({ x: 100, y: 0 })
  })

  it('조금 겹치면 작은 지역의 표시를 표시 크기의 절반 안에서 민다', () => {
    const spots = layoutMarks([mk('작은', 30, 0, 1), mk('큰', 0, 0, 999)], stamp)
    expect(spots.get('큰')).toEqual({ x: 0, y: 0 })
    const p = spots.get('작은')!
    expect(Math.abs(p.x - 30)).toBeLessThanOrEqual(19)
    expect(Math.abs(p.y)).toBeLessThanOrEqual(19)
    expect(clashes(spots)).toBe(0)
  })

  it('밀어도 겹치면 작은 지역의 표시를 숨기지만, 고른 곳은 늘 보인다', () => {
    const hidden = layoutMarks([mk('작은', 2, 2, 1), mk('큰', 0, 0, 999)], stamp)
    expect([...hidden.keys()]).toEqual(['큰'])
    const chosen = layoutMarks([mk('작은', 2, 2, 1, true), mk('큰', 0, 0, 999)], stamp)
    expect([...chosen.keys()]).toEqual(['작은'])
  })

  it('세계 지도에서 서유럽 나라 도장끼리 겹치지 않고, 넓은 프랑스·독일 도장은 보인다', () => {
    const shape = buildShape('world', world as unknown as AtlasTopology)
    const codes = ['FR', 'BE', 'NL', 'LU', 'DE', 'CH', 'AT', 'LI', 'CZ', 'IT', 'GB']
    const box = markBox('stamp', 0.6)
    const spots = layoutMarks(
      shape.regions
        .filter((r) => codes.includes(r.code))
        .map((r) => ({ code: r.code, x: r.x, y: r.y, area: r.area, chosen: false })),
      box,
    )
    const size = box.right - box.left
    const ps = [...spots.values()]
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++)
        expect(Math.abs(ps[i].x - ps[j].x) >= size || Math.abs(ps[i].y - ps[j].y) >= size).toBe(
          true,
        )
    expect(spots.has('FR')).toBe(true)
    expect(spots.has('DE')).toBe(true)
  })
})

/** 이름표가 (자기 것 포함) 도장 네모와 겹치는 쌍 */
function markOverlaps(items: LabelItem[], spots: Map<string, { x: number; y: number }>) {
  const pairs: string[] = []
  for (const it of items) {
    const p = spots.get(it.code)
    if (!p) continue
    const w = labelWidth(it.text)
    const l = {
      l: p.x - w / 2,
      r: p.x + w / 2,
      t: p.y - LABEL_FONT * 1.2,
      b: p.y + LABEL_FONT * 0.25,
    }
    for (const m of items) {
      if (!m.mark) continue
      const b = {
        l: m.x + m.mark.left,
        r: m.x + m.mark.right,
        t: m.y + m.mark.top,
        b: m.y + m.mark.bottom,
      }
      if (l.l < b.r && b.l < l.r && l.t < b.b && b.t < l.b) pairs.push(`${it.code}/${m.code}`)
    }
  }
  return pairs
}
