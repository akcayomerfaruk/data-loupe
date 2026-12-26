import { demo } from '../src/engine/demo'
import { expect, test, type Page } from '@playwright/test'
import { parseCsv } from '../src/engine/csv'
import { advice, repeatAdvice } from '../src/features/findings/findingAdvice'
import { summarizeRepeats } from '../src/engine/evidence'
import { findingDetail, findingTitle } from '../src/features/findings/findingText'
import {
  checks,
  type Check,
  type Finding,
  type FindingOf,
  inspectDataset,
  numericView,
} from '../src/engine/findings'
import type { Dataset } from '../src/engine/types'
import { createI18n } from '../src/i18n/i18n'
import { button, choose, figure, noteForm, section, upload, chooseFinding } from './support'

const csv =
  'kod;sehir;bas;son;bos;es;isaret\nA;Ankara;2025-01-03;2025-01-01;;Ankara;-\nA;ANKARA;2025-01-03;2025-01-05;;ANKARA;\nA;Ankara;2025-01-03;2025-01-01;;Ankara;-'
const tr = createI18n('tr')
const suggest = (dataset: Dataset, item: Finding) => {
  const { text, more = '' } = advice(tr, dataset, item as Exclude<Finding, { type: 'repeat' }>)
  return `${text} ${more}`
}
const card = (page: Page, name: string) =>
  page.locator('.finding-card').filter({ has: page.getByRole('heading', { name, exact: true }) })
const title = (dataset: Dataset, item: Finding) => findingTitle(tr, dataset, item)

test('local findings preserve evidence', () => {
  const dataset = parseCsv(csv, 'findings', 'findings.csv')
  expect(
    inspectDataset(dataset, 'missing').map((item) => [title(dataset, item), item.rows]),
  ).toEqual([['isaret', [1]]])
  expect(inspectDataset(dataset, 'repeat')[0].rows).toEqual([0, 2])
  expect(inspectDataset(dataset, 'equal')[0].columns).toEqual([1, 5])
  expect(inspectDataset(dataset, 'constant').map((item) => title(dataset, item))).toContain('bos')
})

test('findings show source rows, a conditional suggestion and a note linked to the check', async ({
  page,
}) => {
  await page.goto('/')
  await upload(page, 'findings.csv', csv)
  await section(page, 'Bulgular').click()
  await button(page, 'Eksik değerler').click()
  await expect(page.locator('.check-nav .list-row')).toHaveCount(6)
  const picker = page.getByRole('button', { name: /^İncelenen bulgu:/ })
  if (await picker.count()) await chooseFinding(page, 'isaret')
  const item = card(page, 'isaret')
  await expect(item).toContainText('Eksikliğin anlamını araştır')
  await expect(item.locator('.row-numbers')).toHaveText(['2', '1, 3'])

  await button(page, 'Not al').click()
  const form = noteForm(page, 'Yeni not')
  await expect(form.getByRole('button', { name: /^Neyle ilgili/ })).toHaveText('Eksik değerler')
  await form.getByLabel('Not', { exact: true }).fill('Kaynağa soruldu')
  await form.getByLabel('Not', { exact: true }).press('Control+Enter')
  await expect(form).toBeHidden()
  await expect(page).toHaveURL(/\/findings\/missing$/)

  await page.reload()
  await section(page, 'Notlar').click()
  await choose(page, /^Not türü:/, 'Sütun')
  await expect(page.locator('.note-card')).toHaveCount(0)
  await expect(page.getByText('Aramana uyan not yok.')).toBeVisible()
  await choose(page, /^Not türü:/, 'Bulgu')
  await expect(page.locator('.note-card')).toContainText('Kaynağa soruldu')
  await expect(page.locator('.note-card .note-tag')).toHaveText('Eksik değerler')
})

test('the existing example demonstrates all six automatic checks', () => {
  expect(checks).toHaveLength(6)
  for (const check of checks) {
    expect(inspectDataset(demo, check).length, check).toBeGreaterThan(0)
  }
})

test('demo inspection summary matches expected counts, row totals and titles', () => {
  const summarize = (check: Check) => {
    const items = inspectDataset(demo, check)
    return {
      count: items.length,
      rowCounts: items.map((item) => item.rows.length),
      totalRows: items.reduce((sum, item) => sum + item.rows.length, 0),
      titles: items.map((item) => title(demo, item)),
    }
  }

  expect(summarize('inconsistent')).toEqual({
    count: 2,
    rowCounts: [1, 2],
    totalRows: 3,
    titles: ['Ürün Kategorisi', 'Teslimat Tarihi'],
  })

  expect(summarize('missing')).toEqual({
    count: 3,
    rowCounts: [52, 41, 250],
    totalRows: 343,
    titles: ['Müşteri Yaşı', 'Teslimat Süresi', 'Müşteri Yorumu'],
  })

  const repeat = summarize('repeat')
  expect(repeat.count).toBe(12)
  expect(repeat.rowCounts).toEqual(Array(12).fill(2))
  expect(repeat.totalRows).toBe(24)
  expect(repeat.titles.every((text) => /^Kayıt \d+$/.test(text))).toBe(true)

  expect(summarize('constant')).toEqual({
    count: 2,
    rowCounts: [0, 0],
    totalRows: 0,
    titles: ['Kupon Kodu', 'Satış Kanalı'],
  })

  expect(summarize('outlier')).toEqual({
    count: 3,
    rowCounts: [132, 115, 66],
    totalRows: 313,
    titles: ['Birim Fiyat', 'Toplam Tutar', 'Teslimat Süresi'],
  })

  expect(summarize('equal')).toEqual({
    count: 1,
    rowCounts: [0],
    totalRows: 0,
    titles: ['Şehir ve Fatura Şehri'],
  })
})

const evidenceCsv = [
  'id;yas;sehir;tarih;skor;durum',
  '1;25;Ankara;2025-01-01;3;aktif',
  '2;;ankara;01.02.2025;1;Aktif',
  '3;31;Ankara ;2025-13-01;0;pasif',
  '4;bilinmiyor;İstanbul;2025-02-28;2;aktif',
  '5;40;istanbul;2025-03-01;-;aktif',
  '6;999;Izmir;2025-03-02;5;aktif',
  '7;28;İzmir;2025-03-03;6;aktif',
  '8;27;İzmir;2025-03-04;7;aktif',
  '9;33;İzmir;2025-03-05;4;aktif',
  '10;29;İzmir;2025-03-06;5;aktif',
  '11;30;İzmir;2025-03-07;6;aktif',
].join('\n')

test('mostly-numeric columns support outlier and missing checks without mutating column kinds', () => {
  const dataset = parseCsv(evidenceCsv, 'evidence', 'evidence.csv')

  const yasView = numericView(dataset, 1)
  expect(yasView?.nonNumericRows).toEqual([3])

  const outliers = inspectDataset(dataset, 'outlier')
  const yasOutlier = outliers.find((item) => title(dataset, item) === 'yas')
  expect(yasOutlier?.rows).toEqual([5])

  const yasMissing = inspectDataset(dataset, 'missing').find(
    (item) => title(dataset, item) === 'yas',
  )!
  const yasAdvice = suggest(dataset, yasMissing)
  expect(yasAdvice).toContain('medyanı')

  const demoMissing = inspectDataset(demo, 'missing')
  const commentMissing = demoMissing.find((item) => title(demo, item) === 'Müşteri Yorumu')!
  expect(findingDetail(tr, demo, commentMissing)).toContain('N/A')
  expect(commentMissing.rows).toHaveLength(250)

  const demoOutliers = inspectDataset(demo, 'outlier')
  expect(demoOutliers.every((item) => (item as FindingOf<'outlier'>).lowerFence === null)).toBe(
    true,
  )

  // Bulgular sütun türlerini değiştirmez. Teslimat Tarihi, iki uymayan değere rağmen tarihtir.
  expect(demo.columns[15].kind).toBe('date')
  expect(demo.columns[6].kind).toBe('number')
})

test('advice uses real column numbers, concrete examples and conditional Turkish', () => {
  const missing = inspectDataset(demo, 'missing')
  const ageMissing = missing.find((item) => title(demo, item) === 'Müşteri Yaşı')!
  const ageAdvice = suggest(demo, ageMissing)
  expect(ageAdvice).toContain('Eksikliğin anlamını araştır.')
  expect(ageAdvice).toContain('medyanı (45)')
  expect(ageAdvice).toContain('Ortalama')
  expect(ageAdvice).toContain('analiz dışında bırakmak da bir seçenek')

  const commentMissing = missing.find((item) => title(demo, item) === 'Müşteri Yorumu')!
  const commentAdvice = suggest(demo, commentMissing)
  expect(commentAdvice).toContain('isteğe bağlıysa')
  expect(commentAdvice).toContain('N/A')

  const repeatItems = inspectDataset(demo, 'repeat') as FindingOf<'repeat'>[]
  expect(repeatAdvice(tr, demo, summarizeRepeats(demo, repeatItems)).text).toContain(
    '1.489–1.500. satırlarda',
  )

  const equalItem = inspectDataset(demo, 'equal')[0]
  const equalAdvice = suggest(demo, equalItem)
  expect(equalAdvice).toContain('Bir sütun diğerinden kopyalanmış olabilir.')

  const unitPriceOutlier = inspectDataset(demo, 'outlier').find(
    (item) => title(demo, item) === 'Birim Fiyat',
  )!
  const unitPriceCol = demo.columns[unitPriceOutlier.columns[0]]
  const outlierAdvice = suggest(demo, unitPriceOutlier)
  const rightSkewed =
    unitPriceOutlier.rows.length / unitPriceCol.present > 0.05 &&
    (unitPriceCol.numeric?.skewness ?? 0) >= 1
  if (rightSkewed) {
    expect(outlierAdvice).toContain('sağa çarpık')
  } else {
    expect(outlierAdvice).toContain('ölçü birimini kontrol et')
  }
  expect(outlierAdvice).toContain('Ürün Kategorisi grubuyla karşılaştırınca 17 aday kalıyor.')

  const evidenceDataset = parseCsv(evidenceCsv, 'evidence', 'evidence.csv')
  const yasOutlier = inspectDataset(evidenceDataset, 'outlier').find(
    (item) => title(evidenceDataset, item) === 'yas',
  )!
  const skewedOutlierAdvice = suggest(evidenceDataset, yasOutlier)
  expect(skewedOutlierAdvice).toContain('sağa çarpık')
  expect(skewedOutlierAdvice).toContain('logaritmik ölçekte')

  const smallOutlierCsv = [
    'yas',
    ...Array.from({ length: 20 }, (_, i) => String(25 + (i % 10))),
    '999',
  ].join('\n')
  const smallOutlierDataset = parseCsv(smallOutlierCsv, 'small-outlier', 'small-outlier.csv')
  const smallOutlierItem = inspectDataset(smallOutlierDataset, 'outlier')[0]
  const smallOutlierAdvice = suggest(smallOutlierDataset, smallOutlierItem)
  expect(smallOutlierAdvice).toContain('Az sayıda aday var: 999.')

  const edgeCsv = [
    'kat;bosluk;yuksek;ondalik',
    'A;Ankara;;1,5',
    'A;Ankara ;;2,5',
    'A;Ankara;;3.5',
    'B;Ankara;dolu;4,5',
    ';Ankara;dolu;5,5',
  ].join('\n')
  const edgeDataset = parseCsv(edgeCsv, 'edge', 'edge.csv')

  const katMissing = inspectDataset(edgeDataset, 'missing').find(
    (item) => title(edgeDataset, item) === 'kat',
  )!
  const katAdvice = suggest(edgeDataset, katMissing)
  expect(edgeDataset.columns[0].kind).toBe('category')
  expect(katAdvice).toContain("En sık değer 'A' (%75)")
  expect(katAdvice).toContain("'Bilinmiyor'")

  const highMissing = inspectDataset(edgeDataset, 'missing').find(
    (item) => title(edgeDataset, item) === 'yuksek',
  )!
  const highAdvice = suggest(edgeDataset, highMissing)
  expect(highAdvice).toContain('Kayıtların %60 kadarı boş.')
})

test('phone findings use the selector and stay inside the screen when lists open', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/')
  await section(page, 'Bulgular').click()
  await expect(page.locator('.check-nav')).toBeHidden()
  await button(page, 'Sonraki kontrol').click()
  await expect(page).toHaveURL('/datasets/demo/findings/missing')
  await expect(page.getByRole('heading', { name: 'Boşluklar nerede?' })).toBeVisible()
  await chooseFinding(page, 'Müşteri Yaşı')
  const age = card(page, 'Müşteri Yaşı')
  await age.getByRole('button', { name: '52 satırın tümünü göster' }).click()
  expect((await age.locator('.row-numbers').innerText()).split(', ')).toHaveLength(52)
  await age.getByRole('button', { name: 'Daha az göster' }).click()
  await expect(age.locator('.row-numbers')).toHaveText(/^6, 24, 82, .*…$/)

  await choose(page, /^İncelenen kontrol:/, 'Aykırı değer adayları 3 sütun')
  await card(page, 'Birim Fiyat').getByRole('button', { name: '132 satırın tümünü göster' }).click()
  await expect(page.locator('.evidence-table tbody tr')).toHaveCount(132)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  await choose(page, /^İncelenen kontrol:/, 'Tekrarlanan satırlar 12 grup')
  await expect(page.locator('.evidence-table tbody tr')).toHaveCount(5)
  await button(page, '12 satırın tümünü göster').click()
  await expect(page.locator('.evidence-table tbody tr')).toHaveCount(12)
  await expect(page.locator('.evidence-table tbody tr').first()).toHaveText('S-10048481.489')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})

test('marks are kept after a reload, can be changed and cleared, and stay with their dataset', async ({
  page,
}) => {
  await page.goto('/datasets/demo/findings/missing')
  await chooseFinding(page, 'Müşteri Yaşı')
  const age = card(page, 'Müşteri Yaşı')
  const badge = age.locator('.mark-badge')
  await expect(badge).toHaveText('İncelenmedi')
  await age.getByRole('button', { name: 'İncelendi', exact: true }).click()
  await expect(badge).toHaveText('İncelendi')
  // İşaretlenen kart yerinde kalır, sıradakine okla geçilir ve listede kararı yazar.
  await button(page, 'Sonraki bulgu').click()
  await expect(card(page, 'Teslimat Süresi').locator('.mark-badge')).toHaveText('İncelenmedi')
  await page.reload()
  await page.getByRole('button', { name: /^İncelenen bulgu:/ }).click()
  await expect(page.getByRole('option', { name: /^Müşteri Yaşı/ })).toContainText('İncelendi')
  await page.getByRole('option', { name: /^Müşteri Yaşı/ }).click()
  await expect(badge).toHaveText('İncelendi')

  await age.getByRole('button', { name: 'Sorun değil', exact: true }).click()
  await expect(badge).toHaveText('Sorun değil')
  await button(page, 'Aykırı değer adayları').click()
  const price = card(page, 'Birim Fiyat')
  await price.getByRole('button', { name: 'İncelendi', exact: true }).click()
  await expect(price.locator('.mark-badge')).toHaveText('İncelendi')
  await chooseFinding(page, 'Toplam Tutar')
  await expect(card(page, 'Toplam Tutar').locator('.mark-badge')).toHaveText('İncelenmedi')
  await page.reload()
  await expect(price.locator('.mark-badge')).toHaveText('İncelendi')
  // İki bulguya bakıldı: ilerleme çubuğu, liste ve menü aynı sayıyı söyler.
  await expect(page.locator('.check-nav > p')).toHaveText('12 bulgudan 2 tanesine baktın')
  await expect(page.locator('.check-nav .list-row', { hasText: 'Aykırı' })).toContainText('1/3')
  await expect(section(page, 'Bulgular').locator('.navigation-badge')).toHaveText('10')
  await button(page, 'Eksik değerler').click()
  await chooseFinding(page, 'Müşteri Yaşı')
  await expect(badge).toHaveText('Sorun değil')
  await age.getByRole('button', { name: 'Sorun değil', exact: true }).click()
  await expect(badge).toHaveText('İncelenmedi')
  await page.reload()
  await chooseFinding(page, 'Müşteri Yaşı')
  await expect(badge).toHaveText('İncelenmedi')

  await upload(page, 'baska.csv', 'a,b\n1,x\n,y\n3,z')
  await section(page, 'Bulgular').click()
  await expect(page.locator('.mark-badge')).toHaveText(['İncelenmedi'])
})

test('the list is copied with its real row numbers, a refused copy says so', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/datasets/demo/findings/inconsistent')
  const dates = card(page, 'Teslimat Tarihi')
  await dates.getByRole('button', { name: 'Listeyi kopyala' }).click()
  await expect(dates.getByRole('button', { name: 'Kopyalandı' })).toBeVisible()
  expect((await page.evaluate(() => navigator.clipboard.readText())).split(/\r?\n/)).toEqual([
    'Teslimat Tarihi · 2 kayıt diğer tarihlere uymuyor',
    'Satır\tDeğer\tNeden?',
    '1402\t31.02.2025\tŞubat ayında 31 gün yok',
    '1403\t12.06.2025\tYazım farklı, diğerleri 2025-06-12 gibi',
  ])

  await page.goto('/datasets/demo/findings/outlier')
  await card(page, 'Birim Fiyat').getByRole('button', { name: 'Listeyi kopyala' }).click()
  await expect
    .poll(
      async () => (await page.evaluate(() => navigator.clipboard.readText())).split(/\r?\n/).length,
    )
    .toBe(134)

  await page.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new DOMException('', 'NotAllowedError'))
  })
  await button(page, 'Tekrarlanan satırlar').click()
  await card(page, '12 satır iki kez yazılmış')
    .getByRole('button', { name: 'Listeyi kopyala' })
    .click()
  await expect(page.getByRole('alert')).toContainText('Tarayıcı kopyalamaya izin vermedi')
})

test('sharing is offered only where the device has a share menu', async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { shared: [] })
    navigator.share = (data) => {
      ;(window as unknown as { shared: unknown[] }).shared.push(data)
      return Promise.resolve()
    }
  })
  await page.goto('/datasets/demo/findings/repeat')
  await button(page, 'Paylaş').click()
  const [data] = await page.evaluate(() => (window as unknown as { shared: ShareData[] }).shared)
  expect(data.title).toBe('12 satır iki kez yazılmış')
  expect(data.text).toContain('S-10048\t48\t1489')

  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined })
  })
  await page.reload()
  await expect(button(page, 'Listeyi kopyala')).toBeVisible()
  await expect(button(page, 'Paylaş')).toHaveCount(0)
})

test('checks without findings, too little data and a failed calculation have their own screens', async ({
  page,
}) => {
  await page.goto('/')
  await upload(page, 'temiz.csv', 'a,b\n1,x\n2,x\n3,y\n4,y')
  await section(page, 'Bulgular').click()
  await expect(page.locator('.check-nav')).toContainText('Hiçbir kontrolde bulgu yok')
  await expect(page.getByRole('heading', { name: 'Bu kontrolde bulgu yok' })).toBeVisible()
  await expect(page.locator('.mark-badge')).toHaveCount(0)
  await upload(page, 'tek.csv', 'ad\nx')
  await section(page, 'Bulgular').click()
  await button(page, 'Aykırı değer adayları').click()
  await expect(page.locator('.finding-empty')).toBeVisible()

  await page.addInitScript(() => {
    const NativeWorker = window.Worker
    let fail = true
    window.Worker = class extends NativeWorker {
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        if (!String(url).includes('findings') || !fail) return
        fail = false
        setTimeout(() => this.dispatchEvent(new ErrorEvent('error')))
      }
      postMessage(message: unknown) {
        setTimeout(() => super.postMessage(message), 50)
      }
    }
  })
  await page.goto('/datasets/demo/findings/missing')
  await expect(page.getByRole('heading', { name: 'Bulgular hesaplanamadı' })).toBeVisible()
  await button(page, 'Yeniden dene').click()
  await expect(card(page, 'Müşteri Yorumu')).toBeVisible()
})

test('mostly-numeric columns count toward the checks', async ({ page }) => {
  await page.goto('/')
  await upload(page, 'evidence.csv', evidenceCsv)
  await section(page, 'Bulgular').click()
  await expect(page.locator('.check-nav')).toContainText('5 bulgudan 0 tanesine baktın')
  await expect(page.locator('.check-nav .list-row', { hasText: 'Aykırı' })).toContainText('0/1')
})

test('many outlier columns stay inside the screen and switch in place', async ({ page }) => {
  // Yedinci sütun sabittir, aykırı değer adayı olan sekiz sütun kalır.
  const names = Array.from({ length: 9 }, (_, i) => `olcu${i + 1}`)
  const rows = Array.from({ length: 30 }, (_, row) =>
    names.map((_, i) => (row === 29 ? 900 + i : 10 + ((row * (i + 1)) % 7))).join(','),
  )
  await page.setViewportSize({ width: 390, height: 850 })
  await page.goto('/')
  await upload(page, 'genis.csv', [names.join(','), ...rows].join('\n'))
  await page.goto(page.url().replace('overview', 'findings/outlier'))
  await expect(page.locator('.finding-card')).toHaveCount(1)
  await page.getByRole('button', { name: /^İncelenen bulgu:/ }).click()
  await expect(page.getByRole('option')).toHaveCount(8)
  await page.getByRole('option').last().click()
  await expect(card(page, 'olcu9')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('altı kontrol aynı yapıdadır: seçici, tek kart, istenen bulgu', async ({ page }) => {
  for (const [check, count] of [
    ['inconsistent', 2],
    ['missing', 3],
    ['repeat', 1],
    ['constant', 2],
    ['outlier', 3],
    ['equal', 1],
  ] as const) {
    await page.goto('/datasets/demo/findings/' + check)
    const cards = page.locator('.finding-cards > *')
    await expect(page.locator('.finding-card')).toHaveCount(1)
    // Tek bulgu varsa seçici çıkmaz, kart her zaman ondan hemen sonradır.
    const picker = page.locator('.finding-cards > .step-select')
    await expect(picker).toHaveCount(count > 1 ? 1 : 0)
    if (count > 1) await expect(picker).toContainText(`1 / ${count}`)
    await expect(cards.nth(count > 1 ? 1 : 0)).toHaveClass(/finding-frame/)
  }
  // Genel bakışta seçilen bulgunun kartı açılır.
  await page.goto('/datasets/demo/overview')
  const attention = page.locator('.attention li').filter({ hasText: 'eksik' }).first()
  const name = await attention.locator('strong').innerText()
  await attention.getByRole('link').click()
  await expect(card(page, name)).toBeVisible()
})

test('columns with only missing markers report missing findings and keep numeric columns unlocked', async ({
  page,
}) => {
  const markerCsv = [
    'puan;not_alani;yas',
    '80;N/A;20',
    '90;-;22',
    'N/A;NULL;24',
    '70;iyi;26',
    '100;?;28',
    '80;ok;21',
    '90;ok;23',
    '70;ok;25',
    '100;ok;999',
    '85;ok;bilinmiyor',
  ].join('\n')
  const parsed = parseCsv(markerCsv, 'markers', 'markers.csv')
  expect(parsed.columns[0].kind).toBe('number')
  expect(parsed.columns[0].numeric?.mean).toBeCloseTo(85)
  expect(parsed.columns[0].numeric?.median).toBe(85)

  const missingFindings = inspectDataset(parsed, 'missing')
  expect(missingFindings.map((item) => [title(parsed, item), item.rows])).toEqual([
    ['puan', [2]],
    ['not_alani', [0, 1, 2, 4]],
  ])

  await page.goto('/')
  await upload(page, 'markers.csv', markerCsv)
  await section(page, 'Sütunlar').click()
  await button(page, 'puan Sayısal').click()
  await expect(figure(page, 'Ortalama')).toHaveText('85')

  await button(page, 'yas Metin').click()
  await choose(page, /^Sütun türü:/, 'Sayısal')
  await expect(button(page, 'yas Sayısal')).toBeVisible()
})

test('inconsistent values list the reason for each date and every spelling', async ({ page }) => {
  await page.goto('/')
  await section(page, 'Bulgular').click()
  await expect(page).toHaveURL('/datasets/demo/findings/inconsistent')
  await expect(card(page, 'Teslimat Tarihi').locator('tbody tr')).toHaveText([
    '1.40231.02.2025Şubat ayında 31 gün yok',
    '1.40312.06.2025Yazım farklı, diğerleri 2025-06-12 gibi',
  ])
  await button(page, 'Sonraki bulgu').click()
  await expect(card(page, 'Ürün Kategorisi').locator('.value-bars li')).toHaveText([
    'Oyuncak165 kayıt',
    'OYUNCAK1 kayıt · 1.401. satır',
  ])
  await expect(card(page, 'Ürün Kategorisi')).toContainText('Yalnızca büyük ve küçük harf farklı.')
  await button(page, 'Önceki bulgu').click()
  await page.setViewportSize({ width: 360, height: 780 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  // Satır numarası ve tarih telefonda ortadan bölünmez.
  const lines = await page
    .locator('.evidence-table tbody tr td:nth-child(-n+2)')
    .evaluateAll((cells) =>
      cells.map((cell) => {
        const range = document.createRange()
        // İşaretin kendi kutusu değil, yazının satırları sayılır.
        range.selectNodeContents(cell.querySelector('mark') ?? cell)
        return new Set([...range.getClientRects()].map((box) => Math.round(box.top))).size
      }),
    )
  expect(lines).toEqual([1, 1, 1, 1])
  // Nedenin sonu telefonda da okunur, üç noktayla kesilmez.
  expect(
    await page
      .locator('.evidence-table td')
      .evaluateAll((cells) => cells.filter((cell) => cell.scrollWidth > cell.clientWidth).length),
  ).toBe(0)
})

test('columns with times are dates and a few broken values do not hide the charts', async ({
  page,
}) => {
  const rows = Array.from({ length: 19 }, (_, i) => `${i},2025-01-${10 + i} 1${i % 10}:30`)
  await page.goto('/')
  await upload(page, 'saatli.csv', ['no,an', ...rows, '19,yarın'].join('\n'))
  await expect(page.getByRole('button', { name: /^Dağılım sütunu:/ })).toHaveText('an')
  await section(page, 'Sütunlar').click()
  await expect(page.locator('.column-figures dd')).toHaveText([
    '10 Oca 2025',
    '28 Oca 2025',
    '19',
    '0',
  ])
  await section(page, 'Bulgular').click()
  await expect(page.locator('.evidence-table')).toContainText('Tarih olarak okunamadı')
})

test('sütun türü değiştirilmiş dosyada işaretlemek ekranı baştan çizmez', async ({ page }) => {
  await page.goto('/datasets/demo/columns/7')
  await choose(page, /^Sütun türü:/, 'Metin')
  await section(page, 'Bulgular').click()
  await button(page, 'Eksik değerler').click()
  const shown = page.locator('.finding-card')
  await expect(shown).toBeVisible()
  const first = await shown.elementHandle()
  for (const mark of ['İncelendi', 'Sorun değil']) {
    await button(page, mark).click()
    await expect(shown.locator('.mark-badge')).toHaveText(mark)
    // Kart aynı kalır: yeniden hesaplansaydı silinip yeniden kurulurdu.
    await page.waitForTimeout(300)
    expect(await first!.evaluate((element) => element.isConnected)).toBe(true)
  }
})
