// 일본 지도 (나라 아래 지역): 지방 바로가기와 지역 찾기 규칙.
// 도도부현·도시 데이터는 public/atlas/japan.json (scripts/build-atlas.mjs, scripts/japan-cities.mjs)

/** 지방 바로가기: 지도를 그 지방으로 확대하고, 지역 목록도 그 지방만 보여 줍니다 (북쪽부터) */
export const JAPAN_AREAS = [
  { key: 'hokkaido', label: '홋카이도', prefs: ['01'] },
  { key: 'tohoku', label: '도호쿠', prefs: ['02', '03', '04', '05', '06', '07'] },
  { key: 'kanto', label: '간토', prefs: ['08', '09', '10', '11', '12', '13', '14'] },
  { key: 'chubu', label: '주부', prefs: ['15', '16', '17', '18', '19', '20', '21', '22', '23'] },
  { key: 'kansai', label: '간사이', prefs: ['24', '25', '26', '27', '28', '29', '30'] },
  { key: 'chugoku', label: '주고쿠', prefs: ['31', '32', '33', '34', '35'] },
  { key: 'shikoku', label: '시코쿠', prefs: ['36', '37', '38', '39'] },
  { key: 'kyushu', label: '규슈', prefs: ['40', '41', '42', '43', '44', '45', '46'] },
  { key: 'okinawa', label: '오키나와', prefs: ['47'] },
] as const
export type JapanArea = (typeof JAPAN_AREAS)[number]['key']

export function isJapanArea(value: unknown): value is JapanArea {
  return JAPAN_AREAS.some((a) => a.key === value)
}

/** 도도부현 코드 → 지방 */
export function areaOfPref(pref: string): (typeof JAPAN_AREAS)[number] | undefined {
  return JAPAN_AREAS.find((a) => (a.prefs as readonly string[]).includes(pref))
}

// 한글 첫소리 묶음: 된소리·거센소리를 예사소리로 (ㄲㅋ→ㄱ, ㄸㅌ→ㄷ, ㅃㅍ→ㅂ, ㅉㅊ→ㅈ)
const INITIAL: Record<number, number> = { 1: 0, 15: 0, 4: 3, 16: 3, 8: 7, 17: 7, 13: 12, 14: 12 }

/**
 * 찾기용 글자: 일본 지명은 사람마다 적는 법이 달라(타카야마/다카야마, 마츠야마/마쓰야마, Ōsaka/osaka)
 * 첫소리의 예사소리·거센소리·된소리, 츠·쯔·쓰, 로마자의 장음 부호와 대소문자, 띄어쓰기를 같게 봅니다.
 */
export function searchKey(text: string): string {
  return [
    ...text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .normalize('NFC')
      .toLowerCase()
      .replace(/\s+/g, '')
      .replace(/[츠쯔]/g, '쓰'),
  ]
    .map((ch) => {
      const c = ch.charCodeAt(0) - 0xac00
      if (c < 0 || c > 11171) return ch
      const initial = Math.floor(c / 588)
      const to = INITIAL[initial]
      return to == null ? ch : String.fromCharCode(0xac00 + to * 588 + (c % 588))
    })
    .join('')
}

/** 이름(한글·로마자)에 찾는 말이 들어 있는지 */
export function matchesQuery(query: string, ...names: (string | undefined)[]): boolean {
  const q = searchKey(query)
  return !q || names.some((n) => !!n && searchKey(n).includes(q))
}
