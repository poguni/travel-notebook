// 여행기록 지도 데이터 만들기 (개발용). 사용: node scripts/build-atlas.mjs [seoul] [korea]
//
// 원자료: 통계청 SGIS 행정동 경계(공공누리 제1유형)를 가공한 vuski/admdongkor (CC BY 4.0).
// 행정동을 구·시군 단위로 합치고 단순하게 줄여 public/atlas/<이름>.json(TopoJSON)으로 씁니다.
// 원자료(약 35MB)는 node_modules/.cache/atlas에 한 번만 내려받습니다.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import mapshaper from 'mapshaper'

const VERSION = 'ver20261001'
const SOURCE_URL = `https://raw.githubusercontent.com/vuski/admdongkor/master/${VERSION}/HangJeongDong_${VERSION}.geojson`

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const cacheFile = join(root, 'node_modules', '.cache', 'atlas', `HangJeongDong_${VERSION}.geojson`)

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

/**
 * 지도마다 만드는 방법. 각 지역에는 code(지역 코드), name(한글 이름),
 * lx·ly(라벨·도장을 놓을 안쪽 점, 경도·위도)를 넣습니다.
 * prepare가 있으면 행정동마다 region(code·name)을 미리 붙인 뒤 합칩니다.
 */
const ATLASES = {
  seoul: {
    steps: [
      '-filter "sido === \'11\'"',
      '-dissolve sgg copy-fields=sggnm',
      '-each "code=sgg, name=sggnm, lx=+this.innerX.toFixed(4), ly=+this.innerY.toFixed(4)"',
      '-filter-fields code,name,lx,ly',
      '-simplify 20% keep-shapes',
    ],
  },
  korea: {
    prepare: koreaRegion,
    steps: [
      '-dissolve code copy-fields=name',
      '-each "lx=+this.innerX.toFixed(4), ly=+this.innerY.toFixed(4)"',
      '-filter-fields code,name,lx,ly',
      '-simplify 1.2% keep-shapes',
      '-filter-islands min-area=2km2',
    ],
  },
}

async function source() {
  if (existsSync(cacheFile)) return cacheFile
  console.log(`원자료 내려받기: ${SOURCE_URL}`)
  const res = await fetch(SOURCE_URL)
  if (!res.ok) throw new Error(`내려받기 실패: ${res.status}`)
  mkdirSync(dirname(cacheFile), { recursive: true })
  writeFileSync(cacheFile, Buffer.from(await res.arrayBuffer()))
  return cacheFile
}

/** 행정동마다 지역 코드·이름을 붙인 원자료 사본 (캐시 폴더) */
async function prepared(name, prepare) {
  const file = join(dirname(cacheFile), `${name}-${VERSION}.geojson`)
  const src = JSON.parse(readFileSync(await source(), 'utf8'))
  for (const f of src.features) Object.assign(f.properties, prepare(f.properties))
  writeFileSync(file, JSON.stringify(src))
  return file
}

async function build(name) {
  const atlas = ATLASES[name]
  if (!atlas) throw new Error(`모르는 지도: ${name} (${Object.keys(ATLASES).join(', ')})`)
  const input = atlas.prepare ? await prepared(name, atlas.prepare) : await source()
  const out = join(root, 'public', 'atlas', `${name}.json`)
  mkdirSync(dirname(out), { recursive: true })
  const cmd = [
    `-i "${input}"`,
    ...atlas.steps,
    '-rename-layers regions',
    `-o "${out}" format=topojson quantization=100000`,
  ].join(' ')
  await mapshaper.runCommands(cmd)
  console.log(`${out} (${(statSync(out).size / 1024).toFixed(1)}KB)`)
}

const names = process.argv.slice(2)
if (names.length === 0) names.push(...Object.keys(ATLASES))
for (const n of names) await build(n)
