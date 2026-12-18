import { describe, expect, it } from 'vitest'
import {
  EXPORT_LONG_SIDE,
  exportSize,
  mapImageFileName,
  parseFontFaces,
  parseUnicodeRange,
  pickFontFaces,
} from './mapImage'

describe('지도 그림 크기', () => {
  it('여백을 둔 지도의 긴 변을 3600px로 맞춘다', () => {
    const s = exportSize(960, 420) // 세계 지도
    expect(s.pad).toBe(38)
    expect(s.width).toBe(EXPORT_LONG_SIDE)
    expect(s.height).toBe(Math.round((420 + 76) * s.scale))
    const seoul = exportSize(600, 500)
    expect(Math.max(seoul.width, seoul.height)).toBe(3600)
  })

  it('파일 이름에 지도와 날짜를 넣는다', () => {
    expect(mapImageFileName('seoul', new Date(2026, 11, 18))).toBe(
      'travel-notebook-map-seoul-2026-12-18.png',
    )
    expect(mapImageFileName('korea', new Date(2026, 11, 18), 2023)).toBe(
      'travel-notebook-map-korea-year2023-2026-12-18.png',
    )
  })
})

const CSS = `
/* [0] */
@font-face {
  font-family: 'Noto Sans KR';
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url(https://fonts.gstatic.com/a.woff2) format('woff2');
  unicode-range: U+c8f5-c8f6, U+c8fb;
}
/* [1] */
@font-face {
  font-family: 'Noto Sans KR';
  font-style: normal;
  font-weight: 400;
  src: url(https://fonts.gstatic.com/b.woff2) format('woff2');
  unicode-range: U+ac00-ac10, U+0000-00FF;
}
@font-face {
  font-family: 'Noto Sans KR';
  font-weight: 700;
  src: url(https://fonts.gstatic.com/c.woff2) format('woff2');
  unicode-range: U+0000-00FF;
}`

describe('그림에 넣을 글꼴 조각', () => {
  it('unicode-range를 범위로 읽는다', () => {
    expect(parseUnicodeRange('U+0000-00FF, U+0131, U+4??')).toEqual([
      [0, 0xff],
      [0x131, 0x131],
      [0x400, 0x4ff],
    ])
  })

  it('@font-face마다 글꼴·굵기·주소·범위를 읽는다', () => {
    const faces = parseFontFaces(CSS)
    expect(faces.map((f) => [f.family, f.weight, f.url])).toEqual([
      ['Noto Sans KR', '400', 'https://fonts.gstatic.com/a.woff2'],
      ['Noto Sans KR', '400', 'https://fonts.gstatic.com/b.woff2'],
      ['Noto Sans KR', '700', 'https://fonts.gstatic.com/c.woff2'],
    ])
    expect(faces[0].ranges).toEqual([
      [0xc8f5, 0xc8f6],
      [0xc8fb, 0xc8fb],
    ])
  })

  it('그림에 쓰인 글자가 든 조각만, 쓰인 굵기만 고른다', () => {
    const faces = parseFontFaces(CSS)
    const used = new Map([['noto sans kr|400', new Set([0xac00, 0x41])]]) // '가', 'A'
    expect(pickFontFaces(faces, used).map((f) => f.url)).toEqual([
      'https://fonts.gstatic.com/b.woff2',
    ])
    expect(pickFontFaces(faces, new Map())).toEqual([])
  })
})
