import { describe, expect, it } from 'vitest'
import { fitSize } from '../../lib/photo'
import {
  MOODS,
  WEATHERS,
  cleanLines,
  coordText,
  isImageFile,
  linesForEdit,
  longDate,
  moveItem,
  osmLink,
  photoSlots,
  shotSummary,
  shutterText,
  toggleStamp,
} from './dayRules'

describe('세 줄 기록', () => {
  it('제한만큼 입력 칸을 만들고, 더 써 둔 줄은 남긴다', () => {
    expect(linesForEdit([], 3)).toEqual(['', '', ''])
    expect(linesForEdit(['a'], 3)).toEqual(['a', '', ''])
    expect(linesForEdit(['a', 'b', 'c', 'd'], 3)).toEqual(['a', 'b', 'c', 'd'])
  })

  it('끝의 빈 줄만 빼고 저장한다', () => {
    expect(cleanLines(['a', '', 'c', '', ' '])).toEqual(['a', '', 'c'])
    expect(cleanLines(['', ''])).toEqual([])
  })
})

describe('사진 제한', () => {
  it('남은 자리와 제한 도달을 판정한다', () => {
    expect(photoSlots(1, 3)).toEqual({
      remaining: 2,
      room: 8,
      canAdd: true,
      full: false,
      over: false,
    })
    // 정한 장수를 채워도 하루 최대(9장)까지는 더 올릴 수 있음
    expect(photoSlots(3, 3)).toEqual({
      remaining: 0,
      room: 6,
      canAdd: true,
      full: true,
      over: false,
    })
    expect(photoSlots(5, 3)).toEqual({
      remaining: 0,
      room: 4,
      canAdd: true,
      full: true,
      over: true,
    })
    expect(photoSlots(9, 3)).toEqual({
      remaining: 0,
      room: 0,
      canAdd: false,
      full: true,
      over: true,
    })
  })

  it('사진 파일만 고른다 (형식을 모르는 HEIC 포함)', () => {
    expect(isImageFile({ type: 'image/jpeg', name: 'a.jpg' })).toBe(true)
    expect(isImageFile({ type: '', name: 'IMG_0001.HEIC' })).toBe(true)
    expect(isImageFile({ type: 'application/pdf', name: 'ticket.pdf' })).toBe(false)
    expect(isImageFile({ type: '', name: 'memo.txt' })).toBe(false)
  })

  it('사진 순서를 옮긴다', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
  })

  it('긴 변을 줄이되 작은 사진은 키우지 않는다', () => {
    expect(fitSize(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(fitSize(3000, 4000, 400)).toEqual({ width: 300, height: 400 })
    expect(fitSize(800, 600, 1600)).toEqual({ width: 800, height: 600 })
  })
})

describe('날짜 표시', () => {
  it('긴 날짜', () => {
    expect(longDate('2026-10-14')).toBe('2026년 10월 14일 수요일')
  })
})

describe('날씨·기분 도장', () => {
  it('날씨 7종은 DB의 날씨 코드와 같고, 기분은 5단계', () => {
    expect(WEATHERS.map(([code]) => code)).toEqual([
      'sunny',
      'partly',
      'cloudy',
      'rain',
      'snow',
      'wind',
      'fog',
    ])
    expect(MOODS).toHaveLength(5)
  })

  it('다른 도장을 누르면 바꾸고, 같은 도장을 다시 누르면 지운다', () => {
    expect(toggleStamp(null, 'rain')).toBe('rain')
    expect(toggleStamp('rain', 'sunny')).toBe('sunny')
    expect(toggleStamp('rain', 'rain')).toBeNull()
    expect(toggleStamp(4, 4)).toBeNull()
  })
})

describe('사진 촬영 정보 표시', () => {
  it('셔터 속도는 1초보다 짧으면 분수로', () => {
    expect(shutterText(1 / 120)).toBe('1/120초')
    expect(shutterText(0.5)).toBe('1/2초')
    expect(shutterText(2)).toBe('2초')
    expect(shutterText(1.5)).toBe('1.5초')
  })
  it('촬영 설정 한 줄은 있는 값만 이어 붙인다', () => {
    const full = { camera: 'Apple iPhone 15 Pro', f_number: 1.78, exposure_time: 1 / 120, iso: 100 }
    expect(shotSummary(full)).toBe('Apple iPhone 15 Pro · f/1.8 · 1/120초 · ISO 100')
    expect(shotSummary({ ...full, camera: null, iso: null })).toBe('f/1.8 · 1/120초')
    expect(shotSummary({ camera: null, f_number: null, exposure_time: null, iso: null })).toBe('')
  })
  it('위치는 도 단위와 방위로, 지도 링크는 OpenStreetMap', () => {
    expect(coordText(34.687319, 135.525914)).toBe('34.68732°N, 135.52591°E')
    expect(coordText(-33.8678, -151.21)).toBe('33.86780°S, 151.21000°W')
    expect(osmLink(34.5, 135.5)).toBe(
      'https://www.openstreetmap.org/?mlat=34.5&mlon=135.5#map=16/34.5/135.5',
    )
  })
})
