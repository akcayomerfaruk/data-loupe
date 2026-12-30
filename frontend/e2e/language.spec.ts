import { expect, test, type Page } from '@playwright/test'
import { readDemo } from '../src/engine/demo'
import { button, chooseFile, openDatasets, expectDataset, section, upload } from './support'

const demo = readDemo()

const languageKey = 'veri-atlasi.language.v1'

/** Ekrandaki ve ekran okuyucuya verilen metinlerde Türkçe harf içerenler. */
async function turkishTexts(page: Page, data: string[]) {
  const texts = await page.evaluate(() => {
    const found = [document.title]
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) found.push(walker.currentNode.textContent ?? '')
    for (const element of document.querySelectorAll('*'))
      for (const name of ['aria-label', 'aria-valuetext', 'title', 'placeholder'])
        found.push(element.getAttribute(name) ?? '')
    return found
  })
  // Dosyadan gelen metinler çevrilmez. Uzun olan önce çıkarılır.
  const values = [...data, 'Data Loupe', 'Türkçe'].sort((a, b) => b.length - a.length)
  const turkish = (text: string) => /[çğıöşüÇĞİÖŞÜ]/.test(text)
  return [...new Set(texts)]
    .filter(turkish)
    .map((text) => values.reduce((rest, value) => rest.replaceAll(value, ''), text))
    .filter(turkish)
}

test.describe('İngilizce cihaz', () => {
  test.use({ locale: 'en-GB' })

  test('bütün ekranlar İngilizce açılır, yalnızca dosyadaki veriler Türkçe kalır', async ({
    page,
  }) => {
    const data = [...new Set([...demo.columns.map(({ name }) => name), ...demo.rows.flat()])]
      .map((value) => value.trim())
      .filter(Boolean)
    const clean = async () => expect(await turkishTexts(page, data)).toEqual([])

    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Overview')
    await expect(page.getByText('1,500 records · 19 columns')).toBeVisible()
    await clean()

    await section(page, 'Columns').click()
    for (const [index, { name }] of demo.columns.entries()) {
      await page.goto(`/datasets/demo/columns/${index + 1}`)
      await expect(page.locator('#column-detail-title')).toHaveText(name)
      await clean()
    }

    for (const check of ['inconsistent', 'missing', 'repeat', 'constant', 'outlier', 'equal']) {
      await page.goto(`/datasets/demo/findings/${check}`)
      await expect(page.locator('.finding-advice').first()).toBeVisible()
      await clean()
    }

    await page.goto('/datasets/demo/report')
    await expect(page.locator('.report-paper h5').first()).toBeVisible()
    await clean()

    await section(page, 'Notes').click()
    await expect(page.getByText('4 notes', { exact: true })).toBeVisible()
    await clean()
    await button(page, 'New note').click()
    await button(page, 'Save').click()
    await expect(page.getByRole('alert')).toHaveText('Fill in this field.')
    await clean()

    for (const path of ['columns/99', 'findings/x', 'notes/x', 'x']) {
      await page.goto(`/datasets/demo/${path}`)
      await expect(page.locator('.page-message')).toBeVisible()
      await clean()
    }
    for (const path of ['/welcome', '/datasets', '/privacy']) {
      await page.goto(path)
      await expect(page.locator('h1')).toBeVisible()
      await clean()
    }
    await page.goto('/datasets/yok/overview')
    await expect(page.getByText('This dataset is not on this device')).toBeVisible()
    await clean()
  })

  test('filtre, sayı ve tarihi İngilizce yazımla okur', async ({ page }) => {
    await page.goto('/')
    await openDatasets(page)
    const csv = 'amount,day\n1234,2025-01-01\n1.234,2025-01-02\n7,2025-01-03'
    await chooseFile(page, 'amounts.csv', csv)
    await expectDataset(page, 'amounts.csv')

    await button(page, 'Add filter').click()
    const dialog = page.getByRole('dialog', { name: 'Preview filter' })
    await dialog.getByLabel('Value', { exact: true }).fill('1,234')
    await expect(dialog.getByText(/^1 record/)).toBeVisible()
    await button(page, 'Apply filter').click()
    await expect(page.getByRole('cell', { name: '1234', exact: true })).toBeVisible()

    await button(page, 'Edit filter').click()
    await page.getByRole('button', { name: /^Filter column:/ }).click()
    await page.getByRole('option', { name: /^day/ }).click()
    await button(page, 'Open calendar for Date').click()
    await button(page, 'Thursday, January 2, 2025, 1 record').click()
    await expect(dialog.getByLabel('Date', { exact: true })).toHaveValue('2025-01-02')
    await button(page, 'Apply filter').click()
    await expect(page.getByText('1 of 3 records matches.')).toBeVisible()
  })

  test('hatalı dosyayı satır numarasıyla İngilizce açıklar', async ({ page }) => {
    await page.goto('/')
    await openDatasets(page)
    await chooseFile(page, 'bad.csv', 'a,b\n1,2\n1,2,3')
    await expect(page.getByRole('alert')).toHaveText(
      'Data row 2 has extra fields. Columns in the header: 2. Fields in this row: 3.',
    )
    await expect(page.locator('.import-card li')).toHaveText([
      'Check row 3 in Excel, the first row is the header.',
      'Put text that contains a comma in double quotes.',
    ])
    expect(await turkishTexts(page, [])).toEqual([])
  })

  test('kullanıcının Türkçe seçimi cihaz dilinden önce gelir ve hatırlanır', async ({ page }) => {
    await page.addInitScript((key) => localStorage.setItem(key, 'tr'), languageKey)
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Genel bakış')
    await expect(page.locator('html')).toHaveAttribute('lang', 'tr')
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Genel bakış')
  })
})

test('önceki sürümün Türkçe yazılmış grafik kaydı yenilenir ve İngilizce de okunur', async ({
  page,
}) => {
  await page.goto('/')
  const rows = Array.from({ length: 40 }, (_, i) => `${i * 100.5};x`).join('\n')
  await upload(page, 'eski.csv', `tutar;grup\n${rows.replaceAll('.', ',')}`)
  await page.evaluate(async () => {
    const id = localStorage.getItem('veri-atlasi.active.v1')!
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('veri-atlasi', 1)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('datasets', 'readwrite')
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
      const store = transaction.objectStore('datasets')
      const request = store.get(id)
      request.onsuccess = () => {
        const record = request.result
        record.profileVersion = 7
        record.columns[0].bars = [{ label: '0–3.919,5', count: 40 }]
        store.put(record)
      }
    })
    db.close()
  })
  const chart = page.locator('.overview-grid .chart-card')
  await page.reload()
  await expect(chart.locator('.chart-ends span').first()).toHaveText('0')
  await expect(chart.locator('.chart-summary')).toHaveText('1.959,75 veya altında: 20 kayıt · %50')
  expect(await chart.locator('.histogram-bars span').count()).toBeGreaterThan(3)

  await page.evaluate((key) => localStorage.setItem(key, 'en'), languageKey)
  await page.reload()
  await expect(chart.locator('.chart-summary')).toContainText('1,959.75')
})
