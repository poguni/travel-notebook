import { describe, expect, it } from 'vitest'
import { josa } from './josa'

describe('josa', () => {
  it('받침이 있으면 앞의 조사, 없으면 뒤의 조사를 고릅니다', () => {
    expect(josa('오사카성', '과', '와')).toBe('과')
    expect(josa('도쿄', '과', '와')).toBe('와')
    expect(josa('오늘의 동선', '을', '를')).toBe('을')
  })

  it("'으로/로'는 ㄹ 받침 뒤에서 '로'입니다", () => {
    expect(josa('서울', '으로', '로')).toBe('로')
    expect(josa('오사카성', '으로', '로')).toBe('으로')
    expect(josa('삿포로', '으로', '로')).toBe('로')
  })

  it('끝의 괄호를 건너뛰고 마지막 한글로 판단합니다', () => {
    expect(josa('DAY 1 · 12. 16. (화)', '을', '를')).toBe('를')
    expect(josa('DAY 2 · 12. 18. (목)', '을', '를')).toBe('을')
  })

  it('한글로 끝나지 않으면 받침이 없는 쪽을 씁니다', () => {
    expect(josa('Osaka', '과', '와')).toBe('와')
    expect(josa('', '을', '를')).toBe('를')
  })
})
