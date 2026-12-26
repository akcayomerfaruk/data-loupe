import { columnStatistics } from '../src/engine/columnStatistics'
import { parseCsv } from '../src/engine/csv'
import { applyKinds } from '../src/engine/columnTypes'
import { expect, test } from '@playwright/test'
import { button, choose, figure, openMoreFigures, section, upload } from './support'

test('filtering columns keeps the inspected column and returning resets the list', async ({
  page,
}) => {
  await page.goto('/')
  await section(page, 'Sütunlar').click()
  const title = page.locator('#column-detail-title')
  const search = page.getByLabel('Sütun adına göre ara')
  await search.fill('sehir')
  await expect(page.locator('.column-list button')).toHaveCount(1)
  await expect(title).toHaveText('Sipariş Tarihi')
  await button(page, 'Şehir Kategorik').click()
  await search.fill('yok böyle')
  await expect(page.getByText('Eşleşen sütun yok.')).toBeVisible()
  await expect(title).toHaveText('Şehir')
  await page.locator('.column-no-results').getByRole('button').click()
  await button(page, 'Müşteri Yaşı Sayısal').click()
  await openMoreFigures(page)
  await expect(figure(page, 'Benzersiz')).toContainText('%3,52')
  await button(page, 'Kupon Kodu Boş').click()
  await expect(page.locator('.empty-column')).toContainText(
    '1.500 kaydın hiçbirinde değer bulunmuyor.',
  )
  await expect(page.locator('.column-figures')).toHaveCount(0)
  await section(page, 'Bulgular').click()
  await section(page, 'Sütunlar').click()
  await expect(title).toHaveText('Sipariş Tarihi')
  await expect(button(page, 'Sipariş Tarihi Tarih')).toBeInViewport()
})

test('compact picker and desktop list share selection with reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await section(page, 'Sütunlar').click()
  await expect(page.locator('.column-browser')).toBeHidden()
  const picker = page.getByRole('button', { name: /^İncelenen sütun:/ })
  const previous = button(page, 'Önceki sütun')
  const next = button(page, 'Sonraki sütun')
  await expect(picker).toContainText('2 / 19')
  await next.click()
  await expect(page.locator('#column-detail-title')).toHaveText('Şehir')
  await previous.click()
  await previous.click()
  await expect(picker).toContainText('1 / 19')
  await expect(previous).toHaveAttribute('aria-disabled', 'true')
  await expect(previous).toBeFocused()
  await choose(page, /^İncelenen sütun:/, 'Kupon Kodu Boş')
  await expect(page.locator('#column-detail-title')).toHaveText('Kupon Kodu')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375)
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(button(page, 'Kupon Kodu Boş')).toBeInViewport()
  await button(page, 'İade Durumu Kategorik').click()
  expect(await page.locator('.column-indicator').evaluate((el) => el.getAnimations().length)).toBe(
    0,
  )
})

test('detail counts distinguish repeated IDs, extra rows, ties and missing values', () => {
  const data = applyKinds(
    parseCsv('id,grup,metin\nA,x,Ev\nA,y,İki ev\nA,x,\nB,y,\nB,,\nC,,', 'stats', 'stats.csv'),
    { 0: 'id', 2: 'text' },
  )
  expect(columnStatistics(data, 0)).toMatchObject({
    type: 'id',
    involved: 5,
    extra: 3,
    repeated: [
      { label: 'A', count: 3 },
      { label: 'B', count: 2 },
    ],
  })
  expect(columnStatistics(data, 1)).toMatchObject({
    type: 'category',
    peak: 2,
    modes: [{ label: 'x' }, { label: 'y' }],
  })
  expect(columnStatistics(data, 2)).toMatchObject({
    type: 'text',
    characters: 4,
    words: 1.5,
    longest: 6,
  })
})

test('column details adapt to the example dataset without changing the overview', async ({
  page,
}) => {
  await page.goto('/')
  await section(page, 'Sütunlar').click()
  await button(page, 'Sipariş No Kimlik').click()
  await page.getByRole('button', { name: /^Sütun türü: Kimlik/ }).click()
  const kindOptions = page.getByRole('listbox', { name: 'Sütun türü' }).getByRole('option')
  await expect(kindOptions).toHaveText(['Kategorik', 'Metin', /^Kimlik\s*Otomatik$/])
  await expect(kindOptions.nth(2)).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Escape')
  const summary = page.locator('.column-figures')
  await expect(summary.locator('dd')).toHaveText(['1.488', '12', '12', '24'])
  // Kategori listesi gibi kısa başlar, kalanı istenince açılır.
  const repeated = page.locator('.repeated-ids tbody tr')
  await expect(repeated).toHaveCount(5)
  await button(page, 'Kalan 7 kimliği göster').click()
  await expect(repeated).toHaveCount(10)
  await button(page, 'Sonraki satırlar').click()
  await expect(repeated).toHaveCount(2)
  await button(page, 'Daha az göster').click()
  await expect(repeated).toHaveCount(5)
  await button(page, 'Sipariş Tarihi Tarih').click()
  await expect(summary.locator('dd')).toHaveText(['1 Oca 2025', '31 Ara 2025', '359', '0'])
  await button(page, 'Şehir Kategorik').click()
  await expect(summary.locator('dd')).toHaveText(['İstanbul', '390', '%26', '19'])
  await button(page, 'Müşteri Yorumu Metin').click()
  await expect(page.locator('.text-examples li')).toHaveCount(3)
  await expect(page.locator('.text-examples li').first()).toContainText(/\d+ kez$/)
  await button(page, 'Kupon Kodu Boş').click()
  await expect(page.getByText('Bu sütun tamamen boş')).toBeVisible()
  await section(page, 'Genel bakış').click()
  await expect(page.getByRole('button', { name: /^Dağılım sütunu:/ })).toHaveText('Sipariş Tarihi')
  await expect(page.getByRole('figure', { name: 'Aylık kayıtlar' })).toBeVisible()
})

for (const [locale, name, text] of [
  ['tr-TR', 'Sütun türü', 'Metin'],
  ['en-GB', 'Column type', 'Text'],
] as const)
  test.describe(locale, () => {
    test.use({ locale })
    test('sütun türü listesinde adlar bölünmez ve tek satır vurgulanır', async ({ page }) => {
      for (const [width, height] of [
        [1280, 800],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height })
        // Kendiliğinden seçilen tür sırayla en kısa ve en uzun ad olsun.
        for (const column of [9, 6]) {
          await page.goto(`/datasets/demo/columns/${column}`)
          await page.getByRole('button', { name: new RegExp(`^${name}: `) }).click()
          const options = page.getByRole('listbox', { name }).getByRole('option')
          const lines = await options.evaluateAll((items) =>
            items.flatMap((item) =>
              [...item.querySelectorAll('span, small')].map((part) => {
                const range = document.createRange()
                range.selectNodeContents(part)
                return range.getClientRects().length
              }),
            ),
          )
          expect(lines).toEqual(lines.map(() => 1))
          const box = (await page.locator('.picker-popover').boundingBox())!
          expect(box.x).toBeGreaterThanOrEqual(0)
          expect(box.x + box.width).toBeLessThanOrEqual(width)

          // Fareyle gezince vurgu taşınır, seçili satır da vurgulu kalmaz.
          await options.filter({ hasText: text }).hover()
          await expect
            .poll(() =>
              options.evaluateAll((items) =>
                items
                  .filter((item) => getComputedStyle(item).backgroundColor !== 'rgba(0, 0, 0, 0)')
                  .map((item) => item.querySelector('span')!.textContent),
              ),
            )
            .toEqual([text])
        }
      }
    })
  })

test('other figures stay open across columns and explain themselves', async ({ page }) => {
  await page.goto('/datasets/demo/columns/11')
  await expect(page.locator('.more-figures summary')).toBeVisible()
  await expect(page.locator('.more-figures dl').first()).toBeHidden()
  await openMoreFigures(page)
  const help = button(page, 'Standart sapma hakkında bilgi')
  await help.hover()
  await expect(page.getByRole('tooltip')).toContainText('yayılım')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('tooltip')).toBeHidden()
  await button(page, 'Birim Fiyat Sayısal').click()
  await expect(help).toBeVisible()
})

test('overview lists the most important findings and each leads to its check', async ({ page }) => {
  await page.goto('/')
  const list = page.locator('.attention')
  await expect(list.locator('li')).toHaveText([
    '12 satır iki kez yazılmış Toplam Tutar toplamı 28.417 fazla çıkıyor',
    'Teslimat Tarihi 2 kayıt diğer tarihlere uymuyor',
    'Kupon Kodu Tamamen boş',
    'Müşteri Yorumu 250 kayıt eksik (%16,67), ayrıca 1 olası eksik işareti (N/A)',
  ])
  await expect(section(page, 'Bulgular').locator('.navigation-badge')).toHaveText('12')
  await list.getByRole('link', { name: /^12 satır/ }).click()
  await expect(page).toHaveURL('/datasets/demo/findings/repeat')

  // Bakılan bulgu listeden ve menüdeki sayıdan düşer.
  await button(page, 'İncelendi').click()
  await expect(section(page, 'Bulgular').locator('.navigation-badge')).toHaveText('11')
  await section(page, 'Genel bakış').click()
  await expect(list.locator('li').first()).toContainText('Teslimat Tarihi')
  await expect(list.getByRole('link', { name: '12 bulgunun tümü' })).toBeVisible()
  await page
    .locator('.metrics')
    .getByRole('link', { name: /^Eksik hücre/ })
    .click()
  await expect(page).toHaveURL('/datasets/demo/findings/missing')

  await upload(page, 'temiz.csv', 'a,b\n1,x\n2,x\n3,y\n4,y')
  await expect(list).toContainText('Kontrollerde bulgu çıkmadı.')
  await expect(page.locator('.metrics').getByRole('link')).toHaveCount(0)
})

test('columns with findings are marked in the list, repeated ids show their rows', async ({
  page,
}) => {
  await page.goto('/datasets/demo/columns/1')
  await expect(button(page, 'Birim Fiyat Sayısal')).toHaveAccessibleDescription(
    'Bulgusu olan sütun',
  )
  await expect(button(page, 'Bölge Kategorik')).toHaveAccessibleDescription('')
  const ids = page.getByRole('figure', { name: 'Tekrarlanan kimlikler' })
  await expect(ids.locator('.chart-summary')).toHaveText('12 kimlik birden çok kez geçiyor')
  await expect(ids.locator('tbody tr').first()).toHaveText('S-10048248, 1.489')
  await expect(page.locator('.ring-center')).toHaveText('12fazladan tekrar')
  await expect(page.locator('.ring-center')).toHaveAttribute('data-tone', 'attention')

  await button(page, 'Kupon Kodu Boş').click()
  await page.locator('.empty-column').getByRole('button', { name: 'Sonraki sütun' }).click()
  await expect(page.locator('#column-detail-title')).toHaveText('Teslimat Tarihi')
})

test('left lists start at the same place on every screen', async ({ page }) => {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 844 })
    const starts: number[] = []
    // Sütun ve kontrol listesi telefonda yoktur.
    const lists = {
      ...(width > 860
        ? { 'columns/9': '#column-browser-title', 'findings/missing': '#check-nav-title' }
        : {}),
      notes: '.notes-side h2',
      report: '#report-contents',
    }
    for (const [path, title] of Object.entries(lists)) {
      await page.goto('/datasets/demo/' + path)
      await expect(page.locator(title)).toBeVisible()
      starts.push(
        await page.locator(title).evaluate((heading) => {
          // Kutunun değil, yazının başladığı yer.
          const range = document.createRange()
          range.selectNodeContents(heading)
          return range.getBoundingClientRect().left
        }),
      )
    }
    expect(new Set(starts).size, starts.join(', ')).toBe(1)
  }
})

test('compound identity names require distinct short values and respect overrides', () => {
  const ids = [
    'PassengerId',
    'CustomerID',
    'OrderId',
    'EmployeeNumber',
    'customer_id',
    'siparisNo',
    'MüşteriKodu',
  ]
  const measures = [
    'Paid',
    'Valid',
    'CustomerAge',
    'OrderTotal',
    'NumberOfItems',
    'ItemCount',
    'DiscountRate',
    'Pclass',
    'Survived',
    'OrderIdCount',
  ]
  const names = [...ids, ...measures]
  const data = parseCsv(
    [names.join(','), ...[0, 1].map((n) => names.map(() => n).join(','))].join('\n'),
    'types',
    'types.csv',
  )
  expect(data.columns.map((c) => c.kind)).toEqual([
    ...ids.map(() => 'id'),
    ...measures.map(() => 'number'),
  ])
  expect(applyKinds(data, { 0: 'number' }).columns[0].numeric?.mean).toBe(0.5)
  expect(data.columns[0].numeric).toBeNull()
  const mixed = parseCsv('OrderId,CustomerID\n1,2025-01-01\n1,2025-01-02', 'mixed', 'mixed.csv')
  expect(mixed.columns.map((c) => c.kind)).toEqual(['number', 'date'])
})

test('weighted text bins preserve repeated records, code points and sample order', () => {
  const labels = Array.from({ length: 13 }, (_, i) => 'a'.repeat(i + 1))
  const csv = [
    'Yorum,n',
    ...[...labels, '😊', '😊', 'iki kelime', ''].map((v, i) => v + ',' + i),
  ].join('\n')
  const stats = columnStatistics(parseCsv(csv, 'text', 'text.csv'), 0)
  if (stats.type !== 'text') throw new Error('Expected text statistics')
  expect(stats.characterBars.map((b) => b.count)).toEqual([4, 2, 2, 2, 3, 2, 1])
  expect(stats.wordBars.map((b) => b.count)).toEqual([15, 1])
  expect(stats.examples.map((b) => b.label)).toEqual(['😊', 'a', 'aa'])
})
