import { expect, test } from '@playwright/test'
import {
  button,
  choose,
  createNote,
  noteForm,
  noteReader,
  openMoreFigures,
  section,
  toast,
  upload,
} from './support'

test('note search and type filter combine without mutating saved notes', async ({ page }) => {
  await page.goto('/')
  await createNote(page, 'Bölge', 'İade sonuçları')
  await section(page, 'Sütunlar').click()
  await button(page, 'Şehir Kategorik').click()
  await createNote(page, 'Ankara', 'Kayıtlar')
  await section(page, 'Notlar').click()
  const titles = page.locator('.note-card strong')
  await expect(titles).toHaveText([
    'Ankara',
    'Bölge',
    'Şehir sütunuyla bire bir aynı',
    'Eksik yorumlar ve N/A işareti',
    'Yüksek tutarlı sipariş adayları',
    '2025 e-ticaret veri seti ön inceleme',
  ])
  const count = page.locator('.notes-side .count-badge')
  await expect(count).toHaveText('6')
  const search = page.getByLabel('Notlarda ara')
  await search.fill('sehir')
  await expect(titles).toHaveText(['Ankara', 'Şehir sütunuyla bire bir aynı'])
  await expect(count).toHaveText('2 / 6')
  await search.fill('sonuclari')
  await expect(titles).toHaveText(['Bölge'])
  await choose(page, /^Not türü:/, 'Sütun')
  await expect(page.getByText('Aramana uyan not yok.')).toBeVisible()
  await button(page, 'Filtreleri temizle').click()
  await expect(titles).toHaveCount(6)
  await choose(page, /^Not türü:/, 'Genel')
  await expect(titles).toHaveText(['Bölge', '2025 e-ticaret veri seti ön inceleme'])
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(page.locator('.note-card time').first()).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('blank note warning clears on input and unchanged notes cannot be saved', async ({ page }) => {
  await page.goto('/')
  await section(page, 'Notlar').click()
  await button(page, 'Yeni not').click()
  await button(page, 'Kaydet').click()
  await expect(page.getByRole('alert')).toHaveText('Bu alanı doldur.')
  await page.getByLabel('Not', { exact: true }).fill('Kontrol')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await button(page, 'Kaydet').click()
  await page.getByRole('button', { name: /^Kontrol/ }).click()
  await expect(noteReader(page)).toContainText('Kontrol')
  await button(page, 'Düzenle').click()
  await expect(button(page, 'Kaydet')).toBeDisabled()
})

test('a stale tab must review newer changes before replacing or deleting a note', async ({
  page,
  context,
}) => {
  await page.goto('/')
  await createNote(page, 'Analiz', 'İlk')
  const other = await context.newPage()
  await other.goto('/')
  for (const tab of [page, other]) {
    await section(tab, 'Notlar').click()
    await tab.getByRole('button', { name: /^Analiz/ }).click()
    await button(tab, 'Düzenle').click()
  }
  const text = page.getByLabel('Not', { exact: true })
  await text.fill('Taslak')
  await other.getByLabel('Not', { exact: true }).fill('Güncel içerik')
  await button(other, 'Kaydet').click()
  await expect(other.locator('.note-card', { hasText: 'Analiz' })).toContainText('Güncel içerik')
  await button(page, 'Kaydet').click()
  // İki metin yan yana görünür, hangisinin kalacağını kullanıcı seçer.
  const conflict = page.getByRole('dialog', { name: 'Bu not başka bir sekmede değiştirildi' })
  await expect(conflict.getByRole('region', { name: 'Kayıtlı olan' })).toContainText(
    'Güncel içerik',
  )
  await expect(conflict.getByRole('region', { name: 'Senin yazdığın' })).toContainText('Taslak')
  await button(page, 'Düzenlemeye dön').click()
  await expect(text).toHaveValue('Taslak')
  await noteForm(page).getByRole('button', { name: 'Notu sil' }).click()
  await expect(button(page, 'Güncel notu sil')).toBeVisible()
  await button(page, 'Düzenlemeye dön').click()
  await button(page, 'Kaydet').click()
  await button(page, 'Benimkini kaydet').click()
  await expect(page.locator('.note-card', { hasText: 'Analiz' })).toContainText('Taslak')
  await other.reload()
  await section(other, 'Notlar').click()
  await expect(other.locator('.note-card', { hasText: 'Analiz' })).toContainText('Taslak')
})

test('column notes round trip preserves scope, draft text and optional title', async ({ page }) => {
  await page.goto('/')
  await createNote(page, 'Genel', 'Tüm veri seti')
  await section(page, 'Sütunlar').click()
  await button(page, 'Şehir Kategorik').click()
  await openMoreFigures(page)
  // Not yokken Notlar'a gitmeden, sütun seçili olarak yazılır.
  await button(page, 'Not ekle: Şehir').click()
  const body = page.getByLabel('Not', { exact: true })
  await expect(body).toBeFocused()
  await expect(button(page, 'Neyle ilgili?: Şehir')).toBeVisible()
  await body.fill('Dağılım\nİlk iki şehri incele.')
  await body.press('Control+Enter')
  await expect(page.locator('#column-detail-title')).toHaveText('Şehir')
  await button(page, 'Notlar (1): Şehir').click()
  // Sütunun adı aranır: kendi notu önde, adı geçen öbür not arkasında.
  const search = page.getByLabel('Notlarda ara')
  await expect(search).toHaveValue('Şehir')
  expect(page.url()).not.toContain('ehir')
  await expect(page.locator('.note-card strong')).toHaveText([
    'Dağılım',
    'Şehir sütunuyla bire bir aynı',
  ])
  await expect(page.locator('.note-excerpt').first()).toHaveText('İlk iki şehri incele.')
  await expect(page.locator('.note-card .note-tag').first()).toHaveText('Şehir')
  await page.getByRole('button', { name: /^Not türü:/ }).click()
  await expect(page.getByRole('option')).toHaveCount(4)
  await page.keyboard.press('Escape')
  // Başlıksız not büyük başlıkla değil, düz metin olarak okunur.
  await expect(noteReader(page).locator('.note-body')).toHaveText('Dağılım\nİlk iki şehri incele.')
  await search.fill('')
  await expect(page.locator('.note-card')).toHaveCount(6)
  await page.getByRole('button', { name: /^Dağılım/ }).click()
  await button(page, 'Düzenle').click()
  await expect(page.getByLabel('Başlık', { exact: true })).toHaveValue('')
  await expect(body).toHaveValue('Dağılım\nİlk iki şehri incele.')
  await button(page, 'Vazgeç').click()
  await section(page, 'Genel bakış').click()
  await section(page, 'Notlar').click()
  await expect(page.locator('.note-card')).toHaveCount(6)
})

test('suggested column and long notes work on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/')
  await section(page, 'Sütunlar').click()
  await openMoreFigures(page)
  await button(page, 'Not ekle: Sipariş Tarihi').click()
  await expect(button(page, 'Neyle ilgili?: Sipariş Tarihi')).toBeVisible()
  const body = page.getByLabel('Not', { exact: true })
  await body.fill('Uzun açıklama. '.repeat(250))
  expect(await body.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  await button(page, 'Kaydet').click()
  await expect(button(page, 'Notlar (1): Sipariş Tarihi')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('a deleted note can be brought back, also with its link to a check', async ({ page }) => {
  await page.goto('/datasets/demo/findings/repeat')
  await createNote(page, 'Tekrarlar', 'Kaynakta düzeltildi')
  await section(page, 'Notlar').click()
  const note = page.getByRole('button', { name: /^Tekrarlar/ })
  await note.click()
  await button(page, 'Düzenle').click()
  await noteForm(page).getByRole('button', { name: 'Notu sil' }).click()
  await expect(toast(page)).toContainText('“Tekrarlar” silindi')
  await expect(note).toHaveCount(0)
  await button(page, 'Geri al').click()
  await expect(note).toBeVisible()
  await expect(toast(page)).toHaveCount(0)
  await page.reload()
  await expect(
    page.locator('.note-card', { hasText: 'Tekrarlar' }).locator('.note-tag'),
  ).toHaveText('Tekrarlanan satırlar')

  // Geri alınmazsa silinmiş kalır, bildirim başka ekrana geçince kapanır.
  await note.click()
  await button(page, 'Düzenle').click()
  await noteForm(page).getByRole('button', { name: 'Notu sil' }).click()
  await expect(button(page, 'Geri al')).toBeVisible()
  await section(page, 'Sütunlar').click()
  await section(page, 'Notlar').click()
  await expect(button(page, 'Geri al')).toHaveCount(0)
  await page.reload()
  await expect(page.locator('.note-card')).toHaveCount(4)
  await expect(note).toHaveCount(0)
})

test('geniş ekranda ilk not okunur, telefonda liste ile not sırayla görünür', async ({ page }) => {
  await page.goto('/datasets/demo/notes')
  await expect(noteReader(page).getByRole('heading')).toHaveText('Şehir sütunuyla bire bir aynı')
  await page.getByRole('button', { name: /^Eksik yorumlar/ }).click()
  await expect(page).toHaveURL('/datasets/demo/notes/demo-note-comment')
  await expect(noteReader(page).getByRole('heading')).toBeFocused()
  await expect(page.locator('.note-list')).toBeVisible()
  await button(page, 'Düzenle').click()
  await expect(page).toHaveURL('/datasets/demo/notes/demo-note-comment/edit')
  await expect(noteForm(page).getByLabel('Başlık', { exact: true })).toHaveValue(
    'Eksik yorumlar ve N/A işareti',
  )
  // Okunan not pencerenin arkasında durur, pencere kapanınca ona dönülür.
  await expect(noteReader(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page).toHaveURL('/datasets/demo/notes/demo-note-comment')
  await page.getByRole('button', { name: /^Yüksek tutarlı/ }).click()
  await expect(noteForm(page)).toHaveCount(0)
  await expect(noteReader(page).getByRole('heading')).toHaveText('Yüksek tutarlı sipariş adayları')
  await noteReader(page).getByRole('link', { name: 'Sütunu aç' }).click()
  await expect(page.locator('#column-detail-title')).toHaveText('Toplam Tutar')
  await page.goBack()

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.note-list')).toBeHidden()
  await noteReader(page).getByRole('link', { name: 'Not listesi' }).click()
  await expect(page).toHaveURL('/datasets/demo/notes')
  await expect(page.locator('.note-list')).toBeVisible()
  await expect(noteReader(page)).toHaveCount(0)
})

test('not, sol altta önde açılan panelde yazılır, arkadaki ekran olduğu gibi kalır', async ({
  page,
}) => {
  // Ekranın açılış hareketi ölçülen yeri değiştirmesin.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/datasets/demo/columns/9')
    const chart = page.getByRole('figure', { name: 'Dağılım', exact: true })
    await chart.getByRole('slider').press('End')
    const reading = (await chart.locator('.chart-summary').textContent())!
    const before = (await chart.boundingBox())!
    await button(page, 'Not al').click()
    const form = noteForm(page, 'Yeni not')
    await expect(form).toContainText('e_ticaret_2025.csv')
    await expect(form.getByLabel('Not', { exact: true })).toBeFocused()
    await expect(button(page, 'Neyle ilgili?: Birim Fiyat')).toBeVisible()
    // Panel öndedir ve "Not al" düğmesinin köşesinde durur, arkadaki ekranın yeri değişmez.
    expect(await form.evaluate((element) => element.matches(':modal'))).toBe(true)
    const box = (await form.boundingBox())!
    expect(box.x).toBeLessThanOrEqual(20)
    expect(height - box.y - box.height).toBeLessThanOrEqual(20)
    expect(box.x + box.width).toBeLessThanOrEqual(width - 12)
    expect(await chart.boundingBox()).toEqual(before)

    // Boş pencere sormadan kapanır, odak açan düğmeye döner.
    await button(page, 'Paneli kapat').click()
    await expect(form).toHaveCount(0)
    await expect(button(page, 'Not al')).toBeFocused()

    await button(page, 'Not al').click()
    await form.getByLabel('Not', { exact: true }).fill('Uçlara bak')
    await button(page, 'Kaydet').click()
    await expect(form).toHaveCount(0)
    await expect(page).toHaveURL('/datasets/demo/columns/9')
    await expect(chart.locator('.chart-summary')).toHaveText(reading)
  }
})

test('not paneli sol alttan büyüyerek açılır, azaltılmış harekette animasyonsuzdur', async ({
  page,
}) => {
  for (const [motion, name] of [
    ['no-preference', 'note-dialog-enter'],
    ['reduce', 'none'],
  ] as const) {
    await page.emulateMedia({ reducedMotion: motion })
    await page.goto('/datasets/demo/overview')
    await button(page, 'Not al').click()
    const form = noteForm(page, 'Yeni not')
    await expect(form).toHaveCSS('animation-name', name)
    // Büyümenin başladığı nokta panelin sol alt köşesidir.
    const [left, top, height] = await form.evaluate((element) => {
      const [x, y] = getComputedStyle(element).transformOrigin.split(' ').map(parseFloat)
      return [x, y, (element as HTMLElement).offsetHeight]
    })
    expect(left).toBe(0)
    expect(Math.abs(top! - height!)).toBeLessThan(2)
  }
})

test('not paneli nasıl kapanırsa kapansın köşeye doğru animasyonla kaybolur', async ({ page }) => {
  // Kapanış çok kısadır, yavaş makinede tek kareye sığabilir. Bu yüzden olay beklenmez,
  // kapanan pencere sayfaya konduğu anda animasyonuna bakılır.
  await page.addInitScript(() => {
    let exits = 0
    new MutationObserver((changes) => {
      for (const node of changes.flatMap((change) => [...change.addedNodes])) {
        if (!(node instanceof Element) || !node.matches('.dialog-exit')) continue
        const names = node
          .getAnimations({ subtree: true })
          .map((animation) => (animation as CSSAnimation).animationName)
        if (!names.includes('note-dialog-enter')) continue
        exits += 1
        document.documentElement.dataset.exits = String(exits)
      }
    }).observe(document, { childList: true, subtree: true })
  })
  const root = page.locator('html')
  const form = noteForm(page, 'Yeni not')
  const closings = [
    () => button(page, 'Vazgeç').click(),
    () => button(page, 'Paneli kapat').click(),
    () => page.keyboard.press('Escape'),
    () => page.goBack(),
    async () => {
      await form.getByLabel('Not', { exact: true }).fill('Kontrol et')
      await button(page, 'Kaydet').click()
    },
  ]
  await page.goto('/datasets/demo/overview')
  for (const [index, close] of closings.entries()) {
    await button(page, 'Not al').click()
    await expect(form).toBeVisible()
    await close()
    await expect(root).toHaveAttribute('data-exits', String(index + 1))
    await expect(form).toHaveCount(0)
    await expect(page.locator('.dialog-exit')).toHaveCount(0)
    await expect(button(page, 'Not al')).toBeFocused()
  }

  await page.emulateMedia({ reducedMotion: 'reduce' })
  await button(page, 'Not al').click()
  await button(page, 'Vazgeç').click()
  await expect(form).toHaveCount(0)
  await expect(root).toHaveAttribute('data-exits', String(closings.length))
})

test('kaydedilmemiş not, pencere kapatılırken korunur', async ({ page }) => {
  await page.goto('/datasets/demo/notes/demo-note-comment')
  await button(page, 'Düzenle').click()
  const text = noteForm(page).getByLabel('Not', { exact: true })
  const question = page.getByRole('dialog', { name: 'Notun kaydedilmedi' })
  await text.fill('Taslak')
  await page.keyboard.press('Escape')
  await expect(question).toBeVisible()
  await expect(question.getByRole('button', { name: 'Kaydet', exact: true })).toBeFocused()
  await question.getByRole('button', { name: 'Geri dön' }).click()
  await expect(question).toHaveCount(0)
  await expect(text).toHaveValue('Taslak')
  await expect(page).toHaveURL('/datasets/demo/notes/demo-note-comment/edit')

  // Kaydet, yazılanı saklar ve pencereyi kapatır.
  await button(page, 'Paneli kapat').click()
  await question.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await expect(noteForm(page)).toHaveCount(0)
  await expect(noteReader(page)).toContainText('Taslak')
  await expect(toast(page)).toHaveText('Not kaydedildi')
})

test('without any note the screen explains how to write the first one', async ({ page }) => {
  await page.goto('/')
  await upload(page, 'notsuz.csv')
  await section(page, 'Notlar').click()
  await expect(page.getByText(/^Henüz not yok\./)).toBeVisible()
  await expect(page.getByLabel('Notlarda ara')).toHaveCount(0)
  await button(page, 'Yeni not').click()
  await expect(page.getByLabel('Not', { exact: true })).toBeFocused()
  await page.getByLabel('Not', { exact: true }).fill('İlk not')
  await button(page, 'Kaydet').click()
  await expect(toast(page)).toHaveText('Not kaydedildi')
  await expect(noteReader(page)).toContainText('İlk not')
})

test('"Not al" her ekranda sol altta durur ve içeriği örtmez', async ({ page }) => {
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    for (const path of ['overview', 'columns/9', 'findings/missing', 'report']) {
      await page.goto('/datasets/demo/' + path)
      const take = button(page, 'Not al')
      await expect(take).toBeVisible()
      await expect(page.locator('.screen .panel:visible').first()).toBeVisible()
      const before = (await take.boundingBox())!
      expect(before.x, path).toBeLessThan(30)
      expect(before.y + before.height, path).toBeGreaterThan(height - 120)
      // Soldaki liste düğmenin üstünde biter.
      const list = page.locator('.column-browser, .check-nav')
      if (await list.isVisible()) {
        const box = (await list.boundingBox())!
        expect(box.y + box.height, path).toBeLessThanOrEqual(before.y)
      }
      // Sayfanın sonunda da aynı yerdedir, son kart onun üstünde kalır.
      // Yüklenen içerik sayfayı uzatabilir, bu yüzden sona inilip yeniden ölçülür.
      await expect
        .poll(
          () =>
            page.evaluate(() => {
              window.scrollTo(0, document.documentElement.scrollHeight)
              return document.querySelector('.screen')!.getBoundingClientRect().bottom
            }),
          path,
        )
        .toBeLessThanOrEqual(before.y)
      expect(await take.boundingBox()).toEqual(before)
    }
  }
})

test('geniş ekranda içerik genişler, "Not al" tek satır kalır', async ({ page }) => {
  await page.setViewportSize({ width: 1521, height: 730 })
  for (const path of ['overview', 'columns/9', 'findings/missing', 'report']) {
    await page.goto('/datasets/demo/' + path)
    const screen = page.locator('.screen')
    await expect(screen.locator('.panel:visible').first()).toBeVisible()
    const content = (await screen.boundingBox())!
    expect(content.width, path).toBeGreaterThan(1430)
    const take = (await button(page, 'Not al').boundingBox())!
    expect(take.width, path).toBeGreaterThan(take.height * 2)
  }

  // İki grafik satırı doldurur, yanlarında üçüncüye yer ayrılmaz.
  await page.goto('/datasets/demo/columns/9')
  const chart = (await page
    .getByRole('figure', { name: 'Kutu grafiği', exact: true })
    .boundingBox())!
  const wide = (await page
    .getByRole('figure', { name: 'Kümülatif dağılım', exact: true })
    .boundingBox())!
  expect(Math.abs(chart.x + chart.width - wide.x - wide.width)).toBeLessThan(2)

  // Okunan not da kartın sonuna kadar uzanır, yarıda alta geçmez.
  await page.goto('/datasets/demo/notes')
  const body = (await page.locator('.note-body').boundingBox())!
  const line = (await page.locator('.note-reader .note-actions').boundingBox())!
  expect(Math.abs(body.width - line.width)).toBeLessThan(2)
})

test('raporda alınan not rapora eklenir', async ({ page }) => {
  await page.goto('/datasets/demo/report')
  const summary = page.getByRole('checkbox', { name: 'Veri özeti' })
  await summary.uncheck()
  await createNote(page, 'Rapor notu', 'Toplantıda sorulacak')
  await expect(page).toHaveURL('/datasets/demo/report')
  await expect(page.locator('.report-paper')).toContainText('Toplantıda sorulacak')
  await expect(summary).not.toBeChecked()
})

test('okunan not düzenlemeye girmeden silinir, sıradaki açılır', async ({ page }) => {
  await page.goto('/datasets/demo/notes')
  const reader = noteReader(page).getByRole('heading')
  await expect(reader).toHaveText('Şehir sütunuyla bire bir aynı')
  await button(page, 'Notu sil').click()
  await expect(toast(page)).toContainText('“Şehir sütunuyla bire bir aynı” silindi')
  await expect(reader).toHaveText('Eksik yorumlar ve N/A işareti')
  await expect(reader).toBeFocused()
  await button(page, 'Geri al').click()
  await expect(page.locator('.note-list > li:not(.note-exit)')).toHaveCount(4)

  // Son sıradaki not silinince bir öncekine geçilir.
  await page.getByRole('button', { name: /^2025 e-ticaret/ }).click()
  await button(page, 'Notu sil').click()
  await expect(reader).toHaveText('Yüksek tutarlı sipariş adayları')

  // Telefonda silinen notun yerinde liste görünür.
  await page.setViewportSize({ width: 390, height: 844 })
  await button(page, 'Notu sil').click()
  await expect(page).toHaveURL('/datasets/demo/notes')
  await expect(page.locator('.note-list')).toBeVisible()
  await expect(page.locator('.note-list > li:not(.note-exit)')).toHaveCount(2)
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
})

test('başka sekmede değişen not, yeni hâli görülmeden silinmez', async ({ page, context }) => {
  await page.goto('/datasets/demo/notes/demo-note-comment')
  await expect(noteReader(page)).toBeVisible()
  const other = await context.newPage()
  await other.goto('/datasets/demo/notes/demo-note-comment/edit')
  await other.getByLabel('Not', { exact: true }).fill('Güncel içerik')
  await button(other, 'Kaydet').click()
  await expect(toast(other)).toHaveText('Not kaydedildi')
  await button(page, 'Notu sil').click()
  await expect(noteReader(page).getByRole('alert')).toContainText('başka bir sekmede değişti')
  await expect(noteReader(page)).toContainText('Güncel içerik')
  await button(page, 'Notu sil').click()
  await expect(page.locator('.note-list > li:not(.note-exit)')).toHaveCount(3)
})

test('telefonda silme düğmesi Kaydet’in yanında değil altındadır, arama kutusu tek çerçevelidir', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/datasets/demo/notes/demo-note-comment/edit')
  const form = noteForm(page)
  // Pencere açılırken büyür, ölçü hareket bitince alınır.
  await form.evaluate((element) =>
    Promise.all(element.getAnimations({ subtree: true }).map(({ finished }) => finished)),
  )
  const save = (await form.getByRole('button', { name: 'Kaydet' }).boundingBox())!
  const remove = (await form.getByRole('button', { name: 'Notu sil' }).boundingBox())!
  expect(remove.y).toBeGreaterThanOrEqual(save.y + save.height)
  await form.getByRole('button', { name: /^Neyle ilgili/ }).click()
  await expect(form.locator('.select-box input')).toHaveCSS('border-top-width', '0px')
})
