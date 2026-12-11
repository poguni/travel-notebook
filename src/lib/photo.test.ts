import { describe, expect, it } from 'vitest'
import { fitSize, isPhotoQuality, PHOTO_QUALITIES } from './photo'

describe('사진 화질', () => {
  it('세 단계의 긴 변은 1600 · 2048 · 2560px', () => {
    expect(Object.values(PHOTO_QUALITIES).map((q) => q.maxSize)).toEqual([1600, 2048, 2560])
  })
  it('아는 값만 화질로 받습니다', () => {
    expect(isPhotoQuality('best')).toBe(true)
    expect(isPhotoQuality('ultra')).toBe(false)
    expect(isPhotoQuality(null)).toBe(false)
  })
  it('고른 화질의 긴 변까지만 줄이고 키우지는 않습니다', () => {
    expect(fitSize(3000, 2000, PHOTO_QUALITIES.best.maxSize)).toEqual({ width: 2560, height: 1707 })
    expect(fitSize(800, 600, PHOTO_QUALITIES.best.maxSize)).toEqual({ width: 800, height: 600 })
  })
})
