import { describe, expect, test } from 'vitest'
import { authErrorMessage, passwordProblem } from './authErrors'

describe('authErrorMessage', () => {
  test('알려진 오류 코드는 한국어 문장으로 바꾼다', () => {
    expect(authErrorMessage({ code: 'invalid_credentials', status: 400 })).toBe(
      '이메일 또는 비밀번호가 맞지 않아요.',
    )
    expect(authErrorMessage({ code: 'email_not_confirmed' })).toContain('가입 확인 링크')
  })

  test('서버에 닿지 못하면 인터넷 연결 안내를 보여 준다', () => {
    expect(authErrorMessage({ name: 'AuthRetryableFetchError', status: 0 })).toContain(
      '인터넷 연결',
    )
    expect(authErrorMessage(new TypeError('Failed to fetch'))).toContain('인터넷 연결')
  })

  test('모르는 오류는 일반 안내를 보여 주고 영어 원문을 노출하지 않는다', () => {
    const msg = authErrorMessage({ code: 'something_new', message: 'Internal error' })
    expect(msg).toBe('문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요.')
    expect(authErrorMessage(null)).toBe(msg)
  })
})

describe('passwordProblem', () => {
  test('8자 미만이면 안내한다', () => {
    expect(passwordProblem('1234567')).toContain('8자 이상')
    expect(passwordProblem('12345678')).toBeNull()
  })

  test('확인 비밀번호가 다르면 안내한다', () => {
    expect(passwordProblem('abcdefgh', 'abcdefgx')).toBe('두 비밀번호가 서로 달라요.')
    expect(passwordProblem('abcdefgh', 'abcdefgh')).toBeNull()
  })
})
