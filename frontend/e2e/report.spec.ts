import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { button, createNote, section, upload } from './support'

const paper = (page: Page) => page.getByRole('article', { name: 'Rapor önizlemesi' })
const option = (page: Page, name: string) => page.getByRole('checkbox', { name })
const headings = (page: Page) => paper(page).locator('h4')
/** Bölümlerin içindeki seçenekler kapalı gelir. */
async function openGroups(page: Page) {
  await expect(page.locator('.report-group > details > summary').first()).toBeVisible()
  await expect(paper(page).getByRole('heading', { name: 'Önce bakılmalı' })).toBeVisible()
  for (const summary of await page.locator('.report-group > details > summary').all())
    await summary.click()
}

/** PDF'in her sayfasındaki metin, sayfa sayfa. */
async function readPdf(data: Uint8Array) {
  const pdf = await getDocument({ data, verbosity: 0 }).promise
  const pages: string[] = []
  for (let number = 1; number <= pdf.numPages; number++) {
    const { items } = await (await pdf.getPage(number)).getTextContent()
    pages.push(items.map((item) => ('str' in item ? item.str : '')).join(' '))
  }
  return pages.map((text) => text.replace(/\s+/g, ' '))
}

async function savePdf(page: Page) {
  const downloading = page.waitForEvent('download')
  await button(page, 'Raporu indir').click()
  const download = await downloading
  return {
    name: download.suggestedFilename(),
    pages: await readPdf(new Uint8Array(await readFile(await download.path()))),
  }
}

/** Cihazın paylaşım menüsünün yerine geçer, gönderilen dosyayı saklar. */
async function fakeShare(page: Page, failure?: string) {
  await page.addInitScript((name) => {
    const target = window as unknown as { shared: { name: string; type: string; size: number }[] }
    target.shared = []
    navigator.canShare = () => true
    navigator.share = async ({ files = [] }: ShareData) => {
      if (name) throw new DOMException('', name)
      target.shared.push(...files.map(({ name, type, size }) => ({ name, type, size })))
    }
  }, failure)
}

test('rapor Genel bakış’tan açılır, menüde sekme değildir ve geri dönülür', async ({ page }) => {
  await page.goto('/datasets/demo/overview')
  await page.getByRole('link', { name: 'Rapor oluştur' }).click()
  await expect(page).toHaveURL('/datasets/demo/report')
  await expect(page).toHaveTitle('Rapor · Data Loupe')
  await expect(page.getByRole('heading', { level: 1, name: 'Rapor' })).toBeFocused()
  await expect(section(page, 'Genel bakış')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('navigation').locator('a')).toHaveCount(4)
  await page.reload()
  await expect(paper(page)).toContainText('e_ticaret_2025.csv')
  await page.getByRole('link', { name: 'Genel bakış’a dön' }).click()
  await expect(page).toHaveURL('/datasets/demo/overview')
  await page.goBack()
  await section(page, 'Genel bakış').click()
  await expect(page).toHaveURL('/datasets/demo/overview')
})

test('seçim önizlemeyi anında değiştirir, boş rapor kaydedilmez', async ({ page }) => {
  await page.goto('/datasets/demo/report')
  const titles = ['Veri özeti', 'Önce bakılmalı', 'Diğer bulgular', 'Grafikler', 'Notlar']
  await expect(headings(page)).toHaveText(titles)
  await expect(paper(page).getByRole('img')).toHaveCount(2)
  await openGroups(page)
  await openColumn(page, 'Sipariş Tarihi')
  await option(page, 'Haftanın günleri').check()
  await expect(paper(page).getByRole('img')).toHaveCount(3)
  await option(page, 'Eksik değerler').uncheck()
  await expect(page.locator('.report-group').first()).toContainText('5/6')
  await expect(paper(page).getByRole('heading', { name: 'Eksik değerler' })).toHaveCount(0)
  await option(page, 'Veri özeti').uncheck()
  await expect(headings(page)).toHaveText(titles.slice(1))

  // Bölümün anahtarı yarım seçimi önce tamamlar, sonra hepsini kaldırır.
  const all = option(page, 'Bulgular: hepsi')
  await expect(all).toHaveJSProperty('indeterminate', true)
  await all.click()
  await expect(page.locator('.report-group').first()).toContainText('6/6')
  await expect(all).toBeChecked()
  for (const name of ['Bulgular', 'Grafikler', 'Notlar'])
    await option(page, `${name}: hepsi`).uncheck()
  await expect(paper(page)).toContainText('Rapora girecek bir şey seçmedin.')
  let downloads = 0
  page.on('download', () => downloads++)
  await button(page, 'Raporu indir').click({ force: true })
  await expect(page.locator('.report-status')).toHaveText('Önce rapora girecek bir şey seç.')
  expect(downloads).toBe(0)
})

test('“Sorun değil” denen bulgu seçili gelmez, istenirse eklenir', async ({ page }) => {
  await page.goto('/datasets/demo/findings/equal')
  await button(page, 'Sorun değil').click()
  await expect(page.locator('.mark-badge')).toHaveText('Sorun değil')
  await page.goto('/datasets/demo/findings/repeat')
  await button(page, 'İncelendi').click()
  await expect(page.locator('.mark-badge')).toHaveText('İncelendi')
  await page.goto('/datasets/demo/report')
  await openGroups(page)
  await expect(option(page, 'Aynı içerikli sütunlar Sorun değil')).not.toBeChecked()
  await expect(option(page, 'Tekrarlanan satırlar İncelendi')).toBeChecked()
  await expect(paper(page)).not.toContainText('Aynı içerikli sütunlar')
  await option(page, 'Aynı içerikli sütunlar').check()
  await expect(paper(page)).toContainText('Şehir ve Fatura Şehri 1.500 satırın hepsinde aynı.')
})

/** Örnek verinin kaydındaki değiştirilmiş grafik kutuları. */
const savedChoices = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('veri-atlasi', 1)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const saved = await new Promise<{ report?: { choices: Record<string, boolean> } }[]>(
      (resolve, reject) => {
        const request = db.transaction('workspaces').objectStore('workspaces').getAll()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      },
    )
    db.close()
    return saved.flatMap(({ report }) => Object.values(report?.choices ?? {}))
  })

/** Grafikler bölümünde sütunun satırı ve içindeki grafikler. */
const columnRow = (page: Page, column: string) =>
  page.locator('.report-column').filter({ has: page.getByText(column, { exact: true }) })
const chart = (page: Page, column: string, name: string) =>
  columnRow(page, column).getByRole('checkbox', { name })
async function openColumn(page: Page, column: string) {
  await columnRow(page, column).locator('summary').click()
  await expect(columnRow(page, column).getByRole('checkbox').first()).toBeVisible()
}

test('istenen sütunun istenen grafiği eklenir, hatırlanır, PDF’e girer ve çıkarılır', async ({
  page,
}) => {
  await page.goto('/datasets/demo/report')
  await openGroups(page)
  await page.locator('.report-choices').getByRole('button', { name: 'Tümünü göster' }).click()
  const chosen: [string, string[]][] = [
    ['Şehir', ['Halka grafik']],
    ['Birim Fiyat', ['Kutu grafiği', 'Gruplara göre kutular']],
    ['Sipariş No', ['Tekrarlanan kimlikler']],
  ]
  for (const [column, names] of chosen) {
    await openColumn(page, column)
    for (const name of names) await chart(page, column, name).check()
  }
  await expect(columnRow(page, 'Birim Fiyat').locator('summary')).toContainText('3')
  await openColumn(page, 'Sipariş Tarihi')
  await chart(page, 'Sipariş Tarihi', 'Aylık kayıtlar').uncheck()
  // Kâğıttaki sıra, soldaki sütunların sırasıdır.
  const titles = [
    'Sipariş No: Tekrarlanan kimlikler',
    'Şehir: Halka grafik',
    'Birim Fiyat: Kutu grafiği',
    'Birim Fiyat: Ürün Kategorisi gruplarına göre kutular',
  ]
  const figures = paper(page).locator('.report-item:has(.report-figure) h5')
  await expect(figures).toHaveText(titles)

  // Kayıt bitmeden yenilenirse son seçim kaybolur, bu yüzden yazılması beklenir.
  await expect.poll(() => savedChoices(page)).toEqual([false])
  await page.reload()
  await openGroups(page)
  await expect(figures).toHaveText(titles)
  // Seçimi olan sütun, liste kısayken de görünür.
  await openColumn(page, 'Birim Fiyat')
  await expect(chart(page, 'Birim Fiyat', 'Kutu grafiği')).toBeChecked()
  await openColumn(page, 'Şehir')

  const text = (await savePdf(page)).pages.join(' ')
  for (const title of titles) expect(text).toContain(title)
  const labels = await paper(page).locator('.report-figure text').allTextContents()
  expect(labels.length).toBeGreaterThan(60)
  for (const label of labels) expect(text).toContain(label)
  expect(text).not.toContain('Aylık kayıtlar')

  await chart(page, 'Şehir', 'Halka grafik').uncheck()
  await expect(figures).toHaveText(titles.filter((title) => !title.startsWith('Şehir')))
})

test('gruplu kutuların grup sütunu değiştirilebilir', async ({ page }) => {
  await page.goto('/datasets/demo/report')
  await openGroups(page)
  await openColumn(page, 'Birim Fiyat')
  const row = columnRow(page, 'Birim Fiyat')
  await expect(row.getByRole('button', { name: /^Grup sütunu:/ })).toHaveCount(0)
  await chart(page, 'Birim Fiyat', 'Gruplara göre kutular').check()
  await row.getByRole('button', { name: /^Grup sütunu:/ }).click()
  await page.getByRole('option', { name: 'Şehir', exact: true }).click()
  await expect(paper(page).locator('.report-item:has(.report-figure) h5')).toHaveText([
    'Birim Fiyat: Şehir gruplarına göre kutular',
  ])
  await expect(chart(page, 'Birim Fiyat', 'Gruplara göre kutular')).toBeChecked()
})

test('Grafikler bölümü kapatılıp açılınca seçimler geri gelir', async ({ page }) => {
  await page.goto('/datasets/demo/report')
  await openGroups(page)
  await openColumn(page, 'Birim Fiyat')
  await chart(page, 'Birim Fiyat', 'Kutu grafiği').check()
  await expect(paper(page).getByRole('img')).toHaveCount(3)
  await option(page, 'Grafikler: hepsi').uncheck()
  await expect(paper(page).getByRole('img')).toHaveCount(0)
  await option(page, 'Grafikler: hepsi').check()
  await expect(paper(page).getByRole('img')).toHaveCount(3)
  await expect(chart(page, 'Birim Fiyat', 'Kutu grafiği')).toBeChecked()
})

test('PDF önizlemedeki metni Türkçe karakterleriyle taşır, seçilmeyeni içermez', async ({
  page,
}) => {
  await page.goto('/datasets/demo/report')
  await openGroups(page)
  await option(page, 'Aykırı değer adayları').uncheck()
  // Bildirim kısa sürede kapanır, bu yüzden PDF okunurken aynı anda bakılır.
  const [{ name, pages }] = await Promise.all([
    savePdf(page),
    (async () => {
      await expect(page.locator('.toast')).toContainText('Rapor indirildi', { timeout: 20_000 })
      // Üst menünün altına iner, menüyü örtmez.
      await expect
        .poll(() =>
          page.evaluate(() => {
            const edge = (selector: string) =>
              document.querySelector(selector)?.getBoundingClientRect()
            return (edge('.toast')?.top ?? 0) - (edge('.navigation')?.bottom ?? Infinity)
          }),
        )
        .toBeGreaterThanOrEqual(-16)
    })(),
  ])
  expect(name).toBe('e_ticaret_2025_rapor.pdf')
  const text = pages.join(' ')
  const lines = await paper(page).locator('h3, h4, h5, p, dt, dd').allTextContents()
  expect(lines.length).toBeGreaterThan(30)
  for (const line of lines) expect(text).toContain(line.replace(/\s+/g, ' ').trim())
  expect(text).not.toContain('Aykırı değer adayları')
  // Kapaktaki uygulama adı ve dosya adı her sayfanın altında da yazar.
  for (const page of pages) expect(page).toContain('Data Loupe · e_ticaret_2025.csv')
  for (const label of ['Ağu', 'Şub', '152', '245', '11.015,58']) expect(text).toContain(label)
})

test('rapordaki özet, Genel bakış’taki sayıların aynısıdır', async ({ page }) => {
  await page.goto('/datasets/demo/overview')
  await expect(page.locator('.metric-caption')).toHaveCount(4)
  const captions = await page.locator('.metric-caption').allInnerTexts()
  const last = captions.map((text) => text.split('\n').at(-1)!.replace(/^.*, /, '').trim())
  await page.goto('/datasets/demo/report')
  await expect(paper(page).locator('.report-metrics dd:last-child')).toHaveText(last)
  await expect(paper(page).locator('.report-metrics .attention-dot')).toHaveCount(2)
  await expect(paper(page).locator('.report-number')).toHaveText(['1', '2', '3', '4', '5', '6'])
})

test('notlar ve grafikler sayfa ortasından bölünmez, bir sayfadan uzun not kaybolmaz', async ({
  page,
}) => {
  await page.goto('/')
  const rows = Array.from(
    { length: 90 },
    (_, i) => `2025-${String((i % 9) + 1).padStart(2, '0')}-10,${(i * i) % 97}`,
  )
  await upload(page, 'bolunme.csv', ['gün,tutar', ...rows].join('\n'))
  const lines = (name: string, count: number) =>
    Array.from({ length: count }, (_, i) => `${name}${i + 1}ş.`)
  // Her not sayfanın üçte birinden uzundur, bu yüzden en az biri sayfa sonuna denk gelir.
  const names = ['Kısa', 'Orta', 'Ağır', 'Işık']
  for (const name of names) await createNote(page, `${name} not`, lines(name, 18).join('\n'))
  await createNote(page, 'Uzun not', lines('Uzun', 130).join('\n'))
  await page.getByRole('link', { name: 'Rapor oluştur' }).click()
  await expect(paper(page).locator('.report-scope')).toHaveCount(5)
  const { pages } = await savePdf(page)
  expect(pages.length).toBeGreaterThan(3)
  const pageOf = (text: string) => pages.findIndex((content) => content.includes(text))
  for (const name of names) {
    expect(pageOf(`${name} not`)).toBeGreaterThanOrEqual(0)
    expect(pageOf(`${name}18ş.`), name).toBe(pageOf(`${name} not`))
  }
  expect(pageOf('tutar dağılımı')).toBe(pageOf('Medyan'))
  for (const line of lines('Uzun', 130)) expect(pageOf(line), line).toBeGreaterThanOrEqual(0)
  pages.forEach((content, index) => expect(content).toContain(`${index + 1} / ${pages.length}`))
})

test('Paylaş PDF dosyasını paylaşım menüsüne verir, vazgeçmek hata sayılmaz', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await fakeShare(page)
  await page.goto('/datasets/demo/report')
  await expect(paper(page).locator('h5').first()).toBeVisible()
  await button(page, 'Paylaş').click()
  const shared = () =>
    page.evaluate(() => (window as unknown as { shared: { size: number }[] }).shared)
  await expect.poll(async () => (await shared()).length).toBe(1)
  expect((await shared())[0]).toMatchObject({
    name: 'e_ticaret_2025_rapor.pdf',
    type: 'application/pdf',
  })
  expect((await shared())[0].size).toBeGreaterThan(5000)
  await expect(page.locator('.report-status')).toBeEmpty()

  for (const [failure, message] of [
    ['AbortError', ''],
    ['NotAllowedError', 'Paylaşım açılamadı. Raporu indirebilirsin.'],
  ]) {
    await fakeShare(page, failure)
    await page.reload()
    await button(page, 'Paylaş').click()
    await expect(page.locator('.report-buttons')).toHaveAttribute('data-disabled', 'false')
    await expect(page.locator('.report-status')).toHaveText(message)
  }
})

test('paylaşım menüsü yoksa yalnızca indirme vardır', async ({ page }) => {
  await page.addInitScript(() => Object.assign(navigator, { canShare: () => false }))
  await page.goto('/datasets/demo/report')
  await expect(button(page, 'Raporu indir')).toBeVisible()
  await expect(button(page, 'Paylaş')).toHaveCount(0)
})

test('yazı tipi inmezse hata yazılır ve yeniden denenebilir', async ({ page }) => {
  await page.route('**/*.ttf', (route) => route.abort())
  await page.goto('/datasets/demo/report')
  await button(page, 'Raporu indir').click()
  await expect(page.locator('.report-status')).toHaveText('Rapor hazırlanamadı. Yeniden dene.')
  await page.unroute('**/*.ttf')
  expect((await savePdf(page)).pages.length).toBe(3)
})

test('bulgular hesaplanamazsa rapor bunu söyler ve yeniden dener', async ({ page }) => {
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
  await page.goto('/datasets/demo/report')
  await expect(page.getByRole('alert')).toContainText('Bulgular hesaplanamadı')
  await expect(headings(page)).toHaveText(['Veri özeti', 'Grafikler', 'Notlar'])
  await button(page, 'Yeniden dene').click()
  await openGroups(page)
  await expect(option(page, 'Eksik değerler')).toBeChecked()
})

test('bulgusu, grafiği ve notu olmayan dosyada rapor yine açılır', async ({ page }) => {
  await page.goto('/')
  await upload(page, 'tek.csv', 'ad\nx')
  await page.getByRole('link', { name: 'Rapor oluştur' }).click()
  await expect(page.locator('.report-group').nth(1)).toContainText('ad')
  await expect(page.locator('.report-group').nth(2)).toContainText('Not yok')
  await expect(paper(page)).toContainText('tek.csv')
})

test('telefonda bölümler açılıp kapanır, düğmeler en üsttedir ve menü yoktur', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/datasets/demo/report')
  await expect(page.getByRole('navigation')).toBeHidden()
  await expect(option(page, 'Eksik değerler')).toBeHidden()
  await page.locator('summary', { hasText: 'Bulgular' }).click()
  await option(page, 'Eksik değerler').uncheck()
  await expect(page.locator('summary').first()).toContainText('5/6')
  const save = (await button(page, 'Raporu indir').boundingBox())!
  const choices = (await page.locator('.report-choices').boundingBox())!
  expect(save.y + save.height).toBeLessThanOrEqual(choices.y)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
})

test('uzun seçim listesi sayfayı kaydırmadan kendi içinde kayar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 690 })
  await page.goto('/datasets/demo/report')
  const card = page.locator('.report-choices')
  const width = () => card.locator('.report-summary').evaluate((node) => node.clientWidth)
  const before = await width()
  await openGroups(page)
  await card.getByRole('button', { name: 'Tümünü göster' }).click()
  // Çubuğun yeri baştan ayrılır, liste uzayınca satırlar kaymaz.
  expect(await width()).toBe(before)
  // Playwright basacağı yere kendisi de kaydırır, ölçüm en üstten başlar.
  await card.evaluate((node) => {
    node.scrollTop = 0
    window.scrollTo(0, 0)
  })
  const box = (await card.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(690)
  await card.hover()
  await page.mouse.wheel(0, 400)
  await expect.poll(() => card.evaluate((node) => node.scrollTop)).toBeGreaterThan(200)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  // Kartın içinde ikinci bir kayan liste yoktur. Liste açılırken kısa süre kırpılır, bitmesi beklenir.
  await expect
    .poll(() =>
      card.locator('.short-list').evaluate((node) => node.scrollHeight - node.clientHeight),
    )
    .toBeLessThanOrEqual(1)
})
