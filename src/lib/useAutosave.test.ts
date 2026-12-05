import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readDraft, useAutosave } from './useAutosave'

const KEY = 'tn-draft:test'

function setup(save: (v: string[]) => Promise<void>, saved = ['a']) {
  return renderHook(
    ({ value }) => useAutosave({ draftKey: KEY, value, savedValue: saved, save, retryDelayMs: 10 }),
    { initialProps: { value: saved } },
  )
}

describe('자동 저장', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
  })
  afterEach(() => vi.useRealTimers())

  it('바뀌지 않았으면 저장하지 않는다', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    setup(save)
    await act(() => vi.advanceTimersByTimeAsync(2000))
    expect(save).not.toHaveBeenCalled()
  })

  it('입력을 멈추고 1초 뒤 마지막 값만 저장하고, 임시 보관을 지운다', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const { result, rerender } = setup(save)
    rerender({ value: ['ab'] })
    await act(() => vi.advanceTimersByTimeAsync(500))
    rerender({ value: ['abc'] })
    expect(readDraft(KEY)).toEqual(['abc'])
    await act(() => vi.advanceTimersByTimeAsync(999))
    expect(save).not.toHaveBeenCalled()
    await act(() => vi.advanceTimersByTimeAsync(1))
    expect(save).toHaveBeenCalledTimes(1)
    expect(save).toHaveBeenCalledWith(['abc'])
    expect(result.current.status).toBe('saved')
    expect(readDraft(KEY)).toBeNull()
  })

  it('실패하면 3번 더 시도하고, 그래도 안 되면 오류와 임시 보관을 남긴다', async () => {
    const save = vi.fn().mockRejectedValue(new Error('offline'))
    const { result, rerender } = setup(save)
    rerender({ value: ['b'] })
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(save).toHaveBeenCalledTimes(4)
    expect(result.current.status).toBe('error')
    expect(readDraft(KEY)).toEqual(['b'])

    // 다시 시도 버튼
    save.mockResolvedValue(undefined)
    await act(async () => {
      result.current.retry()
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(result.current.status).toBe('saved')
    expect(readDraft(KEY)).toBeNull()
  })

  it('인터넷이 다시 연결되면 저장한다', async () => {
    const save = vi.fn().mockRejectedValue(new Error('offline'))
    const { result, rerender } = setup(save)
    rerender({ value: ['c'] })
    await act(() => vi.advanceTimersByTimeAsync(5000))
    expect(result.current.status).toBe('error')
    save.mockResolvedValue(undefined)
    await act(async () => {
      window.dispatchEvent(new Event('online'))
      await vi.advanceTimersByTimeAsync(0)
    })
    expect(result.current.status).toBe('saved')
  })

  it('1초가 지나기 전에 화면을 떠나도 저장한다', async () => {
    const save = vi.fn().mockResolvedValue(undefined)
    const { rerender, unmount } = setup(save)
    rerender({ value: ['d'] })
    unmount()
    await act(() => vi.advanceTimersByTimeAsync(0))
    expect(save).toHaveBeenCalledWith(['d'])
  })
})
