import { describe, expect, it } from 'vitest'
import { EXPORT_TABLES, exportFileName, exportSummary, type ExportFile } from './exportData'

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
