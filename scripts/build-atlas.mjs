// 여행기록 지도 데이터 만들기 (개발용). 사용: node scripts/build-atlas.mjs [seoul] [korea] [japan] [world]
//
// 원자료
// - 서울·우리나라: 통계청 SGIS 행정동 경계(공공누리 제1유형)를 가공한 vuski/admdongkor (CC BY 4.0).
//   행정동을 구·시군 단위로 합칩니다.
// - 세계: Natural Earth 1:10m Admin 0 Countries, 대한민국 관점(_kor, 퍼블릭 도메인).
//   분쟁 지역은 대한민국 정부 관점으로 나뉩니다(예: 크림반도는 우크라이나). 한글 이름은 NAME_KO를 씁니다.
// - 일본: Natural Earth 1:10m Admin 1 States, Provinces(퍼블릭 도메인)의 47개 도도부현(name_ko).
//   도시 점은 scripts/japan-cities.mjs에서 넣습니다.
// 단순하게 줄여 public/atlas/<이름>.json(TopoJSON)으로 씁니다.
// 원자료는 node_modules/.cache/atlas에 한 번만 내려받습니다.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import mapshaper from 'mapshaper'
import { JAPAN_CITIES } from './japan-cities.mjs'

const VERSION = 'ver20261001'
const SOURCES = {
  admdong: `https://raw.githubusercontent.com/vuski/admdongkor/master/${VERSION}/HangJeongDong_${VERSION}.geojson`,
  /** 셰이프파일은 여러 파일로 받습니다 (.shp 경로를 씀) */
  naturalEarth: ['shp', 'shx', 'dbf', 'prj'].map(
    (ext) =>
      `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/10m_cultural/ne_10m_admin_0_countries_kor.${ext}`,
  ),
  naturalEarthAdmin1: ['shp', 'shx', 'dbf', 'prj'].map(
    (ext) =>
      `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/10m_cultural/ne_10m_admin_1_states_provinces.${ext}`,
  ),
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const cacheDir = join(root, 'node_modules', '.cache', 'atlas')

/** 광역시·특별시·특별자치시는 한 곳으로 묶습니다 (행정동 sido 코드 → 이름) */
const METROS = {
  11: '서울',
  26: '부산',
  27: '대구',
  28: '인천',
  30: '대전',
  31: '울산',
  36: '세종',
}
/** 강원·경남에 같은 이름이 있는 군은 도 이름을 붙입니다 */
const SAME_NAMES = { 51820: '고성군 (강원)', 48820: '고성군 (경남)' }

/**
 * 우리나라 시·군 (PRD 9.7.1): 행정동 하나의 지역 코드와 이름.
 * - 광역시 등은 sido 코드 두 자리(서울 11, 부산 26 …)
 * - 2026년 전남광주통합특별시의 옛 광주광역시 자치구(122xx·123xx)는 '광주'로 묶고 옛 코드 29를 씀
 * - 일반구가 있는 시(수원시장안구 41111 …)는 시로 묶고 끝자리를 0으로 (수원시 41110)
 */
function koreaRegion({ sido, sgg, sggnm }) {
  if (METROS[sido]) return { code: sido, name: METROS[sido] }
  if (sido === '12' && /^12[23]/.test(sgg)) return { code: '29', name: '광주' }
  const city = /^(.+시)(.+구)$/.exec(sggnm)
  if (city) return { code: `${sgg.slice(0, 4)}0`, name: city[1] }
  return { code: sgg, name: SAME_NAMES[sgg] ?? sggnm }
}

/** 울릉군 (독도가 속한 군) */
const ULLEUNG = '47940'
/** 독도를 찾는 범위 (경도·위도). 동도·서도는 북위 37.24°, 동경 131.87° 언저리입니다 */
const DOKDO_BOX = { west: 131.8, east: 131.95, south: 37.2, north: 37.3 }
/**
 * 독도 키우기 배율. 동도·서도는 각각 300m 남짓이라 우리나라 지도(긴 변 560)에서는 0.3칸밖에 안 되어
 * 보이지 않으므로, 두 섬 가운데를 그대로 두고 모양을 이만큼 키워 그립니다 (위치는 원자료 그대로).
 */
const DOKDO_SCALE = 8

/**
 * 우리나라 지도에 독도 그리기: 작은 섬 빼기(2km² 미만)에서 빠지는 독도를 원자료에서 다시 가져와
 * 울릉군에 붙입니다. 원자료의 울릉읍(독도리 포함) 가운데 독도 범위에 든 섬을 씁니다.
 */
function addDokdo(fc, src) {
  const inBox = (ring) =>
    ring.every(
      ([x, y]) =>
        x >= DOKDO_BOX.west && x <= DOKDO_BOX.east && y >= DOKDO_BOX.south && y <= DOKDO_BOX.north,
    )
  const islands = src.features
    .filter((f) => f.properties.sgg === ULLEUNG)
    .flatMap((f) =>
      f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates,
    )
    .filter((poly) => inBox(poly[0]))
  if (islands.length === 0) throw new Error('원자료에서 독도를 찾지 못했습니다')
  const pts = islands.flatMap((poly) => poly[0])
  const cx = (Math.min(...pts.map((p) => p[0])) + Math.max(...pts.map((p) => p[0]))) / 2
  const cy = (Math.min(...pts.map((p) => p[1])) + Math.max(...pts.map((p) => p[1]))) / 2
  const grow = (poly) =>
    poly.map((ring) =>
      ring.map(([x, y]) => [cx + (x - cx) * DOKDO_SCALE, cy + (y - cy) * DOKDO_SCALE]),
    )
  const ulleung = fc.features.find((f) => f.properties.code === ULLEUNG)
  if (!ulleung) throw new Error('울릉군을 찾지 못했습니다')
  const g = ulleung.geometry
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates
  ulleung.geometry = { type: 'MultiPolygon', coordinates: [...polys, ...islands.map(grow)] }
  console.log(
    `독도 ${islands.length}개 섬을 울릉군에 붙임 (가운데 ${cx.toFixed(4)}, ${cy.toFixed(4)})`,
  )
}

/**
 * 사람이 살지 않는 땅·군사 기지·작은 암초는 뺍니다
 * (남극, 호주·프랑스·미국령 무인도, 키프로스의 영국 기지, 관타나모, 비르 타윌, 스카버러 암초 등)
 */
const WORLD_SKIP = new Set([
  'ATA', 'KAS', 'ATC', 'IOA', 'HMD', 'ATF', 'SGS', 'ESB', 'WSB', 'USG', 'BRI', 'BRT', 'UMI', 'CSI',
  'PGA', 'CLP', 'SCR',
]) // prettier-ignore
/** 한국에서 흔히 쓰는 이름으로 바꿉니다 */
const WORLD_NAMES = {
  PRK: '북한',
  TWN: '대만',
  CHN: '중국',
  VAT: '바티칸',
  AUS: '호주',
  TUR: '튀르키예',
  NCL: '뉴칼레도니아',
}

/**
 * 세계 나라 (PRD 9.7.1): 코드는 ISO 3166-1 두 글자(KR, JP …).
 * ISO 코드가 없거나(-99) 다른 곳과 겹치면 ISO_A2_EH(프랑스 FR, 노르웨이 NO, 코소보 XK), 그래도 없으면 ADM0_A3(북키프로스 CYN).
 */
function worldRegion(p, all) {
  if (WORLD_SKIP.has(p.ADM0_A3)) return null
  const iso = new Set(all.map((x) => x.ISO_A2).filter((c) => /^[A-Z]{2}$/.test(c)))
  const code = /^[A-Z]{2}$/.test(p.ISO_A2)
    ? p.ISO_A2
    : /^[A-Z]{2}$/.test(p.ISO_A2_EH) && !iso.has(p.ISO_A2_EH)
      ? p.ISO_A2_EH
      : p.ADM0_A3
  return { code, name: WORLD_NAMES[p.ADM0_A3] ?? p.NAME_KO }
}

/** 일본 도도부현: 코드는 ISO 3166-2:JP의 숫자 두 자리(도쿄도 13), 한글 이름은 name_ko (도쿄도, 오사카부 …) */
function japanRegion(p) {
  if (p.adm0_a3 !== 'JPN') return null
  return { code: p.iso_3166_2.slice(3), name: p.name_ko, en: p.name_en }
}

/**
 * 일본 지도 다듬기: 본토에서 멀리 떨어진 남쪽 바다의 섬(오가사와라·이오지마·미나미토리시마 등 도쿄도,
 * 다이토 제도 등 오키나와현)은 지도를 넓히기만 해서 뺍니다. 북위 29° 남쪽이면서 동경 130.8° 동쪽인 섬입니다
 * (아마미·오키나와·미야코·야에야마는 그 서쪽이라 남음). 도시 점은 따로 cities 층으로 씁니다.
 * 원자료가 오키나와현에 넣은 아마미 제도는 가고시마현으로 옮깁니다.
 */
function japanAfter(fc) {
  const center = (poly) => {
    const ring = poly[0]
    return [
      ring.reduce((n, p) => n + p[0], 0) / ring.length,
      ring.reduce((n, p) => n + p[1], 0) / ring.length,
    ]
  }
  const far = (poly) => {
    const [x, y] = center(poly)
    return y < 29 && x > 130.8
  }
  let dropped = 0
  for (const f of fc.features) {
    const g = f.geometry
    if (g.type !== 'MultiPolygon') continue
    const keep = g.coordinates.filter((poly) => !far(poly))
    dropped += g.coordinates.length - keep.length
    g.coordinates = keep
  }
  // 원자료는 아마미 제도(아마미오시마·도쿠노시마·오키노에라부·요론 등, 가고시마현)를 오키나와현에 넣어 두어
  // 가고시마현으로 옮깁니다. 오키나와 본섬 북쪽 끝(헤도곶, 동경 128.26°)보다 동쪽, 북위 26.95° 북쪽의 섬입니다.
  const okinawa = fc.features.find((f) => f.properties.code === '47')
  const kagoshima = fc.features.find((f) => f.properties.code === '46')
  const amami = okinawa.geometry.coordinates.filter((poly) => {
    const [x, y] = center(poly)
    return x > 128.3 && y > 26.95
  })
  okinawa.geometry.coordinates = okinawa.geometry.coordinates.filter((p) => !amami.includes(p))
  const k = kagoshima.geometry
  kagoshima.geometry = {
    type: 'MultiPolygon',
    coordinates: [...(k.type === 'Polygon' ? [k.coordinates] : k.coordinates), ...amami],
  }
  console.log(
    `먼 남쪽 섬 ${dropped}개를 뺌, 아마미 제도 ${amami.length}개 섬을 가고시마현으로 옮김`,
  )
  console.log(`도시 ${JAPAN_CITIES.length}곳`)
  const cities = {
    type: 'FeatureCollection',
    features: JAPAN_CITIES.map(([code, name, en, parent, lng, lat]) => ({
      type: 'Feature',
      properties: { code, name, en, parent, lx: lng, ly: lat },
      geometry: { type: 'Point', coordinates: [lng, lat] },
    })),
  }
  return { cities }
}

/**
 * 지도마다 만드는 방법. 각 지역에는 code(지역 코드), name(한글 이름),
 * lx·ly(라벨·도장을 놓을 안쪽 점, 경도·위도)를 넣습니다.
 * prepare가 있으면 지역마다 code·name을 미리 붙인 뒤 합칩니다(null이면 뺌).
 * after가 있으면 줄인 결과(GeoJSON)를 원자료와 함께 받아 고친 뒤 TopoJSON으로 씁니다.
 * after가 { 층 이름: GeoJSON }을 돌려주면 그 층도 함께 씁니다 (일본의 cities).
 */
const ATLASES = {
  seoul: {
    source: 'admdong',
    steps: [
      '-filter "sido === \'11\'"',
      '-dissolve sgg copy-fields=sggnm',
      '-each "code=sgg, name=sggnm, lx=+this.innerX.toFixed(4), ly=+this.innerY.toFixed(4)"',
      '-filter-fields code,name,lx,ly',
      '-simplify 20% keep-shapes',
    ],
  },
  korea: {
    source: 'admdong',
    prepare: koreaRegion,
    steps: [
      '-dissolve code copy-fields=name',
      '-each "lx=+this.innerX.toFixed(4), ly=+this.innerY.toFixed(4)"',
      '-filter-fields code,name,lx,ly',
      '-simplify 1.2% keep-shapes',
      '-filter-islands min-area=2km2',
    ],
    after: addDokdo,
  },
  japan: {
    source: 'naturalEarthAdmin1',
    prepare: japanRegion,
    steps: [
      '-each "lx=+this.innerX.toFixed(3), ly=+this.innerY.toFixed(3)"',
      '-filter-fields code,name,en,lx,ly',
      '-simplify 15% keep-shapes',
      '-filter-islands min-area=5km2',
    ],
    after: japanAfter,
  },
  world: {
    source: 'naturalEarth',
    prepare: worldRegion,
    steps: [
      '-each "lx=+this.innerX.toFixed(3), ly=+this.innerY.toFixed(3)"',
      '-filter-fields code,name,lx,ly',
      '-simplify 2% keep-shapes',
    ],
  },
}

async function source(key) {
  const urls = [SOURCES[key]].flat()
  const files = urls.map((url) => join(cacheDir, url.split('/').pop()))
  for (const [i, url] of urls.entries()) {
    if (existsSync(files[i])) continue
    console.log(`원자료 내려받기: ${url}`)
    const res = await fetch(url)
    if (!res.ok) throw new Error(`내려받기 실패: ${res.status}`)
    mkdirSync(cacheDir, { recursive: true })
    writeFileSync(files[i], Buffer.from(await res.arrayBuffer()))
  }
  return files[0]
}

/** 원자료를 GeoJSON 객체로 읽습니다 (셰이프파일은 mapshaper로 바꿈) */
async function readGeoJson(file) {
  if (!file.endsWith('.shp')) return JSON.parse(readFileSync(file, 'utf8'))
  const out = await mapshaper.applyCommands(`-i "${file}" encoding=utf8 -o format=geojson out.json`)
  return JSON.parse(out['out.json'])
}

/** 지역마다 코드·이름을 붙인 원자료 사본 (캐시 폴더) */
async function prepared(name, atlas) {
  const file = join(cacheDir, `${name}-prepared.geojson`)
  const src = await readGeoJson(await source(atlas.source))
  const all = src.features.map((f) => f.properties)
  src.features = src.features.filter((f) => {
    const region = atlas.prepare(f.properties, all)
    if (region) Object.assign(f.properties, region)
    return !!region
  })
  writeFileSync(file, JSON.stringify(src))
  return file
}

async function build(name) {
  const atlas = ATLASES[name]
  if (!atlas) throw new Error(`모르는 지도: ${name} (${Object.keys(ATLASES).join(', ')})`)
  const input = atlas.prepare ? await prepared(name, atlas) : await source(atlas.source)
  const out = join(root, 'public', 'atlas', `${name}.json`)
  mkdirSync(dirname(out), { recursive: true })
  const output = `-rename-layers regions -o "${out}" format=topojson quantization=100000`
  if (atlas.after) {
    const done = await mapshaper.applyCommands(
      [`-i "${input}"`, ...atlas.steps, '-o format=geojson regions.json'].join(' '),
    )
    const fc = JSON.parse(done['regions.json'])
    const extra = atlas.after(fc, await readGeoJson(await source(atlas.source))) ?? {}
    const layers = ['regions', ...Object.keys(extra)]
    const inputs = Object.fromEntries(
      [['regions', fc], ...Object.entries(extra)].map(([k, v]) => [`${k}.json`, JSON.stringify(v)]),
    )
    await mapshaper
      .applyCommands(
        `-i ${layers.map((k) => `${k}.json`).join(' ')} combine-files ` +
          `-rename-layers ${layers.join(',')} -o "${out}" format=topojson quantization=100000`,
        inputs,
      )
      .then((files) => writeFileSync(out, files[Object.keys(files)[0]]))
  } else {
    await mapshaper.runCommands([`-i "${input}"`, ...atlas.steps, output].join(' '))
  }
  console.log(`${out} (${(statSync(out).size / 1024).toFixed(1)}KB)`)
}

const names = process.argv.slice(2)
if (names.length === 0) names.push(...Object.keys(ATLASES))
for (const n of names) await build(n)
