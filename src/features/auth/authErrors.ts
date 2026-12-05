// Supabase 인증 오류를 사용자에게 보여 줄 한국어 문장으로 바꿉니다.
// 오류 코드 목록: https://supabase.com/docs/guides/auth/debugging/error-codes

const MESSAGES: Record<string, string> = {
  invalid_credentials: '이메일 또는 비밀번호가 맞지 않아요.',
  email_not_confirmed: '메일함에서 가입 확인 링크를 먼저 눌러 주세요.',
  user_already_exists: '이미 가입된 이메일이에요. 로그인해 주세요.',
  email_exists: '이미 가입된 이메일이에요. 로그인해 주세요.',
  weak_password: '비밀번호가 너무 쉬워요. 더 길고 어렵게 정해 주세요.',
  same_password: '지금 쓰는 비밀번호와 다른 비밀번호를 정해 주세요.',
  email_address_invalid: '이메일 주소를 다시 확인해 주세요.',
  validation_failed: '입력한 내용을 다시 확인해 주세요.',
  over_email_send_rate_limit: '메일을 너무 자주 보냈어요. 잠시 뒤에 다시 시도해 주세요.',
  over_request_rate_limit: '요청이 너무 잦아요. 잠시 뒤에 다시 시도해 주세요.',
  session_not_found: '로그인이 끝났어요. 다시 로그인해 주세요.',
  flow_state_expired: '링크가 만료되었어요. 비밀번호 재설정 메일을 다시 받아 주세요.',
  flow_state_not_found: '링크가 만료되었어요. 비밀번호 재설정 메일을 다시 받아 주세요.',
  signup_disabled: '지금은 새로 가입할 수 없어요.',
}

const NETWORK = '인터넷 연결을 확인한 뒤 다시 시도해 주세요.'
const FALLBACK = '문제가 생겼어요. 잠시 뒤에 다시 시도해 주세요.'

interface ErrorLike {
  code?: string
  status?: number
  name?: string
}

export function authErrorMessage(error: unknown): string {
  if (!error || typeof error !== 'object') return FALLBACK
  const e = error as ErrorLike
  if (e.code && MESSAGES[e.code]) return MESSAGES[e.code]
  // 서버에 닿지 못한 경우 (오프라인 등)
  if (e.name === 'AuthRetryableFetchError' || e.name === 'TypeError' || e.status === 0) {
    return NETWORK
  }
  return FALLBACK
}

/** 비밀번호 규칙: 8자 이상 (Supabase 기본 최소값 6자보다 엄격하게) */
export const PASSWORD_MIN = 8

export function passwordProblem(password: string, confirm?: string): string | null {
  if (password.length < PASSWORD_MIN) return `비밀번호는 ${PASSWORD_MIN}자 이상으로 정해 주세요.`
  if (confirm !== undefined && password !== confirm) return '두 비밀번호가 서로 달라요.'
  return null
}
