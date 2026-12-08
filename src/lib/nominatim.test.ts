import { describe, expect, it, vi } from 'vitest'
import { MIN_GAP_MS, makeGeocoder } from './nominatim'

function setup() {
  let clock = 0
  const calls: { url: string; at: number }[] = []
  const fetchFn = vi.fn(async (url: string | URL | Request) => {
    calls.push({ url: String(url), at: clock })
    return new Response(
      JSON.stringify([
        {
          place_id: 1,
          name: '오사카성',
          display_name: '오사카성, 주오구, 오사카',
          lat: '34.687',
          lon: '135.526',
        },
      ]),
    )
  }) as unknown as typeof fetch
  const search = makeGeocoder({
    fetchFn,
    now: () => clock,
    sleep: async (ms) => {
      clock += ms
    },
  })
  return { search, calls, advance: (ms: number) => (clock += ms) }
}

describe('makeGeocoder', () => {
  it('결과를 짧은 이름·주소·좌표로 바꿉니다', async () => {
    const { search, calls } = setup()
    expect(await search('  오사카성 ')).toEqual([
      { id: '1', name: '오사카성', label: '오사카성, 주오구, 오사카', lat: 34.687, lng: 135.526 },
    ])
    const url = new URL(calls[0].url)
    expect(url.searchParams.get('q')).toBe('오사카성')
    expect(url.searchParams.get('format')).toBe('jsonv2')
    expect(url.searchParams.get('accept-language')).toBe('ko')
  })

  it('연달아 검색해도 요청 사이를 1초 이상 띄웁니다', async () => {
    const { search, calls } = setup()
    await Promise.all([search('가'), search('나'), search('다')])
    expect(calls.map((c) => c.at)).toEqual([0, MIN_GAP_MS, MIN_GAP_MS * 2])
  })

  it('1초가 지났으면 바로 묻습니다', async () => {
    const { search, calls, advance } = setup()
    await search('가')
    advance(1500)
    await search('나')
    expect(calls[1].at).toBe(1500)
  })

  it('같은 검색어는 다시 묻지 않습니다', async () => {
    const { search, calls } = setup()
    await search('오사카성')
    await search('오사카성 ')
    expect(calls).toHaveLength(1)
  })

  it('빈 검색어는 묻지 않습니다', async () => {
    const { search, calls } = setup()
    expect(await search('   ')).toEqual([])
    expect(calls).toHaveLength(0)
  })
})
