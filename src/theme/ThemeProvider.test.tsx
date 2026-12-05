import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test } from 'vitest'
import { ThemePicker } from '../components/ThemePicker'
import { ThemeProvider } from './ThemeProvider'
import { THEME_STORAGE_KEY, readStoredTheme } from './themes'

function renderPicker() {
  return render(
    <ThemeProvider>
      <ThemePicker variant="inline" />
    </ThemeProvider>,
  )
}

beforeEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
  document.head.querySelectorAll('link[data-font-theme]').forEach((l) => l.remove())
})

describe('테마 전환', () => {
  test('저장된 테마가 없으면 종이 수첩이 선택되어 있다', () => {
    renderPicker()
    expect(screen.getByRole('button', { name: '수첩' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '여행' })).toHaveAttribute('aria-pressed', 'false')
  })

  test('버튼을 누르면 data-theme, 저장값, 선택 상태가 바뀐다', async () => {
    renderPicker()
    await userEvent.click(screen.getByRole('button', { name: '깜찍' }))
    expect(document.documentElement.dataset.theme).toBe('mallang')
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('mallang')
    expect(screen.getByRole('button', { name: '깜찍' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: '수첩' })).toHaveAttribute('aria-pressed', 'false')
  })

  test('현재 테마의 글꼴만 불러오고, 같은 테마를 다시 골라도 두 번 받지 않는다', async () => {
    renderPicker()
    await userEvent.click(screen.getByRole('button', { name: '여행' }))
    await userEvent.click(screen.getByRole('button', { name: '여행' }))
    const links = document.head.querySelectorAll('link[data-font-theme="voyage"]')
    expect(links).toHaveLength(1)
    expect(links[0].getAttribute('href')).toContain('Space+Mono')
    expect(document.head.querySelector('link[data-font-theme="mallang"]')).toBeNull()
  })

  test('잘못된 저장값은 무시하고 기본 테마를 쓴다', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    expect(readStoredTheme()).toBe('paper')
  })
})
