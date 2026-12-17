import { strToU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { createZipWriter, photoZipEntries, photoZipFileName, safeName } from './photoZip'

describe('safeName', () => {
  it('파일 이름에 쓸 수 없는 글자를 바꾸고 끝의 점·빈칸을 지웁니다', () => {
    expect(safeName('도쿄/오사카: 먹방?')).toBe('도쿄_오사카_ 먹방_')
    expect(safeName('  여행.. ')).toBe('여행')
    expect(safeName('...')).toBe('이름 없음')
  })
})

describe('photoZipFileName', () => {
  it('기기 날짜로 이름을 짓습니다', () => {
    expect(photoZipFileName(new Date(2026, 11, 5))).toBe('travel-notebook-photos-2026-12-05.zip')
  })
})

describe('photoZipEntries', () => {
  const trips = [
    { id: 't2', title: '부산', start_date: '2026-11-01' },
    { id: 't1', title: '오사카', start_date: '2026-10-14' },
  ]
  const days = [
    { id: 'd1', date: '2026-10-14' },
    { id: 'd2', date: '2026-10-15' },
    { id: 'd3', date: '2026-11-01' },
  ]
  const photo = (id: string, trip_id: string, day_id: string, position: number, ext = 'webp') => ({
    id,
    trip_id,
    day_id,
    position,
    storage_path: `u/${trip_id}/${id}.${ext}`,
  })
  const visit = (over: Record<string, unknown>) => ({
    atlas: 'seoul',
    region_code: '11110',
    year: 2026,
    month: null,
    day: null,
    photo_path: null,
    ...over,
  })

  it('여행 시작일 순 폴더, 쪽 날짜·쪽 안의 순서로 이름을 짓고, 여행기록 사진은 지역 이름으로 모읍니다', () => {
    const entries = photoZipEntries(
      {
        trips,
        days,
        photos: [
          photo('p3', 't2', 'd3', 0, 'jpg'),
          photo('p2', 't1', 'd2', 0),
          photo('p1b', 't1', 'd1', 1),
          photo('p1a', 't1', 'd1', 0),
        ],
        visits: [
          visit({ month: 5, photo_path: 'u/v/a.webp' }),
          visit({ atlas: 'world', region_code: 'ZZ', photo_path: 'u/v/b.webp' }),
          visit({ photo_path: null }),
        ],
      },
      { seoul: new Map([['11110', '종로구']]), world: new Map() },
    )
    expect(entries).toEqual([
      { path: 'u/t1/p1a.webp', name: '2026-10-14 오사카/2026-10-14_01.webp' },
      { path: 'u/t1/p1b.webp', name: '2026-10-14 오사카/2026-10-14_02.webp' },
      { path: 'u/t1/p2.webp', name: '2026-10-14 오사카/2026-10-15_01.webp' },
      { path: 'u/t2/p3.jpg', name: '2026-11-01 부산/2026-11-01_01.jpg' },
      // 이름을 모르는 코드는 코드 그대로
      { path: 'u/v/b.webp', name: '여행기록/세계 ZZ 2026.webp' },
      { path: 'u/v/a.webp', name: '여행기록/서울 종로구 2026-05.webp' },
    ])
  })

  it('이름이 겹치면 번호를 붙입니다', () => {
    const entries = photoZipEntries(
      {
        trips: [
          { id: 'a', title: '제주', start_date: '2026-01-01' },
          { id: 'b', title: '제주', start_date: '2026-01-01' },
        ],
        days: [{ id: 'd', date: '2026-01-01' }],
        photos: [photo('x', 'a', 'd', 0), photo('y', 'b', 'd', 0)],
        visits: [visit({ photo_path: 'u/v/1.webp' }), visit({ photo_path: 'u/v/2.webp' })],
      },
      { seoul: new Map([['11110', '종로구']]) },
    )
    expect(entries.map((e) => e.name)).toEqual([
      '2026-01-01 제주/2026-01-01_01.webp',
      '2026-01-01 제주/2026-01-01_01 (2).webp',
      '여행기록/서울 종로구 2026.webp',
      '여행기록/서울 종로구 2026 (2).webp',
    ])
  })
})

describe('createZipWriter', () => {
  it('한글 이름과 내용을 그대로 담은 ZIP을 만듭니다', async () => {
    const writer = createZipWriter()
    writer.add('2026-10-14 오사카/2026-10-14_01.webp', strToU8('사진1'))
    writer.add('여행기록/서울 종로구 2026.webp', strToU8('사진2'))
    const blob = writer.finish()
    expect(blob.type).toBe('application/zip')
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()))
    expect(Object.keys(files)).toEqual([
      '2026-10-14 오사카/2026-10-14_01.webp',
      '여행기록/서울 종로구 2026.webp',
    ])
    expect(new TextDecoder().decode(files['여행기록/서울 종로구 2026.webp'])).toBe('사진2')
  })
})
