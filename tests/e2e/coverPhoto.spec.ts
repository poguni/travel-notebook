import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { FAKE_USER, loginAsFakeUser } from './fakeAuth'
import { seedTrip, type FakeDb } from './fakeDb'

// 표지 사진: 새 여행 양식·여행 설정·여행 표지에서 올리고, 인쇄 표지에도 나옵니다

const DATES = ['2026-10-14', '2026-10-15']
const COVER = /\/cover-[0-9a-f-]+\.(webp|jpg)$/

/** 브라우저 캔버스로 시험용 JPEG를 만듭니다 */
async function makeJpeg(page: Page, color: string) {
  const base64 = await page.evaluate((c) => {
    const canvas = document.createElement('canvas')
    canvas.width = 600
    canvas.height = 400
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = c
    ctx.fillRect(0, 0, 600, 400)
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]
  }, color)
  return { name: 'cover.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') }
}

const pickCover = (page: Page) => page.locator('input[type="file"]').first()
const tripRow = (db: FakeDb) => db.tables.tn_trips[0]
const coverImg = (page: Page) =>
  page.getByRole('region', { name: '여행 요약' }).locator('img[src*="cover-"]')

function seed(db: FakeDb, extra: Record<string, unknown> = {}) {
  return String(
    seedTrip(
      db,
      FAKE_USER.id,
      { title: '오사카 여행', start_date: DATES[0], end_date: DATES[1], code: 'KIX', ...extra },
      DATES,
    ).id,
  )
}

test('새 여행을 만들 때 표지 사진을 고르면 미리보기에 보이고, 수첩과 인쇄 표지에 실린다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  await page.goto('/trips/new')
  await page.getByLabel('여행 제목').fill('오사카 여행')
  await expect(page.getByText('표지 사진 고르기')).toBeVisible()
  await pickCover(page).setInputFiles(await makeJpeg(page, '#3d85c6'))
  // 미리보기에 바로 보이고, 단추가 바뀝니다
  await expect(
    page.getByRole('complementary', { name: '표지 미리보기' }).locator('img[src^="blob:"]'),
  ).toHaveCount(1)
  await expect(page.getByText('다른 사진으로 바꾸기')).toBeVisible()
  await page.getByRole('button', { name: '수첩 만들기' }).click()

  await expect(page).toHaveURL(/\/trips\/[0-9a-f-]+$/)
  const path = String(tripRow(db).cover_photo_path)
  expect(path).toMatch(new RegExp(`^${FAKE_USER.id}/${tripRow(db).id}`))
  expect(path).toMatch(COVER)
  expect(db.files.has(path)).toBe(true)
  await expect(coverImg(page)).toHaveCount(1)

  // 인쇄 표지에도
  await page.getByRole('link', { name: '수첩 인쇄·PDF' }).click()
  await expect(
    page.getByRole('region', { name: '표지' }).locator(`img[src*="${path.split('/').pop()}"]`),
  ).not.toHaveCount(0)
  await expect(page.getByRole('button', { name: '인쇄하기' })).toBeEnabled()
})

test('여행 표지에서 표지 사진을 올리고, 바꾸면 예전 파일을 지우고, 뺄 수 있다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  const id = seed(db)
  await page.goto(`/trips/${id}`)
  await pickCover(page).setInputFiles(await makeJpeg(page, '#e07a5f'))
  await expect(page.getByRole('status').filter({ hasText: '표지 사진을 붙였어요.' })).toBeVisible()
  await expect(coverImg(page)).toHaveCount(1)
  const first = String(tripRow(db).cover_photo_path)
  expect(first).toMatch(COVER)

  await pickCover(page).setInputFiles(await makeJpeg(page, '#81b29a'))
  await expect.poll(() => tripRow(db).cover_photo_path).not.toBe(first)
  expect(db.removedFiles).toContain(first)
  expect(db.files.has(first)).toBe(false)

  const second = String(tripRow(db).cover_photo_path)
  await page.getByRole('button', { name: '표지 사진 빼기' }).click()
  await expect(
    page.getByRole('status').filter({ hasText: '표지에서 사진을 뺐어요.' }),
  ).toBeVisible()
  expect(tripRow(db).cover_photo_path).toBeNull()
  expect(db.removedFiles).toContain(second)
  await expect(coverImg(page)).toHaveCount(0)
  await expect(page.getByText('표지 사진 고르기')).toBeVisible()
})

test('쪽 사진을 표지로 쓰다가 표지 사진을 올려도 쪽 사진 파일은 지우지 않는다', async ({
  page,
}) => {
  const { db } = await loginAsFakeUser(page)
  const thumb = `${FAKE_USER.id}/t/p0_thumb.webp`
  const id = seed(db, { cover_photo_path: thumb })
  await page.goto(`/trips/${id}`)
  await expect(page.getByText('다른 사진으로 바꾸기')).toBeVisible()
  await pickCover(page).setInputFiles(await makeJpeg(page, '#f2cc8f'))
  await expect.poll(() => String(tripRow(db).cover_photo_path)).toMatch(COVER)
  expect(db.removedFiles).not.toContain(thumb)
})

test('여행 설정에서 표지 사진을 빼고 저장하면 표지에서 빠지고 파일도 지운다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const path = `${FAKE_USER.id}/x/cover-00000000-0000-4000-8000-000000000001.jpg`
  const id = seed(db, { cover_photo_path: path })
  db.files.set(path, { body: (await makeJpeg(page, '#333333')).buffer, contentType: 'image/jpeg' })
  await page.goto(`/trips/${id}/settings`)
  await expect(
    page.getByRole('complementary', { name: '표지 미리보기' }).locator('img'),
  ).toHaveCount(1)
  await page.getByRole('button', { name: '표지 사진 빼기' }).click()
  await expect(
    page.getByRole('complementary', { name: '표지 미리보기' }).locator('img'),
  ).toHaveCount(0)
  await page.getByRole('button', { name: '저장하기' }).click()
  await expect(page).toHaveURL(new RegExp(`/trips/${id}$`))
  expect(tripRow(db).cover_photo_path).toBeNull()
  expect(db.removedFiles).toContain(path)
})

test('사진이 아닌 파일을 고르면 알려 준다', async ({ page }) => {
  const { db } = await loginAsFakeUser(page)
  const id = seed(db)
  await page.goto(`/trips/${id}`)
  await pickCover(page).setInputFiles({
    name: 'memo.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('hello'),
  })
  await expect(page.getByRole('alert')).toHaveText('사진 파일만 고를 수 있어요.')
  expect(tripRow(db).cover_photo_path ?? null).toBeNull()
})

for (const theme of ['paper', 'voyage', 'mallang']) {
  test(`${theme} 테마: 표지 사진 단추가 접근성 규칙을 지키고 가로 스크롤이 없다`, async ({
    page,
  }) => {
    const { db } = await loginAsFakeUser(page, theme)
    const id = seed(db)
    await page.goto(`/trips/${id}`)
    await pickCover(page).setInputFiles(await makeJpeg(page, '#3d85c6'))
    await expect(coverImg(page)).toHaveCount(1)
    const result = await new AxeBuilder({ page }).analyze()
    expect(result.violations).toEqual([])
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
      ),
    ).toBe(false)
    await page.screenshot({
      path: `test-results/shots/cover-${theme}-${test.info().project.name}.png`,
    })
  })
}
