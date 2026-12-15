// 여행기록 지도 데이터 만들기 (개발용). 사용: node scripts/build-atlas.mjs seoul
//
// 원자료: 통계청 SGIS 행정동 경계(공공누리 제1유형)를 가공한 vuski/admdongkor (CC BY 4.0).
// 행정동을 구·시군 단위로 합치고 단순하게 줄여 public/atlas/<이름>.json(TopoJSON)으로 씁니다.
// 원자료(약 35MB)는 node_modules/.cache/atlas에 한 번만 내려받습니다.
import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import mapshaper from 'mapshaper'

const VERSION = 'ver20261001'
const SOURCE_URL = `https://raw.githubusercontent.com/vuski/admdongkor/master/${VERSION}/HangJeongDong_${VERSION}.geojson`

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const cacheFile = join(root, 'node_modules', '.cache', 'atlas', `HangJeongDong_${VERSION}.geojson`)

/**
 * 지도마다 만드는 방법. 각 지역에는 code(지역 코드), name(한글 이름),
 * lx·ly(라벨·도장을 놓을 안쪽 점, 경도·위도)를 넣습니다.
 */
const ATLASES = {
  seoul: [
    '-filter "sido === \'11\'"',
    '-dissolve sgg copy-fields=sggnm',
    '-each "code=sgg, name=sggnm, lx=+this.innerX.toFixed(4), ly=+this.innerY.toFixed(4)"',
    '-filter-fields code,name,lx,ly',
    '-simplify 20% keep-shapes',
  ],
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

async function build(name) {
  const steps = ATLASES[name]
  if (!steps) throw new Error(`모르는 지도: ${name} (${Object.keys(ATLASES).join(', ')})`)
  const input = await source()
  const out = join(root, 'public', 'atlas', `${name}.json`)
  mkdirSync(dirname(out), { recursive: true })
  const cmd = [
    `-i "${input}"`,
    ...steps,
    '-rename-layers regions',
    `-o "${out}" format=topojson quantization=100000`,
  ].join(' ')
  await mapshaper.runCommands(cmd)
  console.log(`${out} (${(statSync(out).size / 1024).toFixed(1)}KB)`)
}

const names = process.argv.slice(2)
if (names.length === 0) names.push(...Object.keys(ATLASES))
for (const n of names) await build(n)
