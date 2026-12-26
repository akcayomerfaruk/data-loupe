import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { button, createNote, section, upload } from './support'

const paper = (page: Page) => page.getByRole('article', { name: 'Rapor önizlemesi' })
const option = (page: Page, name: string) => page.getByRole('checkbox', { name })
const headings = (page: Page) => paper(page).locator('h4')
/** Bölümlerin içindeki seçenekler kapalı gelir. */
async function openGroups(page: Page) {
  await expect(page.locator('.report-group summary').first()).toBeVisible()
  await expect(paper(page).getByRole('heading', { name: 'Önce bakılmalı' })).toBeVisible()
  for (const summary of await page.locator('.report-group summary').all()) await summary.click()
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

test('PDF önizlemedeki metni Türkçe karakterleriyle taşır, seçilmeyeni içermez', async ({
  page,
}) => {
  await page.goto('/datasets/demo/report')
  await openGroups(page)
  await option(page, 'Aykırı değer adayları').uncheck()
  const { name, pages } = await savePdf(page)
  // Üst menünün altına iner, menüyü örtmez.
  const notice = page.locator('.toast')
  await expect(notice).toContainText('Rapor indirildi')
  const menu = (await page.getByRole('navigation').boundingBox())!
  expect((await notice.boundingBox())!.y).toBeGreaterThanOrEqual(menu.y + menu.height - 16)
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
  await expect(page.locator('.report-group').nth(1)).toContainText('Çizilecek grafik yok')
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
