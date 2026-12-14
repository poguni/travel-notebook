import { describe, expect, it } from 'vitest'
import exifr from 'exifr'
import { exifSegment, OSAKA_EXIF } from '../test/exifJpeg'
import {
  EMPTY_PHOTO_INFO,
  EXIF_TAGS,
  fitSize,
  halvingSteps,
  isOldThumb,
  isPhotoQuality,
  PHOTO_QUALITIES,
  thumbPathFor,
  toPhotoInfo,
} from './photo'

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

describe('사진 촬영 정보', () => {
  it('실제 EXIF에서 시각·카메라·촬영 설정·위치를 읽는다', async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, ...exifSegment(OSAKA_EXIF), 0xff, 0xd9])
    const info = toPhotoInfo(await exifr.parse(jpeg.buffer, { pick: EXIF_TAGS }))
    expect(info.camera).toBe('Apple iPhone 15 Pro')
    expect(info.f_number).toBeCloseTo(1.78)
    expect(info.exposure_time).toBeCloseTo(1 / 120)
    expect(info.iso).toBe(100)
    expect(info.taken_at).not.toBeNull()
    expect(info.lat).toBeCloseTo(34.68732, 4)
    expect(info.lng).toBeCloseTo(135.52591, 4)
  })
  it('남반구·서반구 좌표는 음수', () => {
    const info = toPhotoInfo({
      GPSLatitude: [33, 52, 4],
      GPSLatitudeRef: 'S',
      GPSLongitude: [151, 12, 36],
      GPSLongitudeRef: 'W',
    })
    expect(info.lat).toBeCloseTo(-33.8678, 3)
    expect(info.lng).toBeCloseTo(-151.21, 2)
  })
  it('제조사가 기종 이름에 들어 있으면 한 번만 쓴다', () => {
    expect(toPhotoInfo({ Make: 'Canon', Model: 'Canon EOS R6' }).camera).toBe('Canon EOS R6')
    expect(toPhotoInfo({ Make: 'samsung', Model: 'SM-S921N' }).camera).toBe('samsung SM-S921N')
    expect(toPhotoInfo({ Model: 'X100V' }).camera).toBe('X100V')
  })
  it('0·0 좌표나 잘못된 값은 버린다', () => {
    expect(toPhotoInfo({ latitude: 0, longitude: 0 })).toMatchObject({ lat: null, lng: null })
    expect(toPhotoInfo({ latitude: 95, longitude: 10 })).toMatchObject({ lat: null, lng: null })
    expect(toPhotoInfo({ FNumber: 0, ISO: -1, ExposureTime: 'x' })).toEqual(EMPTY_PHOTO_INFO)
    expect(toPhotoInfo(undefined)).toEqual(EMPTY_PHOTO_INFO)
  })
})

describe('썸네일', () => {
  it('크게 줄일 때는 반씩 줄이다가 마지막에 맞춘다', () => {
    expect(halvingSteps(4000, 800)).toEqual([2000, 1000, 800])
    expect(halvingSteps(1600, 800)).toEqual([800])
    expect(halvingSteps(1200, 800)).toEqual([800])
    expect(halvingSteps(800, 800)).toEqual([800])
  })
  it('800px 썸네일은 경로에 _thumb800을 붙이고, 예전 썸네일과 구분한다', () => {
    expect(thumbPathFor('u/t/abc.webp', 'webp')).toBe('u/t/abc_thumb800.webp')
    expect(thumbPathFor('u/t/abc.jpg', 'webp')).toBe('u/t/abc_thumb800.webp')
    expect(isOldThumb('u/t/abc_thumb.webp')).toBe(true)
    expect(isOldThumb('u/t/abc_thumb800.jpg')).toBe(false)
  })
})
