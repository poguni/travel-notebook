// 테스트용 EXIF 조각 만들기: 카메라·촬영 설정·촬영 시각·GPS가 담긴 실제 TIFF 구조의 APP1 세그먼트
// (단위 테스트와 화면 테스트가 함께 씁니다)

export interface TestExif {
  make: string
  model: string
  /** 조리개 [분자, 분모] 예: [18, 10] → f/1.8 */
  fNumber: [number, number]
  /** 셔터 속도 [분자, 분모] 예: [1, 120] */
  exposureTime: [number, number]
  iso: number
  /** 'YYYY:MM:DD HH:MM:SS' */
  dateTimeOriginal: string
  /** 도·분·초, 남·서는 ref로 */
  lat: [number, number, number]
  latRef: 'N' | 'S'
  lng: [number, number, number]
  lngRef: 'E' | 'W'
}

type Entry =
  | { tag: number; type: 'ascii'; value: string }
  | { tag: number; type: 'short'; value: number }
  | { tag: number; type: 'long'; value: number }
  | { tag: number; type: 'rational'; value: [number, number][] }

const TYPE = { ascii: 2, short: 3, long: 4, rational: 5 } as const

function payloadOf(e: Entry): { count: number; bytes: number[] } {
  if (e.type === 'ascii') {
    const bytes = [...e.value].map((c) => c.charCodeAt(0)).concat(0)
    return { count: bytes.length, bytes }
  }
  if (e.type === 'short') return { count: 1, bytes: [e.value & 0xff, e.value >> 8, 0, 0] }
  if (e.type === 'long') {
    const v = e.value
    return { count: 1, bytes: [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff] }
  }
  const bytes: number[] = []
  for (const [n, d] of e.value)
    for (const v of [n, d])
      bytes.push(v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >>> 24) & 0xff)
  return { count: e.value.length, bytes }
}

/** IFD 하나의 크기 (항목 + 다음 IFD 자리 + 4바이트를 넘는 값) */
function ifdSize(entries: Entry[]): number {
  let extra = 0
  for (const e of entries) {
    const { bytes } = payloadOf(e)
    if (bytes.length > 4) extra += bytes.length + (bytes.length % 2)
  }
  return 2 + entries.length * 12 + 4 + extra
}

/** TIFF 안의 offset 위치에 IFD를 씁니다 (리틀 엔디언) */
function writeIfd(view: DataView, offset: number, entries: Entry[]) {
  let data = offset + 2 + entries.length * 12 + 4
  view.setUint16(offset, entries.length, true)
  entries.forEach((e, i) => {
    const at = offset + 2 + i * 12
    const { count, bytes } = payloadOf(e)
    view.setUint16(at, e.tag, true)
    view.setUint16(at + 2, TYPE[e.type], true)
    view.setUint32(at + 4, count, true)
    if (bytes.length <= 4) {
      bytes.forEach((b, j) => view.setUint8(at + 8 + j, b))
    } else {
      view.setUint32(at + 8, data, true)
      bytes.forEach((b, j) => view.setUint8(data + j, b))
      data += bytes.length + (bytes.length % 2)
    }
  })
  view.setUint32(offset + 2 + entries.length * 12, 0, true)
}

/** JPEG의 APP1(EXIF) 세그먼트 전체 (FF E1 + 길이 + "Exif\0\0" + TIFF) */
export function exifSegment(x: TestExif): Uint8Array {
  const exifIfd: Entry[] = [
    { tag: 0x829a, type: 'rational', value: [x.exposureTime] },
    { tag: 0x829d, type: 'rational', value: [x.fNumber] },
    { tag: 0x8827, type: 'short', value: x.iso },
    { tag: 0x9003, type: 'ascii', value: x.dateTimeOriginal },
  ]
  const gpsIfd: Entry[] = [
    { tag: 0x0001, type: 'ascii', value: x.latRef },
    { tag: 0x0002, type: 'rational', value: x.lat.map((v) => [Math.round(v * 100), 100]) },
    { tag: 0x0003, type: 'ascii', value: x.lngRef },
    { tag: 0x0004, type: 'rational', value: x.lng.map((v) => [Math.round(v * 100), 100]) },
  ]
  const ifd0 = (exifAt: number, gpsAt: number): Entry[] => [
    { tag: 0x010f, type: 'ascii', value: x.make },
    { tag: 0x0110, type: 'ascii', value: x.model },
    { tag: 0x8769, type: 'long', value: exifAt },
    { tag: 0x8825, type: 'long', value: gpsAt },
  ]
  const ifd0At = 8
  const exifAt = ifd0At + ifdSize(ifd0(0, 0))
  const gpsAt = exifAt + ifdSize(exifIfd)
  const tiffSize = gpsAt + ifdSize(gpsIfd)

  const tiff = new Uint8Array(tiffSize)
  const view = new DataView(tiff.buffer)
  tiff.set([0x49, 0x49, 0x2a, 0x00]) // "II*\0"
  view.setUint32(4, ifd0At, true)
  writeIfd(view, ifd0At, ifd0(exifAt, gpsAt))
  writeIfd(view, exifAt, exifIfd)
  writeIfd(view, gpsAt, gpsIfd)

  const header = [0x45, 0x78, 0x69, 0x66, 0, 0] // "Exif\0\0"
  const length = 2 + header.length + tiff.length
  const segment = new Uint8Array(2 + length)
  segment.set([0xff, 0xe1, length >> 8, length & 0xff, ...header])
  segment.set(tiff, 10)
  return segment
}

/** JPEG의 SOI(FF D8) 바로 뒤에 EXIF 세그먼트를 끼워 넣습니다. */
export function withExif(jpeg: Uint8Array, x: TestExif): Uint8Array {
  const seg = exifSegment(x)
  const out = new Uint8Array(jpeg.length + seg.length)
  out.set(jpeg.subarray(0, 2))
  out.set(seg, 2)
  out.set(jpeg.subarray(2), 2 + seg.length)
  return out
}

/** 오사카성 앞에서 아이폰으로 찍은 사진 */
export const OSAKA_EXIF: TestExif = {
  make: 'Apple',
  model: 'iPhone 15 Pro',
  fNumber: [178, 100],
  exposureTime: [1, 120],
  iso: 100,
  dateTimeOriginal: '2026:04:12 10:24:00',
  lat: [34, 41, 14.35],
  latRef: 'N',
  lng: [135, 31, 33.29],
  lngRef: 'E',
}
