import { expect, test } from '@playwright/test'

// Tarayıcı testlerde kaydırma çubuklarını gizler, burada yerleri ölçülür.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

test('liste açılınca satırlar kaymaz, çubuğun yeri baştan boştur', async ({ page }) => {
  for (const [path, row] of [
    ['findings/repeat', '.evidence-table tbody td:last-child'],
    ['findings/outlier', '.evidence-table tbody td:last-child'],
    ['columns/1', '.repeated-ids tbody td:last-child'],
    ['columns/3', '.category-list li strong'],
  ] as const) {
    await page.goto('/datasets/demo/' + path)
    const list = page.locator('.short-list').first()
    const place = () =>
      page
        .locator(row)
        .first()
        .evaluate((element) => {
          const { left, right } = element.getBoundingClientRect()
          return [left, right]
        })
    await expect(page.locator('.show-all').first()).toBeVisible()
    const before = await place()
    await page.locator('.show-all').first().click()
    // Çubuk gerçekten yer kaplıyor.
    await expect
      .poll(() =>
        list.evaluate((element: HTMLElement) => {
          const { borderLeftWidth, borderRightWidth } = getComputedStyle(element)
          return (
            element.offsetWidth -
            element.clientWidth -
            parseFloat(borderLeftWidth) -
            parseFloat(borderRightWidth)
          )
        }),
      )
      .toBe(10)
    const after = await place()
    // Bir pikselden küçük fark yuvarlamadandır.
    for (const side of [0, 1]) expect(Math.abs(after[side] - before[side]), path).toBeLessThan(1.5)
  }
})

test('tabloda kaydırma çubuğu başlığın altından başlar', async ({ page }) => {
  for (const [path, frame] of [
    ['findings/repeat', '.evidence-frame'],
    ['columns/1', '.repeated-ids'],
    ['overview', '.table-scroll'],
  ] as const) {
    await page.goto('/datasets/demo/' + path)
    await expect(page.locator(frame).locator('thead')).toBeVisible()
    // Tarayıcı, ekran dışındaki tablonun ölçüsünü ekrana gelince yeniler.
    await page.locator(frame).scrollIntoViewIfNeeded()
    await expect
      .poll(
        () =>
          page.locator(frame).evaluate((element) => {
            const track = getComputedStyle(element, '::-webkit-scrollbar-track').marginTop
            return Math.abs(parseFloat(track) - element.querySelector('thead')!.offsetHeight)
          }),
        { message: path },
      )
      .toBeLessThanOrEqual(1)
  }
})

test('açılıp kapanırken sütunlar sağa sola oynamaz', async ({ page }) => {
  for (const path of ['findings/repeat', 'columns/1', 'columns/3']) {
    await page.goto('/datasets/demo/' + path)
    await expect(page.locator('.show-all').first()).toBeVisible()
    for (const label of ['Daha az göster', 'Tümünü göster']) {
      const widths = await page
        .locator('.show-all')
        .first()
        .evaluate(async (button: HTMLElement) => {
          const list = document.querySelector('.short-list')!
          const seen = [list.clientWidth]
          button.click()
          // Hareketin her karesinde ölçülür.
          for (const start = performance.now(); performance.now() - start < 400;) {
            await new Promise(requestAnimationFrame)
            seen.push(list.clientWidth)
          }
          return seen
        })
      await expect(page.locator('.show-all').first()).toContainText(label)
      expect(new Set(widths).size, path).toBe(1)
    }
  }
})
