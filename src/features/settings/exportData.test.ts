import { describe, expect, it } from 'vitest'
import type { Tables } from '../../lib/database.types'
import {
  EXPORT_TABLES,
  exportFileName,
  exportSummary,
  withRegionNames,
  type ExportFile,
} from './exportData'

describe('exportFileName', () => {
  it('기기 날짜로 이름을 짓습니다', () => {
    expect(exportFileName(new Date(2026, 0, 5, 23, 30))).toBe('travel-notebook-2026-01-05.json')
  })
})

describe('exportSummary', () => {
  it('표마다 개수를 셉니다', () => {
    const tables = Object.fromEntries(
      EXPORT_TABLES.map((t) => [t, []]),
    ) as unknown as ExportFile['tables']
    tables.tn_trips = [{}, {}] as ExportFile['tables']['tn_trips']
    tables.tn_photos = [{}] as ExportFile['tables']['tn_photos']
    const file = { tables } as ExportFile
    expect(exportSummary(file)).toBe(
      '여행 2개, 쪽 0개, 사진 1장, 장소 0곳, 지출 0건, 준비물 0개, 일정 0개, 여행기록 0개',
    )
  })
})

describe('withRegionNames', () => {
  const visit = (atlas: string, region_code: string) =>
    ({ id: region_code, atlas, region_code, year: 2026 }) as Tables<'tn_visits'>
  const names = {
    seoul: new Map([['11110', '종로구']]),
    world: new Map([['JP', '일본']]),
  }

  it('지도 종류와 코드로 한글 이름을 찾아 region_code 바로 뒤에 넣습니다', () => {
    const [seoul, world] = withRegionNames([visit('seoul', '11110'), visit('world', 'JP')], names)
    expect(seoul.region_name).toBe('종로구')
    expect(world.region_name).toBe('일본')
    expect(Object.keys(seoul)).toEqual(['id', 'atlas', 'region_code', 'region_name', 'year'])
  })

  it('모르는 코드나 지도 종류는 null로 둡니다', () => {
    const out = withRegionNames([visit('seoul', '99999'), visit('mars', '11110')], names)
    expect(out.map((v) => v.region_name)).toEqual([null, null])
  })
})
