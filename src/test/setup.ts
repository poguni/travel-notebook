import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Vitest 전역 모드를 쓰지 않으므로 테스트마다 그린 화면을 직접 지웁니다
afterEach(() => cleanup())
