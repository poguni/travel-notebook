import { describe, expect, it } from 'vitest'
import { DISPLAY_NAME_MAX, normalizeDisplayName } from './api'

describe('normalizeDisplayName', () => {
  it('앞뒤 공백을 빼고, 비면 null', () => {
    expect(normalizeDisplayName('  지윤 ')).toBe('지윤')
    expect(normalizeDisplayName('   ')).toBeNull()
  })
  it('DB 한도(40자)로 자릅니다', () => {
    expect(normalizeDisplayName('가'.repeat(50))).toHaveLength(DISPLAY_NAME_MAX)
  })
})
