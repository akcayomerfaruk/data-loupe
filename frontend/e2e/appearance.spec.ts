import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { section } from './support'
import { views } from './views'

const themeKey = 'veri-atlasi.theme.v1'
const canvas = { light: 'rgb(238, 242, 237)', dark: 'rgb(16, 23, 19)' }
const background = (page: Page) =>
  page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} tema`, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } })
    for (const [name, open] of Object.entries(views)) {
      test(`${name}: yazı kontrastı yeterli`, async ({ page }) => {
        await open(page)
        expect(await background(page)).toBe(canvas[colorScheme])
        const { violations, passes } = await new AxeBuilder({ page })
          .withRules(['color-contrast'])
          .analyze()
        expect(passes).toHaveLength(1)
        expect(
          violations.flatMap(({ nodes }) =>
            nodes.map(({ target, any }) => `${target.join(' ')} · ${any[0].message}`),
          ),
        ).toEqual([])
      })
    }
  })
}

for (const locale of ['tr-TR', 'en-US']) {
  test(`360 px genişlikte ekranlar taşmaz (${locale})`, async ({ browser }) => {
    const context = await browser.newContext({ locale, viewport: { width: 360, height: 740 } })
    const page = await context.newPage()
    for (const path of ['overview', 'columns/1', 'columns/3', 'columns/9', 'columns/13']
      .concat('findings/inconsistent', 'findings/missing', 'findings/repeat', 'findings/constant')
      .concat('findings/outlier', 'findings/equal', 'notes', 'notes/new', 'report', 'yok')) {
      await page.goto('/datasets/demo/' + path)
      await expect(page.locator('h1')).toBeVisible()
      if (path.startsWith('findings'))
        await expect(page.locator('.finding-detail').first()).toBeVisible()
      const overflow = await page.evaluate(() => ({
        page: document.documentElement.scrollWidth,
        // Menüdeki adlar komşusunun üstüne taşmamalı.
        menu: [...document.querySelectorAll('.navigation :is(a, button)')]
          .filter((item) => item.scrollWidth > item.clientWidth)
          .map((item) => item.textContent),
      }))
      expect(overflow, path).toEqual({ page: 360, menu: [] })
    }
    for (const path of ['/welcome', '/datasets', '/privacy']) {
      await page.goto(path)
      await expect(page.locator('h1')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBe(360)
    }
    await context.close()
  })
}

test.describe('dokunma alanları', () => {
  test.use({ viewport: { width: 360, height: 740 }, contextOptions: { reducedMotion: 'reduce' } })
  for (const [name, open] of Object.entries(views)) {
    test(`${name}: taşma yok, düğmeler en az 48 px`, async ({ page }) => {
      await open(page)
      const { width, small } = await page.evaluate(() => {
        const scope = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document
        const targets = scope.querySelectorAll<HTMLElement>(
          'button, a[href], input, select, summary, textarea, [role="option"]',
        )
        // Çubuğun genişliği veriye bağlıdır, dokunma alanı bütün grafik yüksekliğidir. Takvim günü ekran genişliğini yediye böler.
        // Bir etiketin, arama kutusunun veya kartın içindeki öğede dokunulan yer dıştaki kutudur.
        const skipped = '.bar-cell, .skip-link, .ecdf input, input[type="file"]'
        return {
          width: document.documentElement.scrollWidth,
          small: [...targets]
            .filter((item) => !item.matches(skipped) && !item.closest('[inert]'))
            .map((item) => {
              const box = item.matches('input')
                ? (item.closest('label, .search-field, .date-field') ?? item)
                : (item.closest('.note-card, .metric') ?? item)
              const { width, height } = box.getBoundingClientRect()
              return { name: item.ariaLabel || item.textContent || item.className, width, height }
            })
            .filter(({ width, height }) => width && height)
            .filter(({ name, width, height }) => {
              const day = /^\d{4}-\d\d-\d\d$/.test(name)
              return height < 47.5 || width < (day ? 47 : 47.5)
            }),
        }
      })
      expect(width).toBe(360)
      expect(small).toEqual([])
    })
  }
})

test('tema seçimi cihazın temasından önce gelir ve hatırlanır', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  expect(await background(page)).toBe(canvas.dark)
  await page.emulateMedia({ colorScheme: 'light' })
  expect(await background(page)).toBe(canvas.light)

  await page.evaluate((key) => localStorage.setItem(key, 'dark'), themeKey)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await background(page)).toBe(canvas.dark)
})

test('menü geniş ekranda üstte, telefonda altta durur ve içeriği kapatmaz', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  const menu = page.getByRole('navigation')
  await expect(menu.locator('a, button')).toHaveText([
    'Genel bakış',
    'Sütunlar',
    'Bulgular12',
    'Notlar',
  ])
  expect((await menu.boundingBox())!.y).toBeLessThan(40)
  await expect(section(page, 'Bulgular')).toHaveAccessibleDescription('12 bulguya bakılmadı')

  await page.setViewportSize({ width: 390, height: 844 })
  const box = (await menu.boundingBox())!
  expect(box.y + box.height).toBe(844)
  expect(box.width).toBe(390)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  const content = (await page.locator('.preview-panel').boundingBox())!
  expect(content.y + content.height).toBeLessThanOrEqual((await menu.boundingBox())!.y)
  await section(page, 'Notlar').click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Notlar')
})

test('çentik ve sistem çubuğu düğmelerin üstüne gelmez', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Emulation.setSafeAreaInsetsOverride', {
    insets: { top: 44, bottom: 34, left: 0, right: 0 },
  })
  await expect
    .poll(async () => (await page.locator('.brand').boundingBox())!.y)
    .toBeGreaterThanOrEqual(44)
  const tab = (await section(page, 'Sütunlar').boundingBox())!
  expect(tab.y + tab.height).toBeLessThanOrEqual(844 - 34)

  await page.setViewportSize({ width: 844, height: 390 })
  await cdp.send('Emulation.setSafeAreaInsetsOverride', {
    insets: { top: 0, bottom: 21, left: 59, right: 59 },
  })
  await expect
    .poll(async () => (await page.locator('.brand').boundingBox())!.x)
    .toBeGreaterThanOrEqual(59)
  const heading = (await page.getByRole('heading', { level: 1 }).boundingBox())!
  expect(heading.x).toBeGreaterThanOrEqual(59)
})

for (const name of ['Genel bakış', 'Açılış', 'Rapor', 'Kontrol: repeat', 'Dosya hatası'])
  test(`${name}: turuncu zemin yalnızca küçük etiketlerdedir`, async ({ page }) => {
    await views[name](page)
    const large = await page.evaluate(() => {
      const sample = document.body.appendChild(document.createElement('i'))
      sample.style.background = 'var(--amber-soft)'
      const amber = getComputedStyle(sample).backgroundColor
      sample.remove()
      // Hatalı hücrenin kendisi işaretli kalır.
      return [...document.querySelectorAll('main :not(td, th, mark)')]
        .filter((item) => getComputedStyle(item).backgroundColor === amber)
        .filter((item) => item.getBoundingClientRect().height > 36)
        .map((item) => item.className)
    })
    expect(large).toEqual([])
  })

test('menü sayfaya çizgisiz, yumuşak bir geçişle karışır', async ({ page }) => {
  for (const [width, selector] of [
    [1280, '.workspace-header'],
    [390, '.workspace-header'],
    [390, '.navigation'],
  ] as const) {
    await page.setViewportSize({ width, height: 800 })
    await views['Genel bakış'](page)
    const style = await page.locator(selector).evaluate((element) => {
      const { borderTopWidth, borderBottomWidth, backgroundImage } = getComputedStyle(element)
      return { lines: [borderTopWidth, borderBottomWidth], backgroundImage }
    })
    expect(style.lines).toEqual(['0px', '0px'])
    expect(style.backgroundImage).toContain('linear-gradient')
  }
})
