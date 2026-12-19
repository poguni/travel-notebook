/**
 * 낱말 끝의 받침에 맞는 조사를 고릅니다. 예: josa('오사카성', '과', '와') → '과'
 * 끝의 괄호·따옴표·공백은 건너뛰고 마지막 한글로 판단합니다('(화)' → '화').
 * 한글로 끝나지 않으면 받침이 없는 쪽을 씁니다.
 * '으로/로'는 ㄹ 받침 뒤에서도 '로'입니다(예: 서울로).
 */
export function josa(word: string, withFinal: string, withoutFinal: string): string {
  const last = word.replace(/[\s)\]}'"’”]+$/u, '').slice(-1)
  const code = last.charCodeAt(0) - 0xac00
  if (!(code >= 0 && code <= 11171)) return withoutFinal
  const final = code % 28
  if (final === 0) return withoutFinal
  if (withoutFinal === '로' && final === 8) return '로'
  return withFinal
}
