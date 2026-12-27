import { expect, test, type Page } from '@playwright/test'
import {
  button,
  choose,
  createNote,
  openDatasets,
  deleteDataset,
  expectDataset,
  noteForm,
  noteReader,
  section,
  upload,
  openCheck,
} from './support'

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

test('every address opens directly and survives a reload', async ({ page }) => {
  const screens = [
    ['overview', 'Genel bakış', 'Genel bakış · Data Loupe'],
    ['columns/3', 'Sütunlar', '3. sütun · Sütunlar · Data Loupe'],
    [
      'findings/equal',
      'Veri bulguları',
      'Aynı içerikli sütunlar · Veri bulguları · Data Loupe',
      'Bulgular',
    ],
    ['notes', 'Notlar', 'Notlar · Data Loupe'],
  ]
  for (const [path, title, documentTitle, tab = title] of screens) {
    await page.goto('/datasets/demo/' + path)
    await expect(heading(page, title)).toBeVisible()
    await page.reload()
    await expect(heading(page, title)).toBeVisible()
    await expect(page).toHaveURL('/datasets/demo/' + path)
    await expect(page).toHaveTitle(documentTitle)
    await expect(section(page, tab)).toHaveAttribute('aria-current', 'page')
  }
  await page.goto('/datasets/demo/columns/3')
  await expect(page.locator('#column-detail-title')).toHaveText('Şehir')
})

test('short addresses lead to a complete one without an extra history entry', async ({ page }) => {
  await page.goto('/datasets/demo/notes')
  await expect(heading(page, 'Notlar')).toBeVisible()
  for (const [from, to] of [
    ['/', '/datasets/demo/overview'],
    ['/datasets/demo', '/datasets/demo/overview'],
    ['/datasets/demo/columns', '/datasets/demo/columns/2'],
    ['/datasets/demo/findings', '/datasets/demo/findings/inconsistent'],
  ]) {
    await page.goto(from)
    await expect(page).toHaveURL(to)
    await page.goBack()
    await expect(page).toHaveURL('/datasets/demo/notes')
  }
  // Bulgu olmayan kontroller atlanır.
  await upload(page, 'tekrar.csv', 'a,b\n1,x\n1,x\n2,y')
  await section(page, 'Bulgular').click()
  await expect(page).toHaveURL(/\/findings\/repeat$/)
})

test('back and forward walk through screens, columns and checks', async ({ page }) => {
  await page.goto('/')
  await section(page, 'Sütunlar').click()
  await expect(page).toHaveURL('/datasets/demo/columns/2')
  await button(page, 'Şehir Kategorik').click()
  await expect(page).toHaveURL('/datasets/demo/columns/3')
  await section(page, 'Sütunlar').click()
  await expect(page).toHaveURL('/datasets/demo/columns/3')
  await section(page, 'Bulgular').click()
  await openCheck(page, 'Tekrarlanan satırlar')
  await expect(page).toHaveURL('/datasets/demo/findings/repeat')

  await page.goBack()
  await expect(button(page, 'Tutarsız değerler')).toHaveAttribute('aria-pressed', 'true')
  await page.goBack()
  await expect(page.locator('#column-detail-title')).toHaveText('Şehir')
  await page.goBack()
  await expect(page.locator('#column-detail-title')).toHaveText('Sipariş Tarihi')
  await page.goBack()
  await expect(heading(page, 'Genel bakış')).toBeVisible()
  await page.goForward()
  await page.goForward()
  await expect(page.locator('#column-detail-title')).toHaveText('Şehir')
})

test('a check without findings opens from its address and back returns to it', async ({ page }) => {
  await page.goto('/')
  await upload(page, 'temiz.csv', 'a,b\n1,x\n2,x\n3,y\n4,y')
  const missing = page.url().replace('overview', 'findings/missing')
  await page.goto(missing)
  await expect(button(page, 'Eksik değerler')).toHaveAttribute('aria-pressed', 'true')
  await openCheck(page, 'Aynı içerikli sütunlar')
  await page.goBack()
  await expect(button(page, 'Eksik değerler')).toHaveAttribute('aria-pressed', 'true')
  await expect(page).toHaveURL(missing)
})

test('menu items are real links that open in a new tab', async ({ page, context }) => {
  await page.goto('/')
  await expect(section(page, 'Notlar')).toHaveAttribute('href', '/datasets/demo/notes')
  const opening = context.waitForEvent('page')
  await section(page, 'Notlar').click({ button: 'middle' })
  const tab = await opening
  await expect(heading(tab, 'Notlar')).toBeVisible()
  await expect(heading(page, 'Genel bakış')).toBeVisible()
})

test('a new screen starts at the top with focus on its heading, back restores the position', async ({
  page,
}) => {
  // Yazı tipi yüklenirken tarayıcı konumu 1 piksel kaydırabilir.
  const atPosition = () =>
    expect.poll(() => page.evaluate(() => Math.abs(scrollY - 400))).toBeLessThanOrEqual(1)
  await page.goto('/')
  await expect(heading(page, 'Genel bakış')).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 400))
  await atPosition()
  // Konum, tarayıcı kaydırma olayını gönderince saklanır. Bu bir sonraki karede olur.
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  )
  // Klavye odağı, menü görünsün diye sayfayı kaydırmasın.
  await section(page, 'Notlar').evaluate((link) => link.focus({ preventScroll: true }))
  await page.keyboard.press('Enter')
  await expect(heading(page, 'Notlar')).toBeFocused()
  expect(await page.evaluate(() => scrollY)).toBe(0)
  await page.goBack()
  await expect(heading(page, 'Genel bakış')).toBeFocused()
  await atPosition()
  await page.reload()
  await expect(heading(page, 'Genel bakış')).toBeVisible()
  await atPosition()
})

test('selecting a column keeps the scroll position', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 })
  await page.goto('/datasets/demo/columns/1')
  await expect(page.locator('#column-detail-title')).toHaveText('Sipariş No')
  await page.evaluate(() => window.scrollTo(0, 60))
  await button(page, 'Şehir Kategorik').click()
  await expect(page.locator('#column-detail-title')).toHaveText('Şehir')
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0)
})

test('two tabs keep different datasets open across reloads', async ({ page, context }) => {
  await page.goto('/')
  await upload(page, 'birinci.csv')
  await expect(page).toHaveURL(/\/datasets\/[0-9a-f]{12}\/overview$/)
  const first = page.url()
  const second = await context.newPage()
  await second.goto('/')
  await upload(second, 'ikinci.csv', 'kod,puan\nA,1\nB,2')
  expect(second.url()).not.toBe(first)

  for (const [tab, name] of [
    [page, 'birinci.csv'],
    [second, 'ikinci.csv'],
    [page, 'birinci.csv'],
  ] as const) {
    await tab.reload()
    await expectDataset(tab, name)
  }
  await second.goto(first)
  await expectDataset(second, 'birinci.csv')
  await second.goBack()
  await expectDataset(second, 'ikinci.csv')

  // Aynı dosya yeniden yüklenince adres değişmez.
  await upload(page, 'yeni-ad.csv')
  await expect(page).toHaveURL(first)
})

test('unknown addresses explain the problem and offer a way back', async ({ page }) => {
  const errors: Error[] = []
  page.on('pageerror', (error) => errors.push(error))
  for (const [path, title, action, target] of [
    ['/yok', 'Sayfa bulunamadı', 'Devam et: e_ticaret_2025.csv', '/datasets/demo/overview'],
    [
      '/datasets/abcdef012345/overview',
      'Bu veri seti bu cihazda yok',
      'Ana sayfaya dön',
      '/datasets/demo/overview',
    ],
    ['/datasets/demo/yok', 'Sayfa bulunamadı', 'Genel bakışa dön', '/datasets/demo/overview'],
    ['/datasets/demo/columns/20', 'Sütun bulunamadı', 'Sütunlara dön', '/datasets/demo/columns/2'],
    ['/datasets/demo/columns/abc', 'Sütun bulunamadı', 'Sütunlara dön', '/datasets/demo/columns/2'],
    [
      '/datasets/demo/findings/yok',
      'Kontrol bulunamadı',
      'Veri bulgularına dön',
      '/datasets/demo/findings/inconsistent',
    ],
    ['/datasets/demo/notes/yok', 'Not bulunamadı', 'Notlara dön', '/datasets/demo/notes'],
    ['/datasets/demo/notes/%25E0', 'Not bulunamadı', 'Notlara dön', '/datasets/demo/notes'],
  ]) {
    await page.goto(path)
    await expect(heading(page, title)).toBeVisible()
    await expect(page).toHaveTitle(title + ' · Data Loupe')
    await expect(button(page, 'Not al')).toHaveCount(0)
    await page.getByRole('link', { name: action }).click()
    await expect(page).toHaveURL(target)
  }
  expect(errors).toEqual([])

  // Açık veri seti yokken de üst çubuktan dosyalara ulaşılır.
  await expect(page.locator('.active-file')).toBeVisible()
  await page.goto('/yok')
  await expect(page.locator('.active-file')).toHaveText('Dosyalar ve ayarlar')
  await openDatasets(page)
  await expect(heading(page, 'Dosyalar ve ayarlar')).toBeVisible()
})

test('unreadable storage on a dataset address can be retried', async ({ page, context }) => {
  await page.goto('/')
  await upload(page, 'kayitli.csv')
  const tab = await context.newPage()
  await tab.addInitScript(() => {
    const open = indexedDB.open.bind(indexedDB)
    let fail = true
    indexedDB.open = (name, version) => {
      if (!fail) return open(name, version)
      fail = false
      throw new DOMException('Temporary IndexedDB failure', 'UnknownError')
    }
  })
  await tab.goto(page.url())
  await expect(heading(tab, 'Veri seti açılamadı')).toBeVisible()
  await button(tab, 'Yeniden dene').click()
  await expectDataset(tab, 'kayitli.csv')
  await expect(tab.getByRole('alert')).toHaveCount(0)
})

test('a new note has its own address and returns to the untouched screen', async ({ page }) => {
  await page.goto('/')
  await choose(page, /^Dağılım sütunu:/, 'Şehir Kategorik')
  await button(page, 'Not al').click()
  await expect(page).toHaveURL('/datasets/demo/notes/new')
  await expect(page).toHaveTitle('Yeni not · Notlar · Data Loupe')
  // Pencerenin arkasında geldiği ekran durur.
  await expect(section(page, 'Genel bakış')).toHaveAttribute('aria-current', 'page')
  await page.goBack()
  await expect(noteForm(page, 'Yeni not')).toHaveCount(0)
  await expect(page).toHaveURL('/datasets/demo/overview')
  await expect(page.getByRole('button', { name: /^Dağılım sütunu:/ })).toHaveText('Şehir')

  await createNote(page, 'Adresli not', 'İçerik')
  await expect(page).toHaveURL('/datasets/demo/overview')
  await expect(page.getByRole('button', { name: /^Dağılım sütunu:/ })).toHaveText('Şehir')
})

test('note addresses reload, close to the note and report a deleted note', async ({ page }) => {
  await page.goto('/datasets/demo/notes/demo-note-comment')
  await expect(page).toHaveTitle('Notlar · Data Loupe')
  await expect(noteReader(page).getByRole('heading')).toHaveText('Eksik yorumlar ve N/A işareti')
  await page.goto('/datasets/demo/notes/demo-note-comment/edit')
  const editor = noteForm(page)
  await expect(editor.getByLabel('Başlık', { exact: true })).toHaveValue(
    'Eksik yorumlar ve N/A işareti',
  )
  await expect(page).toHaveTitle('Notu düzenle · Notlar · Data Loupe')
  await page.reload()
  await expect(editor).toBeVisible()
  await button(page, 'Vazgeç').click()
  await expect(page).toHaveURL('/datasets/demo/notes/demo-note-comment')

  await section(page, 'Sütunlar').click()
  await section(page, 'Notlar').click()
  await page.getByRole('button', { name: /^Eksik yorumlar/ }).click()
  await expect(page).toHaveURL('/datasets/demo/notes/demo-note-comment')
  await button(page, 'Düzenle').click()
  await noteForm(page).getByRole('button', { name: 'Notu sil' }).click()
  await expect(page).toHaveURL('/datasets/demo/notes')
  await expect(page.locator('.note-list > li:not(.note-exit)')).toHaveCount(3)
  await page.goto('/datasets/demo/notes/demo-note-comment')
  await expect(heading(page, 'Not bulunamadı')).toBeVisible()
})

test('leaving with an unsaved note asks first, also for the back button', async ({ page }) => {
  await page.goto('/')
  await section(page, 'Notlar').click()
  await button(page, 'Yeni not').click()
  const field = page.getByLabel('Not', { exact: true })
  await field.fill('Taslak')
  await page.goBack()
  const question = page.getByRole('dialog', { name: 'Notun kaydedilmedi' })
  await expect(question).toBeVisible()
  await expect(page).toHaveURL('/datasets/demo/notes/new')
  await question.getByRole('button', { name: 'Geri dön' }).click()
  await expect(field).toHaveValue('Taslak')
  await expect(page).toHaveURL('/datasets/demo/notes/new')

  await page.goBack()
  await question.getByRole('button', { name: 'Kaydetmeden çık' }).click()
  await expect(page).toHaveURL('/datasets/demo/notes')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.goBack()
  await expect(page).toHaveURL('/datasets/demo/overview')
})

test('deleting the open dataset moves to the next one and its address no longer opens', async ({
  page,
}) => {
  await page.goto('/')
  await upload(page, 'kalan.csv')
  await upload(page, 'giden.csv', 'kod,puan\nA,1\nB,2')
  const deleted = page.url()
  await openDatasets(page)
  await deleteDataset(page, 'giden.csv')
  await expectDataset(page, 'kalan.csv')
  await page.goto(deleted)
  await expect(heading(page, 'Bu veri seti bu cihazda yok')).toBeVisible()
})

test('bulgular tam sekme değişirken hazır olursa kullanıcının seçtiği sekme açılır', async ({
  page,
}) => {
  // Bulgu hesabının sonucunu bekletir ve tıklamadan hemen sonra verir.
  await page.addInitScript(() => {
    const held: (() => void)[] = []
    const NativeWorker = window.Worker
    window.Worker = class extends NativeWorker {
      #findings: boolean
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        this.#findings = String(url).includes('findings')
      }
      set onmessage(handler: (event: MessageEvent) => void) {
        super.onmessage = this.#findings ? (event) => held.push(() => handler(event)) : handler
      }
    }
    Object.assign(window, { held })
  })
  await page.goto('/datasets/demo/notes')
  await section(page, 'Bulgular').click()
  await page.waitForFunction(() => (window as unknown as { held: unknown[] }).held.length > 0)
  await section(page, 'Sütunlar').evaluate((link: HTMLElement) => {
    link.click()
    setTimeout(() => (window as unknown as { held: (() => void)[] }).held.forEach((give) => give()))
  })
  await expect(page.locator('#column-detail-title')).toHaveText('Sipariş Tarihi')
  await expect(page).toHaveURL(/\/datasets\/demo\/columns\/2$/)
})

test('bulgular not yazılırken hazır olursa form açık kalır', async ({ page }) => {
  await page.addInitScript(() => {
    const NativeWorker = window.Worker
    window.Worker = class extends NativeWorker {
      #findings: boolean
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        this.#findings = String(url).includes('findings')
      }
      set onmessage(handler: (event: MessageEvent) => void) {
        super.onmessage = this.#findings
          ? (event) => Object.assign(window, { give: () => handler(event) })
          : handler
      }
    }
  })
  await page.goto('/datasets/demo/notes')
  await section(page, 'Bulgular').click()
  await page.waitForFunction(() => 'give' in window)
  await expect(page.getByRole('status').filter({ hasText: 'Bulgular inceleniyor…' })).toBeVisible()
  await button(page, 'Not al').click()
  await expect(page).toHaveURL('/datasets/demo/notes/new')
  await page.evaluate(() => (window as unknown as { give: () => void }).give())
  await page.waitForTimeout(300)
  await expect(page).toHaveURL('/datasets/demo/notes/new')
  await expect(noteForm(page, 'Yeni not')).toBeVisible()
  await button(page, 'Vazgeç').click()
  await expect(page).toHaveURL('/datasets/demo/findings/inconsistent')
})

test('adres elle değiştirilince önceki ekranın kaydırma konumu kullanılmaz', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('/datasets/demo/overview')
  await expect(page.locator('.preview-frame tbody tr').first()).toBeVisible()
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        // Konum, kaydırma olayında hatırlanır.
        window.addEventListener('scroll', () => requestAnimationFrame(() => resolve()), {
          once: true,
        })
        window.scrollTo(0, 600)
      }),
  )
  await page.goto('/datasets/demo/columns/9')
  await expect(page.locator('.grouped-boxes')).toBeVisible()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})
