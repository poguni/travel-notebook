import { describe, expect, it } from 'vitest'
import { ImportError, parseImportFile, totalRows } from './importData'

const file = (over: Record<string, unknown> = {}, tables: Record<string, unknown> = {}) =>
  JSON.stringify({
    app: 'travel-notebook',
    format: 2,
    exported_at: '2026-12-17T01:00:00.000Z',
    user_id: 'u1',
    tables: { tn_trips: [{ id: 't1', title: '오사카' }], ...tables },
    ...over,
  })

describe('parseImportFile', () => {
  it('내보낸 파일을 읽고, 없는 표는 빈 목록으로 봅니다', () => {
    const parsed = parseImportFile(file())
    expect(parsed.exportedAt).toBe('2026-12-17T01:00:00.000Z')
    expect(parsed.userId).toBe('u1')
    expect(parsed.tables.tn_trips).toEqual([{ id: 't1', title: '오사카' }])
    expect(parsed.tables.tn_visits).toEqual([])
    expect(totalRows(parsed)).toBe(1)
  })

  it('여행기록의 읽기용 칸 region_name은 빼고, 다른 칸은 그대로 둡니다', () => {
    const parsed = parseImportFile(
      file({}, { tn_visits: [{ id: 'v1', region_code: '11110', region_name: '종로구' }] }),
    )
    expect(parsed.tables.tn_visits).toEqual([{ id: 'v1', region_code: '11110' }])
  })

  it('처음 형식(format 1) 파일도 읽습니다', () => {
    expect(parseImportFile(file({ format: 1 })).tables.tn_trips).toHaveLength(1)
  })

  it.each([
    ['JSON이 아닌 글', '{ 망가진', 'JSON 파일이 아니에요'],
    ['다른 앱의 파일', file({ app: 'other' }), '여행 수첩에서 내보낸 파일이 아니에요'],
    ['표가 없는 파일', file({ tables: null }), '여행 수첩에서 내보낸 파일이 아니에요'],
    ['모르는 형식', file({ format: 99 }), '읽을 수 없는 파일 형식'],
    ['목록이 아닌 표', file({}, { tn_days: {} }), '쪽 목록이 망가져'],
    ['id가 없는 행', file({}, { tn_places: [{ name: 'x' }] }), '장소 목록이 망가져'],
  ])('%s는 알맞은 문구로 막습니다', (_, text, message) => {
    expect(() => parseImportFile(text)).toThrow(ImportError)
    expect(() => parseImportFile(text)).toThrow(message)
  })
})
