// 여행 수첩 서비스 워커 (PWA, F-17)
// 빌드할 때 vite.config.ts의 pwaServiceWorker가 아래 두 값을 채워 dist/sw.js로 내보냅니다.
// - 앱 파일(화면 코드·글꼴 제외)과 지도 경계 파일은 설치할 때 미리 저장해 인터넷 없이도 열립니다.
// - 사진은 본 것만 저장하고, 오래된 것부터 지워 개수를 넘지 않게 합니다.
// - 여행 기록 데이터는 서비스 워커가 아니라 앱(app/offlineCache.ts)이 저장합니다.

const VERSION = '__TN_VERSION__'
const PRECACHE = /** @type {string[]} */ (JSON.parse('__TN_PRECACHE__'))

const APP_CACHE = `tn-app-${VERSION}`
const FONT_CACHE = 'tn-fonts'
const PHOTO_CACHE = 'tn-photos'
const PHOTO_LIMIT = 300

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(APP_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('tn-app-') && k !== APP_CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)

  // 화면 주소: 새 버전을 먼저 받고, 인터넷이 없으면 저장한 앱 첫 화면
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match('/index.html', { cacheName: APP_CACHE }).then((r) => r ?? Response.error()),
      ),
    )
    return
  }

  if (url.origin === self.location.origin) {
    // 지도 경계 파일: 저장한 것을 바로 쓰고 뒤에서 새로 받아 둡니다
    if (url.pathname.startsWith('/atlas/')) {
      event.respondWith(staleWhileRevalidate(request, APP_CACHE))
      return
    }
    // 앱 파일(이름에 내용 해시가 붙어 바뀌지 않음)과 아이콘: 저장한 것 먼저
    event.respondWith(
      caches
        .match(request, { ignoreVary: true })
        .then((hit) => hit ?? fetchAndPut(request, APP_CACHE)),
    )
    return
  }

  // 테마 글꼴 (Google Fonts)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(request, FONT_CACHE))
    return
  }

  // 사진: 임시 주소(token)는 매번 바뀌므로 token을 뺀 주소로 저장합니다
  if (url.pathname.includes('/storage/v1/object/sign/tn-photos/')) {
    event.respondWith(photo(request, url))
  }
  // 그 밖의 서버 요청(Supabase 데이터·로그인)은 건드리지 않습니다
})

async function fetchAndPut(request, cacheName) {
  const response = await fetch(request)
  if (response.ok) {
    const cache = await caches.open(cacheName)
    await cache.put(request, response.clone())
  }
  return response
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName)
  const hit = await cache.match(request, { ignoreVary: true })
  const fresh = fetch(request)
    .then((response) => {
      if (response.ok || response.type === 'opaque') void cache.put(request, response.clone())
      return response
    })
    .catch(() => hit ?? Response.error())
  return hit ?? fresh
}

async function photo(request, url) {
  const key = url.origin + url.pathname
  const cache = await caches.open(PHOTO_CACHE)
  const hit = await cache.match(key)
  if (hit) return hit
  // 저장 공간을 덜 차지하도록 CORS로 받아 봅니다 (안 되면 원래 요청 그대로)
  const response = await fetch(request.url, { mode: 'cors', credentials: 'omit' }).catch(() =>
    fetch(request),
  )
  if (response.ok) {
    await cache.put(key, response.clone())
    const keys = await cache.keys()
    // 먼저 넣은 것이 앞에 있으므로 앞에서부터 지웁니다
    await Promise.all(
      keys.slice(0, Math.max(0, keys.length - PHOTO_LIMIT)).map((k) => cache.delete(k)),
    )
  }
  return response
}
