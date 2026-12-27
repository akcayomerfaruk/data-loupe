import { expect, type Page } from '@playwright/test'
import {
  deletionQuestion,
  button,
  chooseFile,
  holdAnalysis,
  noteForm,
  openMoreFigures,
  upload,
  workbook,
} from './support'

const longTexts =
  'no,yorum\n' +
  Array.from({ length: 40 }, (_, i) => `${i},${'kargo hızlı geldi '.repeat(1 + (i % 7))}${i}`).join(
    '\n',
  )

/** Bu ekran, bilerek çıkarılan bir hatayla açılır. */
export const crashView = 'Beklenmeyen hata'

/** Bütün ekranları ve pencereleri açar, her birinde denetimi çalıştırır. */
export const views: Record<string, (page: Page) => Promise<void>> = {
  'Genel bakış': async (page) => {
    await page.goto('/datasets/demo/overview')
    await expect(page.locator('.preview-frame tbody tr').first()).toBeVisible()
    // Bulgular tablodan sonra gelir.
    await expect(page.locator('.attention li').first()).toBeVisible()
  },
  'Sayısal sütun': async (page) => {
    await page.goto('/datasets/demo/columns/9')
    await openMoreFigures(page)
    await expect(page.locator('.grouped-boxes')).toBeVisible()
  },
  'Kategori sütunu, halka grafik': async (page) => {
    await page.goto('/datasets/demo/columns/3')
    await expect(page.locator('.ring')).toBeVisible()
    await expect(page.locator('.stacked')).toBeVisible()
  },
  'Tarih sütunu': async (page) => {
    await page.goto('/datasets/demo/columns/2')
    await expect(page.getByRole('heading', { name: 'Zaman içinde' })).toBeVisible()
  },
  'Metin sütunu': async (page) => {
    await page.goto('/datasets')
    await upload(page, 'yorum.csv', longTexts)
    await page.goto(page.url().replace('overview', 'columns/2'))
    await expect(page.locator('.text-examples')).toBeVisible()
  },
  'Boş sütun': async (page) => {
    await page.goto('/datasets')
    await upload(page, 'bos.csv', 'a,b\n1,\n2,')
    await page.goto(page.url().replace('overview', 'columns/2'))
    await expect(page.locator('.empty-column')).toBeVisible()
  },
  'Kimlik sütunu': async (page) => {
    await page.goto('/datasets/demo/columns/1')
    await expect(page.locator('#column-detail-title')).toBeVisible()
  },
  ...Object.fromEntries(
    ['inconsistent', 'missing', 'repeat', 'constant', 'outlier', 'equal'].map((check) => [
      'Kontrol: ' + check,
      async (page: Page) => {
        await page.goto('/datasets/demo/findings/' + check)
        await expect(page.locator('.finding-advice').first()).toBeVisible()
      },
    ]),
  ),
  'Bulgu yok': async (page) => {
    await page.goto('/datasets')
    await upload(page, 'temiz.csv')
    await page.goto(page.url().replace('overview', 'findings/repeat'))
    await expect(page.locator('.finding-empty')).toBeVisible()
  },
  Notlar: async (page) => {
    await page.goto('/datasets/demo/notes')
    await expect(page.locator('.note-card').first()).toBeVisible()
  },
  'Okunan not': async (page) => {
    await page.goto('/datasets/demo/notes/demo-note-comment')
    await expect(page.locator('.note-reader')).toBeVisible()
  },
  'Not silindi bildirimi': async (page) => {
    await page.goto('/datasets/demo/notes/demo-note-comment/edit')
    await noteForm(page).getByRole('button', { name: 'Notu sil' }).click()
    await expect(page.locator('.toast')).toBeVisible()
  },
  'Not penceresi': async (page) => {
    await page.goto('/datasets/demo/columns/9')
    await button(page, 'Not al').click()
    await expect(noteForm(page, 'Yeni not')).toBeVisible()
  },
  'Kaydedilmemiş not': async (page) => {
    await page.goto('/datasets/demo/notes/new')
    await page.getByLabel('Not', { exact: true }).fill('Deneme')
    await button(page, 'Vazgeç').click()
    await expect(page.getByRole('dialog', { name: 'Notun kaydedilmedi' })).toBeVisible()
  },
  'İşaretlenmiş bulgu': async (page) => {
    await page.goto('/datasets/demo/findings/constant')
    await button(page, 'İncelendi').first().click()
    await expect(page.locator('.mark-badge').first()).toHaveText('İncelendi')
  },
  'Not formu ve hatası': async (page) => {
    await page.goto('/datasets/demo/notes/new')
    await button(page, 'Kaydet').click()
    await expect(page.getByRole('alert')).toBeVisible()
  },
  Rapor: async (page) => {
    await page.goto('/datasets/demo/report')
    await expect(page.locator('.report-paper h5').first()).toBeVisible()
    for (const group of await page.locator('.report-group > details > summary').all())
      await group.click()
  },
  'Rapora eklenen grafikler': async (page) => {
    await page.goto('/datasets/demo/report')
    await page.locator('.report-group > details > summary', { hasText: 'Grafikler' }).click()
    await page.locator('.report-choices').getByRole('button', { name: 'Tümünü göster' }).click()
    for (const column of ['Birim Fiyat', 'Şehir', 'Sipariş No']) {
      const row = page
        .locator('.report-column')
        .filter({ has: page.getByText(column, { exact: true }) })
      await row.locator('summary').click()
      await expect(row.getByRole('checkbox').first()).toBeVisible()
      for (const box of await row.getByRole('checkbox').all()) await box.check()
    }
    await expect(page.locator('.report-figure svg')).toHaveCount(7)
  },
  Açılış: async (page) => {
    await page.goto('/welcome')
    await expect(page.locator('.welcome-card')).toBeVisible()
  },
  Yükleme: async (page) => {
    await holdAnalysis(page)
    await page.goto('/welcome')
    await chooseFile(page, 'uzun_dosya_adi_'.repeat(6) + '.csv', 'a,b\n1,2')
    await expect(page.locator('.import-steps')).toBeVisible()
  },
  'Dosya hatası': async (page) => {
    await page.goto('/welcome')
    await chooseFile(page, 'satislar.csv', 'a,b\n1,2\n1,2,3')
    await expect(page.getByRole('alert')).toBeVisible()
  },
  'Tırnak hatası': async (page) => {
    await page.goto('/welcome')
    await chooseFile(page, 'satislar.csv', 'a,b\n1,"2\n3,4')
    await expect(page.locator('.failed-line')).toBeVisible()
  },
  'Excel sayfası seçimi': async (page) => {
    await page.goto('/welcome')
    const rows = [['a'], [1]]
    await chooseFile(
      page,
      'aylar.xlsx',
      workbook({ Ocak: rows, ['Uzun sayfa adı '.repeat(6)]: rows }),
    )
    await expect(page.locator('.sheet-list')).toBeVisible()
  },
  'Dosyalar ve silme sorusu': async (page) => {
    await page.goto('/datasets')
    const name = 'uzun_dosya_adi_'.repeat(6) + '.csv'
    await upload(page, name)
    await page.goto('/datasets')
    await button(page, `${name} dosyasını sil`).click()
    await expect(deletionQuestion(page)).toBeVisible()
  },
  'Dosya ekleme penceresi': async (page) => {
    await page.goto('/datasets')
    await button(page, 'Dosya ekle').click()
    await expect(page.locator('.drop-zone')).toBeVisible()
  },
  'Filtre ve takvim': async (page) => {
    await page.goto('/datasets/demo/overview')
    await button(page, 'Filtre ekle').click()
    await page.getByRole('button', { name: /^Filtre sütunu:/ }).click()
    await page.getByRole('option', { name: /^Sipariş Tarihi/ }).click()
    await page.locator('.date-field > button').first().click()
    await expect(page.locator('.calendar-popup')).toBeVisible()
  },
  'Görünen sütunlar': async (page) => {
    await page.goto('/datasets/demo/overview')
    await page.locator('.preview-controls').getByRole('button', { name: 'Sütunlar' }).click()
    await expect(page.locator('.visible-column-list')).toBeVisible()
  },
  'Filtre hataları': async (page) => {
    await page.goto('/datasets/demo/overview')
    await button(page, 'Filtre ekle').click()
    await button(page, 'Koşul ekle').click()
    await button(page, 'Filtreyi uygula').click()
    await expect(page.getByRole('alert')).toBeVisible()
  },
  'Boş arama': async (page) => {
    await page.goto('/datasets/demo/overview')
    await page.getByRole('searchbox', { name: 'Tabloda ara' }).fill('böyle bir kayıt yok')
    await expect(page.locator('.preview-empty')).toBeVisible()
  },
  'Dosya menüsü': async (page) => {
    await page.goto('/datasets/demo/overview')
    await page.locator('.active-file').click()
    await expect(page.locator('.file-menu')).toBeVisible()
  },
  'Seçim kutusu': async (page) => {
    await page.goto('/datasets/demo/overview')
    await page.getByRole('button', { name: /^Dağılım sütunu:/ }).click()
    await expect(page.getByRole('listbox')).toBeVisible()
  },
  'Gizlilik politikası': async (page) => {
    await page.goto('/privacy')
    await expect(page.locator('.policy')).toBeVisible()
  },
  [crashView]: async (page) => {
    await page.goto('/datasets/demo/overview')
    await expect(page.locator('.preview-frame tbody tr').first()).toBeVisible()
    // Sütun listesi çizilirken hata çıkar.
    await page.evaluate(() => {
      const { map } = Array.prototype
      Array.prototype.map = function (this: unknown[], ...rest: Parameters<typeof map>) {
        const [first] = this
        if (typeof first === 'object' && first && 'inferred' in first) throw new Error('deneme')
        return map.apply(this, rest)
      } as typeof map
      document.querySelector<HTMLElement>('nav a[href$="/columns"]')?.click()
    })
    await expect(page.locator('.page-message-note')).toContainText('silinmedi')
  },
  'Sayfa bulunamadı': async (page) => {
    await page.goto('/yok')
    await expect(page.locator('.page-message')).toBeVisible()
  },
}
