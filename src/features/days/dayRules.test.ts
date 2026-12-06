import { describe, expect, it } from 'vitest'
import { fitSize } from '../../lib/photo'
import {
  MOODS,
  WEATHERS,
  cleanLines,
  isImageFile,
  linesForEdit,
  longDate,
  moveItem,
  photoSlots,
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
    expect(photoSlots(1, 3)).toEqual({ remaining: 2, canAdd: true, full: false, over: false })
    expect(photoSlots(3, 3)).toEqual({ remaining: 0, canAdd: false, full: true, over: false })
    // 제한을 줄여 이미 더 많은 경우: 보존하되 더 올릴 수 없음
    expect(photoSlots(5, 3)).toEqual({ remaining: 0, canAdd: false, full: true, over: true })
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
