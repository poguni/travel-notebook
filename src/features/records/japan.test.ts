import { describe, expect, it } from 'vitest'
import { JAPAN_AREAS, areaOfPref, matchesQuery, searchKey } from './japan'

describe('일본 지방 바로가기', () => {
  it('9개 지방이 47개 도도부현을 한 번씩 나눠 갖는다', () => {
    const prefs = JAPAN_AREAS.flatMap((a) => a.prefs)
    expect(prefs).toHaveLength(47)
    expect([...prefs].sort()).toEqual(
      Array.from({ length: 47 }, (_, i) => String(i + 1).padStart(2, '0')),
    )
    expect(areaOfPref('37')?.label).toBe('시코쿠')
    expect(areaOfPref('27')?.label).toBe('간사이')
    expect(areaOfPref('99')).toBeUndefined()
  })
})

describe('일본 지명 찾기', () => {
  it('사람마다 다르게 적는 한글 표기를 같게 본다', () => {
    expect(matchesQuery('타카야마', '다카야마')).toBe(true)
    expect(matchesQuery('마츠야마', '마쓰야마')).toBe(true)
    expect(matchesQuery('다카마츠', '다카마쓰')).toBe(true)
    expect(matchesQuery('토쿄', '도쿄')).toBe(true)
    expect(matchesQuery('꾜또', '교토')).toBe(true)
    expect(matchesQuery('후쿠 오카', '후쿠오카현')).toBe(true)
    expect(matchesQuery('오사카', '교토')).toBe(false)
  })

  it('로마자는 장음 부호와 대소문자를 가리지 않는다', () => {
    expect(matchesQuery('osaka', '오사카부', 'Ōsaka')).toBe(true)
    expect(matchesQuery('TAKAMATSU', '다카마쓰', 'Takamatsu')).toBe(true)
    expect(searchKey('Hokkaidō')).toBe('hokkaido')
  })

  it('찾는 말이 비어 있으면 모두 맞는다', () => {
    expect(matchesQuery('  ', '도쿄')).toBe(true)
  })
})
