import { expect, test } from '@playwright/test'
import { button, upload } from './support'

test('sol listelerde seçili satır, üstündeki kutularla aynı hizadadır', async ({ page }) => {
  for (const [path, box, row] of [
    ['columns/9', '.search-field', '.column-indicator'],
    ['findings/missing', '.check-progress', '.list-row[aria-pressed="true"]'],
    ['notes/demo-note-comment', '.picker-button', '.note-card[data-active="true"]'],
  ] as const) {
    await page.goto(`/datasets/demo/${path}`)
    const panel = page.locator('.detail-layout > :first-child')
    await expect(panel.locator(row)).toBeVisible()
    await expect
      .poll(() =>
        panel.evaluate(
          (side, selectors) => {
            const edges = selectors.map((selector) => {
              const { left, right } = side.querySelector(selector)!.getBoundingClientRect()
              return [Math.round(left), Math.round(right)]
            })
            const { left, right } = side.getBoundingClientRect()
            // Kutular birbirine ve kartın iki kenarına göre eşittir.
            return {
              same: edges.every((edge) => edge.join() === edges[0].join()),
              even: Math.abs(edges[0][0] - left - (right - edges[0][1])) <= 1,
            }
          },
          [box, row, 'h2 + p, header, h2'] as string[],
        ),
      )
      .toEqual({ same: true, even: true })
  }
})

test('Notlar açılınca ve arama yapılınca seçili notun zemini zıplamaz', async ({ page }) => {
  await page.goto('/datasets/demo/overview')
  await expect(page.locator('.preview-frame tbody tr').first()).toBeVisible()
  // Zemin yanlış yerde yalnızca birkaç kare durur, bu yüzden aldığı bütün yerler yazılır.
  await page.evaluate(() => {
    const places = new Set<string>()
    Object.assign(window, { places })
    const look = () => {
      const pill = document.querySelector<HTMLElement>('.notes-side .list-indicator')
      if (pill?.style.transform) places.add(pill.style.transform)
      requestAnimationFrame(look)
    }
    look()
  })
  const places = () =>
    page.evaluate(() => [...(window as unknown as { places: Set<string> }).places])
  await page.getByRole('navigation').getByRole('link', { name: 'Notlar', exact: true }).click()
  await expect(page.locator('.notes-side .list-indicator')).toBeVisible()
  await page.waitForTimeout(600)
  expect(await places()).toEqual(['translate(0px, 0px)'])

  // Aşağıdaki not aranınca ilk sıraya kayar, zemin onu beklemez.
  await page.getByRole('textbox', { name: 'Notlarda ara' }).fill('N/A')
  await expect(page.locator('.note-card[data-active="true"]')).toContainText('N/A')
  await page.waitForTimeout(600)
  expect(await places()).toEqual(['translate(0px, 0px)'])
})

test('seçili satırın zemini yeni satıra kayar, bulgu kartı yumuşak değişir', async ({ page }) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    const moves = reducedMotion === 'no-preference'
    await page.emulateMedia({ reducedMotion })
    for (const [path, row] of [
      ['findings/missing', '.check-nav .list-row'],
      ['notes', '.note-open'],
    ]) {
      await page.goto(`/datasets/demo/${path}`)
      const pill = page.locator('.list-indicator')
      await expect(pill).toBeVisible()
      const last = page.locator(row).last()
      // Seçimden hemen sonra zemin yoldadır, ışınlanmaz.
      const slid = await last.evaluate(async (element: HTMLElement) => {
        const indicator = document.querySelector('.list-indicator')!
        // Tarayıcının ilk karesi bir saniyeyi aşabilir, kayma onun içinde kaybolmasın.
        for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame)
        element.click()
        // Kayma kısa sürer, sayfanın içinde her karede bakılır.
        for (const start = performance.now(); performance.now() - start < 1000;) {
          if (indicator.getAnimations().length) return true
          await new Promise(requestAnimationFrame)
        }
        return false
      })
      expect(slid).toBe(moves)
      await expect
        .poll(async () => {
          const [a, b] = [
            await pill.boundingBox(),
            await last
              .locator(
                'xpath=ancestor-or-self::*[contains(@class,"list-row") or contains(@class,"note-card")][1]',
              )
              .boundingBox(),
          ]
          return Math.abs(a!.y - b!.y) + Math.abs(a!.height - b!.height) < 2
        })
        .toBe(true)
    }
    await page.goto('/datasets/demo/findings/missing')
    const next = page.getByRole('button', { name: 'Sonraki bulgu' })
    await expect(next).toBeVisible()
    const place = (await next.boundingBox())!.x
    await next.click()
    const card = page.locator('.finding-frame > *')
    await expect(card).toHaveAttribute('data-direction', 'next')
    await expect(card).toHaveCSS('animation-name', moves ? 'finding-enter' : 'none')
    // Seçici adlara göre dardır, bulgu değişince düğmeler yerinden oynamaz.
    expect((await next.boundingBox())!.x).toBe(place)
    const frame = (await page.locator('.finding-cards').boundingBox())!
    expect(place - frame.x).toBeLessThan(frame.width * 0.6)
  }
})

test('uzun listeler her ekranda aynı düğmeyle açılır ve kendi içinde kayar', async ({ page }) => {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 })
    for (const [path, count] of [
      ['findings/repeat', 12],
      ['findings/outlier', 0],
      ['findings/missing', 250],
      ['columns/1', 12],
      ['columns/3', 19],
    ] as const) {
      await page.goto('/datasets/demo/' + path)
      const list = page.locator('.short-list').first()
      const toggle = page.locator('.show-all').first()
      await expect(toggle).toHaveText(
        count ? `Tümünü göster (${count})` : /^Tümünü göster \(\d+\)$/,
      )
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      const place = await toggle.evaluate((element) => {
        const { width, top } = element.getBoundingClientRect()
        const box = element.previousElementSibling!.getBoundingClientRect()
        return { share: width / box.width, gap: top - box.bottom }
      })
      // Yalnızca yazısı kadar yer kaplar, üstündeki listeye yapışmaz.
      expect(place.share, path).toBeLessThan(0.7)
      expect(place.gap, path).toBeGreaterThanOrEqual(8)
      await toggle.click()
      await expect(toggle).toHaveText('Daha az göster')
      const size = await list.evaluate((element) => ({
        height: element.clientHeight,
        content: element.scrollHeight,
      }))
      expect(size.height, path).toBeLessThanOrEqual(352)
      expect(size.content, path).toBeGreaterThan(size.height)
      await toggle.click()
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    }
  }
})

test('çok sütunlu dosyada eksik değer grafikleri ve yazım grupları tamamen açılır', async ({
  page,
}) => {
  await page.goto('/')
  const names = Array.from({ length: 12 }, (_, index) => `s${index + 1}`)
  const rows = Array.from({ length: 30 }, (_, row) =>
    [row, ...names.map((_, index) => (row === index ? '' : `d${(row * 7 + index) % 5}`))].join(','),
  )
  await upload(page, 'eksik.csv', [['no', ...names].join(','), ...rows].join('\n'))
  await page.goto(page.url().replace('overview', 'findings/missing'))
  for (const name of ['Sütunların doluluğu', 'Boşluklar nerede?']) {
    const card = page.getByRole('figure', { name })
    await expect(card.locator('li')).toHaveCount(8)
    await card.getByRole('button', { name: 'Tümünü göster (12)' }).click()
    await expect(card.locator('li')).toHaveCount(12)
  }

  const words = ['Ankara', 'Bursa', 'Adana', 'Konya', 'Rize', 'Sivas', 'Mersin']
  const cells = words.flatMap((word) => [word, word, word, word.toUpperCase()])
  await upload(page, 'yazim.csv', ['il', ...cells, ...cells].join('\n'))
  await page.goto(page.url().replace('overview', 'findings/inconsistent'))
  await expect(page.locator('.finding-card .value-bars')).toHaveCount(5)
  await button(page, 'Tümünü göster (7)').click()
  await expect(page.locator('.finding-card .value-bars')).toHaveCount(7)
})
