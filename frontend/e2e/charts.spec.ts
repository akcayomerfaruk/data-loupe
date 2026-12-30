import { expect, test, type Page } from '@playwright/test'
import { readDemo } from '../src/engine/demo'
import { parseCsv } from '../src/engine/csv'
import { dateKey } from '../src/engine/dates'
import { describeNumericDistribution } from '../src/engine/exploration'
import {
  cumulativeCount,
  frequencies,
  groupCategories,
  timelineBins,
} from '../src/engine/chartData'
import {
  button,
  choose,
  createNote,
  datasetRow,
  openDatasets,
  expectDataset,
  section,
  toast,
  upload,
} from './support'

const demo = readDemo()

test('types preserve identifiers, date validity, integer bins and exact cumulative counts', () => {
  const dataset = parseCsv(
    'id;gün;sayı;oran;grup;boş;yorum\n' +
      Array.from({ length: 33 }, (_, i) =>
        [
          String(i).padStart(3, '0'),
          '29.02.2024',
          i,
          i / 5,
          'ABC'[i % 3],
          '',
          'Bir cümle ' + i,
        ].join(';'),
      ).join('\n'),
    'test',
    'test.csv',
  )
  expect(dataset.columns.map((c) => c.kind)).toEqual([
    'id',
    'date',
    'number',
    'number',
    'category',
    'empty',
    'text',
  ])
  expect(
    timelineBins(
      [
        { label: '2024-02-28', count: 1 },
        { label: '2024-03-01', count: 2 },
      ],
      false,
    )[1],
  ).toEqual({ label: '2024-02-29', count: 0 })
  expect(dateKey('2023-02-29')).toBeNull()
  expect(dateKey('29.02.2024')).toBe('2024-02-29')
  const numeric = describeNumericDistribution(dataset, 2)!
  expect(numeric.bars[0]).toEqual({ from: 0, to: 2, count: 3 })
  expect(numeric.bars.at(-1)).toEqual({ from: 30, to: 32, count: 3 })
  expect(cumulativeCount(numeric.values, 16)).toBe(17)
  expect(dataset.columns[3].bars.reduce((n, b) => n + b.count, 0)).toBe(33)
  expect(
    groupCategories(
      Array.from({ length: 10 }, (_, i) => ({ label: String(i), count: 1 })),
    ).groups.map(({ count }) => count),
  ).toEqual([1, 1, 1, 1, 1, 1, 1, 3])
})

test('manual types survive reopening with notes and can revert to inferred types', async ({
  page,
}) => {
  await page.goto('/')
  await upload(page, 'türler.csv')
  await createNote(page, 'Koru', 'Test notu')
  await section(page, 'Sütunlar').click()
  await button(page, 'adet Sayısal').click()
  await choose(page, /^Sütun türü:/, 'Kategorik')
  // Tür hemen değişir, bildirimdeki "Geri al" eskisine döndürür.
  await expect(button(page, 'adet Kategorik')).toBeVisible()
  await expect(toast(page)).toContainText('Tür değişti: adet · Kategorik')
  await toast(page).getByRole('button', { name: 'Geri al' }).click()
  await expect(button(page, 'adet Sayısal')).toBeVisible()
  await expect(toast(page)).toHaveCount(0)
  await choose(page, /^Sütun türü:/, 'Kategorik')
  await expect(button(page, 'adet Kategorik')).toBeVisible()
  await page.reload()
  await expect(button(page, 'adet Kategorik')).toBeVisible()
  await section(page, 'Genel bakış').click()
  await expect(page.getByRole('columnheader', { name: 'adet Kategorik' })).toBeVisible()
  await section(page, 'Notlar').click()
  await expect(page.locator('.note-card')).toContainText('Test notu')
  await section(page, 'Sütunlar').click()
  await button(page, 'adet Kategorik').click()
  await choose(page, /^Sütun türü:/, 'Sayısal Otomatik')
  await expect(button(page, 'adet Sayısal')).toBeVisible()
})

test('sample orders cover all column kinds with stable totals and a full year', () => {
  expect(demo.rows).toHaveLength(1500)
  expect(demo.duplicateRows).toBe(12)
  expect(demo.columns.slice(0, 15).map((c) => c.kind)).toEqual([
    'id',
    'date',
    'category',
    'category',
    'category',
    'category',
    'number',
    'number',
    'number',
    'number',
    'number',
    'number',
    'text',
    'category',
    'empty',
  ])
  const cities = frequencies(demo, 2)
  const { rest } = groupCategories(cities)
  expect(cities).toHaveLength(19)
  expect(cities).toContainEqual({ label: 'Eskişehir', count: 60 })
  expect(rest).toHaveLength(12)
  expect(rest).toContainEqual({ label: 'Muğla', count: 59 })
  expect(rest.reduce((sum, item) => sum + item.count, 0)).toBe(147)
  expect(rest).toContainEqual(expect.objectContaining({ label: 'Rize', count: 9 }))
  expect(demo.columns[6].missing).toBeGreaterThan(0)
  expect(demo.rows.some((row) => row[1] === '2025-12-31')).toBe(true)
  expect(
    demo.rows.every(
      (row) =>
        Math.round((+row[7] * Math.round(+row[8] * 100) * (100 - +row[9])) / 100) ===
        Math.round(+row[10] * 100),
    ),
  ).toBe(true)
})

test('old example keeps its own column notes after adding the new example', async ({ page }) => {
  await page.goto('/')
  await expectDataset(page, demo.name)
  await page.evaluate(async () => {
    const id = 'demo-siparisler-v1'
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('veri-atlasi', 1)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('workspaces', 'readwrite')
      tx.objectStore('workspaces').put({
        id,
        isDemo: true,
        name: 'ornek_siparisler.csv',
        rowCount: 120,
        roles: [
          'excluded',
          'excluded',
          'excluded',
          'excluded',
          'excluded',
          'target',
          'excluded',
          'excluded',
        ],
        notes: { general: '', columns: { 5: 'Eski tutar notu' } },
      })
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    db.close()
    localStorage.setItem('veri-atlasi.active.v1', id)
  })
  await page.goto('/')
  await expectDataset(page, 'ornek_siparisler.csv')
  await section(page, 'Notlar').click()
  await expect(page.locator('.note-card')).toContainText('Eski tutar notu')
  await openDatasets(page)
  await datasetRow(page, demo.name, '1.500 satır · 19 sütun · Örnek veri').click()
  await section(page, 'Notlar').click()
  await expect(page.getByText('Eski tutar notu')).toHaveCount(0)
})

test('overview starts on the suggested column after navigation, reload and upload', async ({
  page,
}) => {
  await page.goto('/')
  const picker = page.getByRole('button', { name: /^Dağılım sütunu:/ })
  await expect(picker).toHaveText('Sipariş Tarihi')
  await choose(page, /^Dağılım sütunu:/, 'Şehir Kategorik')
  await section(page, 'Bulgular').click()
  await section(page, 'Genel bakış').click()
  await expect(picker).toHaveText('Sipariş Tarihi')
  await choose(page, /^Dağılım sütunu:/, 'Toplam Tutar Sayısal')
  await page.reload()
  await expect(picker).toHaveText('Sipariş Tarihi')
  await upload(page, 'sıra.csv')
  await expect(picker).toHaveText('grup')
})

const chart = (page: Page, name: string) => page.getByRole('figure', { name, exact: true })

test('dağılımda aralık seçilir, bütün grafikler boşluk bırakmadan doğrudan görünür', async ({
  page,
}) => {
  await page.goto('/datasets/demo/columns/9')
  const histogram = chart(page, 'Dağılım')
  const reading = histogram.locator('.chart-summary')
  await expect(reading).toHaveText('592,26 veya altında: 750 kayıt · %50')
  await histogram.getByRole('slider').press('End')
  await expect(reading).toHaveText('11.015,58 veya altında: 1.500 kayıt · %100')
  const bars = histogram.locator('.histogram-bars')
  const { width } = (await bars.boundingBox())!
  await bars.click({ position: { x: width / 4, y: 20 } })
  await expect(histogram.getByRole('slider')).toHaveValue('25')

  // İki ana grafik aynı satırdadır, telefonda alt alta gelir.
  const box = chart(page, 'Kutu grafiği')
  await expect(box).toContainText('2.114,09 üstündeki 132 kayıt aykırı değer adayı.')
  // Ölçeğin son sayısı grafiğin dışına taşmaz.
  const rightEdge = (selector: string) =>
    box
      .locator(selector)
      .last()
      .evaluate((element) => element.getBoundingClientRect().right)
  expect(await rightEdge('.scale-ticks span')).toBeLessThanOrEqual(await rightEdge('.scale-ticks'))
  // İkisi aynı anda ölçülür, ekranın açılış hareketi arayı bozmasın.
  const tops = () =>
    page
      .locator('[data-chart="histogram"], [data-chart="box"]')
      .evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().top))
  const [left, right] = await tops()
  expect(left).toBe(right)

  // Bütün grafikler doğrudan görünür, satırlarda boş yer kalmaz.
  await expect(chart(page, 'Kümülatif dağılım')).toBeVisible()
  await expect(page.locator('.column-inspector details')).toHaveCount(1)
  const gaps = await page.locator('.chart-grid').evaluate((grid) => {
    const right = grid.getBoundingClientRect().right
    const rows = new Map<number, number>()
    for (const card of grid.children) {
      const box = card.getBoundingClientRect()
      rows.set(Math.round(box.top), Math.max(rows.get(Math.round(box.top)) ?? 0, box.right))
    }
    return [...rows.values()].map((end) => Math.round(right - end))
  })
  expect(gaps).toEqual(gaps.map(() => 0))
  await button(page, 'Toplam Tutar Sayısal').click()
  await expect(chart(page, 'Kümülatif dağılım')).toBeVisible()
  await page.setViewportSize({ width: 375, height: 780 })
  const [above, below] = await tops()
  expect(below).toBeGreaterThan(above)
})

test('ölçek dağılımı, grup seçimi kutuları değiştirir', async ({ page }) => {
  await page.goto('/datasets/demo/columns/9')
  const heights = () =>
    page
      .locator('.histogram-bars span')
      .evaluateAll((bars) => bars.map((bar) => (bar as HTMLElement).style.height))
  const scale = page.getByRole('button', { name: /^Ölçek:/ })
  await expect(scale).toHaveText('Logaritmik')
  const logarithmic = await heights()
  await choose(page, /^Ölçek:/, 'Doğrusal')
  await expect(scale).toHaveText('Doğrusal')
  expect(await heights()).not.toEqual(logarithmic)

  const groups = page.locator('.grouped-boxes')
  await expect(groups).toContainText('132 aday')
  await expect(groups).toContainText('17 aday')
  await expect(groups.locator('li')).toHaveCount(9)
  await choose(page, /^Grup sütunu:/, 'Şehir')
  await expect(groups.locator('li')).toHaveCount(12)
  await button(page, 'Tümünü göster (18)').click()
  await expect(groups.locator('li')).toHaveCount(18)
  // Açılan liste kendi içinde kayar, ölçek altta görünür kalır.
  await expect(groups.locator('.short-list')).toHaveCSS('max-height', '352px')
  await expect(groups.locator('.scale-ticks')).toHaveCSS('position', 'sticky')
})

test('kategoriler kısa listeyle başlar, açılır ve aranır; halka ile şerit aynı payları yazar', async ({
  page,
}) => {
  const shares = groupCategories([
    { label: 'A', count: 172 },
    { label: 'B', count: 8 },
    ...Array.from({ length: 20 }, (_, i) => ({ label: String(i), count: 1 })),
  ])
  expect(shares.groups.map((item) => item.count)).toEqual([172, 8, 20])

  await page.goto('/datasets/demo/columns/3')
  const categories = chart(page, 'Kategori oranları')
  const rows = categories.locator('.bar-rows li')
  await expect(categories.locator('.chart-summary')).toHaveText('19 farklı değer')
  await expect(rows).toHaveCount(8)
  await expect(rows.first()).toHaveText('İstanbul390 %26')
  const toggle = button(page, 'Tümünü göster (19)')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await toggle.press('Enter')
  await expect(rows).toHaveCount(19)
  await button(page, 'Daha az göster').press('Enter')
  await expect(rows).toHaveCount(8)
  const search = categories.getByRole('searchbox')
  await search.fill('rize')
  await expect(rows).toHaveText(['Rize9 %0,6'])
  await search.fill('yok böyle')
  await expect(categories.getByRole('status')).toHaveText('Sonuç yok')
  await button(page, 'Aramayı temizle').click()
  await expect(search).toBeFocused()
  await expect(rows).toHaveCount(8)

  const ring = page.locator('.ring-labels li')
  await expect(ring).toHaveCount(8)
  await expect(ring.last()).toContainText('Diğer 12')
  await expect(page.locator('.ring-center')).toHaveText('1.500Dolu kayıt')
  await expect(page.locator('.stacked > ul > li')).toHaveCount(8)
})

test('halka grafiğin adları dar ve geniş kartta kesilmez, birbirine değmez', async ({ page }) => {
  for (const width of [1280, 1000, 900, 390, 360]) {
    await page.setViewportSize({ width, height: 800 })
    for (const column of [1, 4]) {
      await page.goto(`/datasets/demo/columns/${column}`)
      await expect(page.locator('.ring')).toBeVisible()
      const problems = await page.locator('.ring-labels li').evaluateAll((labels) => {
        const boxes = labels.map((label) => label.getBoundingClientRect())
        return labels.flatMap((label, index) => {
          const name = label.querySelector('span')!
          const next = boxes[index + 1]
          const touches =
            next &&
            boxes[index].right > next.left &&
            next.right > boxes[index].left &&
            boxes[index].bottom > next.top + 1 &&
            next.bottom > boxes[index].top + 1
          return [
            ...(name.scrollWidth > name.clientWidth + 1 ? [`kesik: ${name.textContent}`] : []),
            ...(touches ? [`üst üste: ${name.textContent}`] : []),
          ]
        })
      })
      expect(problems, `${width} px, ${column}. sütun`).toEqual([])
    }
  }
})

test('tarih grafikleri aylık ortalamayı, haftalık çizgiyi ve çeyrek toplamlarını gösterir', async ({
  page,
}) => {
  await page.goto('/datasets/demo/columns/2')
  await expect(chart(page, 'Aylık kayıtlar').locator('.chart-summary')).toHaveText(
    'En yoğun ay haziran: 152 kayıt. Kesikli çizgi ortalama: 125.',
  )
  const timeline = chart(page, 'Zaman içinde')
  await expect(timeline.locator('.bar-chart')).toHaveAttribute('data-line', 'true')
  await expect(timeline.locator('dd')).toHaveCount(4)
  const totals = await timeline.locator('dd').allTextContents()
  expect(totals.reduce((sum, value) => sum + Number(value.replace('.', '')), 0)).toBe(1500)
  await page.goto('/datasets/demo/columns/16')
  await expect(page.locator('.chart-note').first()).toContainText(
    '1 kaydın tarihi okunamadığı için grafikte yok.',
  )
})

test('hovering or tapping a bar shows its value above the chart', async ({ page }) => {
  await page.goto('/datasets/demo/columns/2')
  const monthly = chart(page, 'Aylık kayıtlar')
  const reading = monthly.locator('.chart-summary')
  const cells = monthly.locator('.bar-cell')
  // Seçim yokken en yüksek ve en düşük ay işaretlidir.
  await expect(monthly.locator('.bar-cell[data-active="true"]')).toHaveCount(2)
  const initial = (await reading.textContent())!
  await cells.first().hover()
  await expect(cells.first()).toHaveAttribute('data-active', 'true')
  await expect(reading).not.toHaveText(initial)
  const first = (await reading.textContent())!
  await page.mouse.move(0, 0)
  await expect(reading).toHaveText(initial)

  await cells.first().click()
  await page.mouse.move(0, 0)
  await expect(cells.first()).toHaveAttribute('aria-pressed', 'true')
  await expect(reading).toHaveText(first)
  await cells.first().click()
  await page.mouse.move(0, 0)
  await expect(reading).toHaveText(initial)
  await cells.first().click()
  await page.locator('h1').click()
  await expect(cells.first()).toHaveAttribute('aria-pressed', 'false')
  await expect(reading).toHaveText(initial)
})

test('arrow keys walk the bars', async ({ page }) => {
  await page.goto('/datasets/demo/columns/2')
  const cells = chart(page, 'Aylık kayıtlar').locator('.bar-cell')
  // Fare tıklaması odak vermez.
  await cells.first().click()
  await expect(cells.first()).not.toBeFocused()
  await page.keyboard.press('Tab')
  await cells.first().focus()
  await page.keyboard.press('End')
  await expect(cells.last()).toBeFocused()
  await expect(cells.last()).toHaveAttribute('data-active', 'true')
  await page.keyboard.press('ArrowLeft')
  await expect(cells.nth(-2)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(cells.nth(-2)).toHaveAttribute('data-active', 'false')
})

test.describe('dokunmatik ekran', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })

  test('dokunma değeri gösterir, sayfayı kaydırmak çubuk seçmez', async ({ page }) => {
    await page.goto('/datasets/demo/columns/2')
    const cell = chart(page, 'Aylık kayıtlar').locator('.bar-cell').nth(4)
    const picked = page.locator('.bar-cell[aria-pressed="true"]')
    await cell.scrollIntoViewIfNeeded()
    await cell.tap()
    await expect(cell).toHaveAttribute('aria-pressed', 'true')
    await page.locator('#column-detail-title').tap()
    await expect(picked).toHaveCount(0)

    const box = (await cell.boundingBox())!
    const x = box.x + box.width / 2
    const before = await page.evaluate(() => scrollY)
    const cdp = await page.context().newCDPSession(page)
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', y?: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: y === undefined ? [] : [{ x, y }],
      })
    const start = box.y + box.height / 2
    await touch('touchStart', start)
    for (const step of [20, 40, 60, 80, 100]) await touch('touchMove', start - step)
    await touch('touchEnd')
    await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(before)
    await expect(picked).toHaveCount(0)
  })
})

test('sütun seçiminde bütün sütunlar dosyadaki sırasıyla tek listededir', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /^Dağılım sütunu:/ }).click()
  const options = page.getByRole('listbox').getByRole('option')
  await expect(page.getByRole('listbox').locator('li')).toHaveCount(19)
  await expect(options.first()).toContainText('Sipariş No')
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true')
})
