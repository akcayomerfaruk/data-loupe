import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import {
  button,
  chooseFile,
  createNote,
  datasetRow,
  deletionQuestion,
  expectDataset,
  holdAnalysis,
  openDatasets,
  section,
  upload,
  workbook,
} from './support'

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const sample = (page: Page) => page.getByRole('link', { name: 'Örnek veriyle dene' })
const activeKey = 'veri-atlasi.active.v1'

/** Sayfanın üstünde dosya sürükler veya bırakır. */
async function drag(page: Page, type: 'dragover' | 'drop', names: string[]) {
  const transfer = await page.evaluateHandle((files) => {
    const data = new DataTransfer()
    for (const name of files) data.items.add(new File(['a,b\n1,x\n2,y'], name))
    return data
  }, names)
  await page.locator('h1').dispatchEvent(type, { dataTransfer: transfer })
}

test.describe('ilk açılış', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('açılış ekranı gelir, örnek veri açılınca bir daha gelmez', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL('/welcome')
    await expect(heading(page, 'Verini aç, neye benzediğini gör')).toBeVisible()
    await expect(page.getByRole('navigation')).toHaveCount(0)
    await sample(page).click()
    await expect(page).toHaveURL('/datasets/demo/overview')
    await expect(heading(page, 'Genel bakış')).toBeFocused()
    await page.goto('/')
    await expect(page).toHaveURL('/datasets/demo/overview')
  })

  test('dosya açılınca Genel bakış gelir ve geri tuşu yükleme ekranına dönmez', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page).toHaveURL('/welcome')
    await chooseFile(page, 'ilk.csv', 'kod,puan\nA,1\nB,2')
    await expectDataset(page, 'ilk.csv')
    await expect(page).toHaveURL(/\/overview$/)
    await page.goto('/')
    await expectDataset(page, 'ilk.csv')
  })

  test('kayıtlar okunamazsa açılış ekranı nedeni söyler ve örnek veri açılır', async ({ page }) => {
    await page.addInitScript(() => {
      indexedDB.open = () => {
        throw new DOMException('Blocked', 'SecurityError')
      }
    })
    await page.goto('/')
    await expect(page).toHaveURL('/welcome')
    await expect(page.getByRole('alert')).toContainText('Kayıtlı dosyalar okunamadı.')
    await sample(page).click()
    await expectDataset(page, 'e_ticaret_2025.csv')
  })
})

test('kayıtlı dosyası olan kullanıcı, son açılan bilinmese de dosyasına döner', async ({
  page,
}) => {
  await page.goto('/')
  await upload(page, 'kayitli.csv')
  await page.evaluate((key) => localStorage.removeItem(key), activeKey)
  await page.goto('/')
  await expectDataset(page, 'kayitli.csv')
})

test('yükleme ekranı gerçek adımları gösterir, Vazgeç hiçbir şey kaydetmez', async ({ page }) => {
  await holdAnalysis(page)
  await page.goto('/datasets')
  await chooseFile(page, 'uzun.csv', 'kod,puan\nA,1\nB,2')
  await expect(page).toHaveURL('/welcome')
  await expect(heading(page, 'Verin hazırlanıyor')).toBeFocused()
  await expect(page).toHaveTitle('Verin hazırlanıyor · Data Loupe')
  await expect(page.locator('.import-steps li')).toHaveText([
    'Dosya okundu 2 satır · 2 sütun',
    'Sütun türleri belirlendi',
    /^İstatistikler hesaplanıyor \d \/ 2 sütun bitti$/,
    'Bulgular aranıyor Sırada',
  ])
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')

  // Dosyanın seçildiği sayfaya dönülür.
  await button(page, 'Vazgeç').click()
  await expect(heading(page, 'Dosyalar ve ayarlar')).toBeVisible()
  await expect(page).toHaveURL('/datasets')
  await expect(page.locator('.dataset-row')).toHaveCount(1)

  // Geri tuşu da vazgeçmektir.
  await chooseFile(page, 'uzun.csv', 'kod,puan\nA,1\nB,2')
  await expect(heading(page, 'Verin hazırlanıyor')).toBeVisible()
  await page.goBack()
  await expect(heading(page, 'Dosyalar ve ayarlar')).toBeVisible()
  await page.goForward()
  await expect(heading(page, 'Verini aç, neye benzediğini gör')).toBeVisible()

  await chooseFile(page, 'uzun.csv', 'kod,puan\nA,1\nB,2')
  await expect(heading(page, 'Verin hazırlanıyor')).toBeVisible()
})

test('kayıt sırasında vazgeçilirse dosya kaydedilmez', async ({ page }) => {
  await page.goto('/welcome')
  // Kaydın ortasında, tarayıcı yazmayı bitirmeden Vazgeç'e basar.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key) {
      const request = put.call(this, value, key)
      if (this.name === 'datasets')
        document.querySelector<HTMLButtonElement>('.import-actions button')!.click()
      return request
    }
  })
  await chooseFile(page, 'vazgecilen.csv', 'kod,puan\nA,1\nB,2')
  await expect(heading(page, 'Verini aç, neye benzediğini gör')).toBeVisible()
  await page.goto('/datasets')
  await expect(page.locator('.dataset-row')).toHaveCount(1)
})

test('hata ekranı sorunlu satırı ve öneriyi yazar, düzeltilen dosya aynı yerden açılır', async ({
  page,
}) => {
  await page.goto('/datasets')
  await chooseFile(page, 'satislar.csv', 'a,b\n1,2\n1,2,3')
  await expect(heading(page, 'Bu dosya açılamadı')).toBeVisible()
  await expect(page.locator('.import-file')).toHaveText('satislar.csv')
  await expect(page.getByRole('alert')).toHaveText(
    '2. veri satırında fazladan alan var. Başlıkta 2 sütun, bu satırda 3 alan bulundu.',
  )
  // Hatalı satır ekrandadır, fazla alan işaretlidir.
  await expect(page.locator('.failed-row td')).toHaveText(['1', '2', '3'])
  await expect(page.locator('.failed-row td[data-extra="true"]')).toHaveText(['3'])
  await expect(page.locator('.import-card li')).toHaveText([
    'Excel’de 3. satıra bak, ilk satır başlıktır.',
    'İçinde virgül geçen metni çift tırnak içine al.',
  ])
  await chooseFile(page, 'satislar.csv', 'a,b\n1,2\n1,3')
  await expectDataset(page, 'satislar.csv')
  await page.goBack()
  await expect(page).toHaveURL('/datasets')
})

test('dosya sürüklenip bırakılır, yanlış dosya nedeniyle birlikte geri çevrilir', async ({
  page,
}) => {
  await page.goto('/welcome')
  await drag(page, 'dragover', ['a.csv'])
  await expect(page.locator('.welcome-drop')).toContainText('Dosyayı bırak')
  await drag(page, 'drop', ['a.csv', 'b.csv'])
  await expect(page.getByRole('alert')).toContainText('Birden çok dosya seçildi.')
  await drag(page, 'drop', ['tablo.pdf'])
  await expect(page.getByRole('alert')).toContainText('Bu dosya türü açılamıyor.')
  await drag(page, 'drop', ['a.csv'])
  await expectDataset(page, 'a.csv')

  await openDatasets(page)
  await expect(heading(page, 'Dosyalar ve ayarlar')).toBeVisible()
  await drag(page, 'drop', ['b.csv'])
  await expectDataset(page, 'b.csv')
})

test('dosya, başlığın yanından açılan pencereye bırakılır veya oradan seçilir', async ({
  page,
}) => {
  await page.goto('/datasets')
  await button(page, 'Dosya ekle').click()
  const dialog = page.getByRole('dialog', { name: 'Dosya ekle' })
  const zone = dialog.locator('.drop-zone')
  await expect(zone).toHaveAttribute('data-dragging', 'false')
  await drag(page, 'dragover', ['a.csv'])
  await expect(zone).toHaveAttribute('data-dragging', 'true')
  // Yanlış dosyada pencere kapanmaz, nedeni içinde yazar.
  await drag(page, 'drop', ['tablo.pdf'])
  await expect(dialog.getByRole('alert')).toContainText('Bu dosya türü açılamıyor.')
  await expect(page).toHaveURL('/datasets')
  await drag(page, 'drop', ['a.csv'])
  await expectDataset(page, 'a.csv')
  // Dosya menüsü de aynı pencereyi açar.
  await page.locator('.active-file').click()
  await button(page, 'Dosya ekle').click()
  await expect(dialog).toBeVisible()
  await chooseFile(page, 'menu.csv', 'a,b\n1,2')
  await expectDataset(page, 'menu.csv')

  // Silinemeyen örnek verinin düğmesi de öbürleriyle aynı hizadadır.
  await openDatasets(page)
  await expect(page.locator('.dataset-row')).toHaveCount(3)
  const edges = await page
    .locator('.dataset-state')
    .evaluateAll((items) => items.map((item) => Math.round(item.getBoundingClientRect().right)))
  expect(new Set(edges).size).toBe(1)
})

test('okla açılan bölüm yumuşak uzar, azaltılmış harekette birden açılır', async ({ page }) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion })
    await page.goto('/datasets/demo/columns/9')
    const details = page.locator('.more-figures')
    await expect(details).toBeVisible()
    const heights = await details.evaluate(async (element: HTMLElement) => {
      const values = [element.offsetHeight]
      element.querySelector('summary')!.click()
      const start = performance.now()
      while (performance.now() - start < 500) {
        await new Promise(requestAnimationFrame)
        values.push(element.offsetHeight)
      }
      return values
    })
    const end = heights[heights.length - 1]
    expect(end).toBeGreaterThan(heights[0])
    const between = heights.filter((height) => height > heights[0] + 2 && height < end - 2)
    if (reducedMotion === 'reduce') expect(between).toEqual([])
    else expect(between.length).toBeGreaterThan(0)
  }
})

test('veri setleri sayfası açık dosyayı gösterir, satır dosyayı açar', async ({ page }) => {
  await page.goto('/')
  await upload(page, 'a.csv')
  await upload(page, 'b.csv', 'kod,tutar\nA,1\nB,2')
  await section(page, 'Notlar').click()
  await openDatasets(page)
  await expect(heading(page, 'Dosyalar ve ayarlar')).toBeFocused()
  await expect(page.locator('.active-file')).toHaveAttribute('data-current', 'true')
  await expect(page.locator('.dataset-row a')).toHaveText([
    'a.csv 4 satır · 3 sütun',
    'b.csv 2 satır · 2 sütun',
    'e_ticaret_2025.csv 1.500 satır · 19 sütun · Örnek veri · 4 not',
  ])
  // Örnek veri silinemez.
  await expect(page.locator('.dataset-row button')).toHaveCount(2)
  await page.reload()
  await expectDataset(page, 'b.csv')
  await datasetRow(page, 'a.csv').click()
  await expectDataset(page, 'a.csv')
  await expect(heading(page, 'Genel bakış')).toBeFocused()

  // Geri tuşuyla dönülen dosya da "Açık" sayılır.
  await page.goBack()
  await page.goBack()
  await expectDataset(page, 'b.csv')
  await openDatasets(page)
  await expect(datasetRow(page, 'b.csv', '2 satır · 2 sütun')).toBeVisible()
})

test('silinemeyen dosya listede kalır ve soru nedenini söyler', async ({ page }) => {
  await page.goto('/')
  await upload(page, 'kalan.csv')
  await openDatasets(page)
  await page.evaluate(() => {
    IDBObjectStore.prototype.delete = () => {
      throw new DOMException('Blocked', 'InvalidStateError')
    }
  })
  await button(page, 'kalan.csv dosyasını sil').click()
  const question = deletionQuestion(page)
  await expect(question).toContainText('kalan.csv')
  await question.getByRole('button', { name: 'Sil', exact: true }).click()
  await expect(question).toContainText('Dosya silinemedi')
  await question.getByRole('button', { name: 'Vazgeç' }).click()
  await expect(datasetRow(page, 'kalan.csv')).toBeVisible()
})

test('liste yenilenemezse yeniden denenebilir', async ({ page }) => {
  await page.goto('/')
  await upload(page, 'liste.csv')
  await page.evaluate(() => {
    const getAll = IDBObjectStore.prototype.getAll
    IDBObjectStore.prototype.getAll = function () {
      IDBObjectStore.prototype.getAll = getAll
      throw new DOMException('Temporary', 'UnknownError')
    }
  })
  await openDatasets(page)
  await expect(page.getByRole('alert')).toContainText('yenilenemedi')
  await button(page, 'Yeniden dene').click()
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(button(page, 'Yeniden dene')).toHaveCount(0)
  await expect(datasetRow(page, 'liste.csv')).toBeVisible()
})

test('tema ve dil ayarlardan değişir ve hatırlanır', async ({ page }) => {
  await page.goto('/datasets')
  await expect(page.getByLabel('Otomatik')).toBeChecked()
  await page.getByLabel('Koyu').check()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByLabel('English').check()
  await expect(heading(page, 'Files and settings')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.reload()
  await expect(heading(page, 'Files and settings')).toBeVisible()
  await expect(page.getByLabel('Dark')).toBeChecked()
  await page.getByLabel('Automatic').check()
  await expect(page.locator('html')).not.toHaveAttribute('data-theme')
})

test('tema ve dil seçilince zemin yeni seçeneğe kayar', async ({ page }) => {
  await page.addInitScript(() => {
    document.addEventListener('transitionrun', (event) => {
      const element = event.target as HTMLElement
      if (element.matches('.segmented-indicator') && event.propertyName === 'transform')
        element.dataset.moved = 'true'
    })
  })
  for (const motion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion: motion })
    await page.goto('/datasets')
    for (const [group, option] of [
      ['Tema', motion === 'reduce' ? 'Açık' : 'Koyu'],
      ['Dil', 'English'],
    ] as const) {
      const field = page.getByRole('group', { name: group })
      const indicator = field.locator('.segmented-indicator')
      const label = field.locator('label', { hasText: option })
      // İlk açılışta zemin kaymaz, seçili seçeneğin arkasında başlar.
      await expect(indicator).not.toHaveAttribute('data-moved')
      const [moving, target] = [(await indicator.elementHandle())!, (await label.elementHandle())!]
      await label.click()
      await expect
        .poll(async () => {
          const [a, b] = [(await moving.boundingBox())!, (await target.boundingBox())!]
          return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.width - b.width))
        })
        .toBeLessThan(1)
      expect(await moving.getAttribute('data-moved')).toBe(motion === 'reduce' ? null : 'true')
    }
    await page.evaluate(() => localStorage.removeItem('veri-atlasi.language.v1'))
  }
})

test('dosya menüsü öbür dosyalara geçirir ve klavyeyle kullanılır', async ({ page }) => {
  await page.goto('/')
  await upload(page, 'a.csv')
  await page.locator('.active-file').press('Enter')
  const menu = page.locator('.file-menu')
  await expect(menu.getByRole('link')).toHaveText([
    'a.csv',
    'e_ticaret_2025.csv',
    'Dosyalar ve ayarlar',
  ])
  await expect(menu.getByRole('link', { name: 'a.csv' })).toHaveAttribute('aria-current', 'true')
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(page.locator('.active-file')).toBeFocused()
  await page.keyboard.press('Enter')
  await menu.getByRole('link', { name: 'e_ticaret_2025.csv' }).click()
  await expect(page).toHaveURL('/datasets/demo/overview')
  await expectDataset(page, 'e_ticaret_2025.csv')
  await expect(menu).toBeHidden()
})

test('silme sorusu birlikte silinecek notları sayar', async ({ page }) => {
  await page.goto('/')
  await upload(page, 'notlu.csv')
  await createNote(page, 'Bir', 'Metin')
  await createNote(page, 'İki', 'Metin')
  await openDatasets(page)
  await button(page, 'notlu.csv dosyasını sil').click()
  // Uzun listede de görülsün diye soru sayfanın altında değil, önde sorulur.
  const question = deletionQuestion(page)
  expect(await question.evaluate((element) => element.matches(':modal'))).toBe(true)
  await expect(question).toContainText('notlu.csv')
  await expect(question).toHaveText(
    /Bu dosyaya bağlı 2 not ve sütun seçimlerin de silinir\. Bu işlem geri alınamaz\./,
  )
})

test('dosya menüsünde çok dosya varken yalnızca liste kayar', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 420 })
  await page.goto('/')
  for (let index = 1; index <= 6; index++)
    await upload(page, `dosya${index}.csv`, `a,b\n${index},2`)
  await page.goto('/')
  await page.locator('.active-file').click()
  const menu = page.locator('.file-menu')
  await expect(menu.locator('.count-badge')).toHaveText('7')
  // Açık dosya ve alttaki iki düğme kaydırmadan görünür.
  await expect(menu.locator('[aria-current=true]')).toBeInViewport({ ratio: 1 })
  await expect(button(page, 'Dosya ekle')).toBeInViewport({ ratio: 1 })
  await expect(menu.getByRole('link', { name: 'Dosyalar ve ayarlar' })).toBeInViewport({ ratio: 1 })
  // Üzerine gelinen düğmenin zemini üstteki çizgiye değmez.
  const gap = await menu.locator('.file-menu-actions').evaluate((element) => {
    const line = element.getBoundingClientRect().top + 1
    return element.firstElementChild!.getBoundingClientRect().top - line
  })
  expect(gap).toBeGreaterThanOrEqual(4)
  const list = await menu.locator('ul').evaluate((element) => ({
    list: element.scrollHeight > element.clientHeight,
    menu: element.closest('.file-menu')!.scrollHeight > element.closest('.file-menu')!.clientHeight,
  }))
  expect(list).toEqual({ list: true, menu: false })
})

test('açık kaynak lisansları düz dosyada, yeni sekmede açılır', async ({ page, context }) => {
  await page.goto('/datasets')
  const opened = context.waitForEvent('page')
  await page.getByRole('link', { name: /^Açık kaynak lisansları/ }).click()
  const licenses = await opened
  await expect(licenses).toHaveURL('/licenses.txt')
  const text = await licenses.locator('body').innerText()
  // Doğrudan kullanılan paketler ve onların getirdikleri.
  const { dependencies } = JSON.parse(readFileSync('package.json', 'utf8')) as {
    dependencies: Record<string, string>
  }
  for (const name of [
    ...Object.keys(dependencies),
    'scheduler',
    'react-router',
    'fast-png',
    'pako',
  ])
    expect(text).toContain(`\n${name}\n`)
  // Adlardaki özel karakterler bozulmasın.
  expect(await licenses.evaluate(() => document.characterSet)).toBe('UTF-8')
  await expect(page).toHaveURL('/datasets')
})

test('dosya listesi not sayısını ve açık dosyayı gösterir', async ({ page }) => {
  await page.goto('/')
  await upload(page, 'notlu.csv')
  await createNote(page, 'Kaynak', 'Muhasebeden geldi.')
  await openDatasets(page)
  await expect(page.locator('.dataset-heading .count-badge')).toHaveText('2')
  // Bu sayfaya götüren düğme burada gereksizdir, menüde yalnızca dosyalar kalır.
  await page.locator('.active-file').click()
  await expect(page.locator('.file-menu').getByRole('link')).toHaveText([
    'e_ticaret_2025.csv',
    'notlu.csv',
  ])
  await expect(page.locator('.file-menu-actions')).toHaveCount(0)
  await page.keyboard.press('Escape')
  const row = page.locator('.dataset-row').filter({ hasText: 'notlu.csv' })
  await expect(row.getByRole('link')).toHaveText('notlu.csv 4 satır · 3 sütun · 1 not')
  await expect(row.getByRole('link')).toHaveAttribute('aria-current', 'true')
  const other = page.locator('.dataset-row').filter({ hasText: 'e_ticaret_2025.csv' })
  await expect(other.getByRole('link')).not.toHaveAttribute('aria-current')
  const background = (element: Element) => getComputedStyle(element).backgroundColor
  expect(await row.evaluate(background)).not.toBe(await other.evaluate(background))
})

test('Excel dosyası açılır, birden çok sayfa varsa hangisi olduğu sorulur', async ({ page }) => {
  await page.goto('/datasets')
  await chooseFile(
    page,
    'tek.xlsx',
    workbook({
      Sayfa1: [
        ['ad', 'tutar'],
        ['Ali', 12.5],
        ['Ece', 7],
      ],
    }),
  )
  await expectDataset(page, 'tek.xlsx')
  await expect(page.locator('.preview-frame tbody tr').first()).toContainText('12.5')

  await openDatasets(page)
  const months = workbook({ Ocak: [['gün'], [1], [2]], Boş: [], Şubat: [['gün'], [3], [4], [5]] })
  await chooseFile(page, 'aylar.xlsx', months)
  await expect(heading(page, 'Hangi sayfa açılsın?')).toBeVisible()
  await expect(page.locator('.sheet-list button')).toHaveText(['Ocak', 'Şubat'])
  // Vazgeçince dosyanın seçildiği ekrana dönülür.
  await button(page, 'Vazgeç').click()
  await expect(page).toHaveURL('/datasets')
  await chooseFile(page, 'aylar.xlsx', months)
  await button(page, 'Şubat').click()
  await expectDataset(page, 'aylar - Şubat.xlsx')
  // Sayfa adı kullanıcının verisidir, adrese yazılmaz.
  expect(decodeURIComponent(page.url())).not.toContain('ubat')
  await page.goBack()
  await expect(page).toHaveURL('/datasets')
  await expect(datasetRow(page, 'aylar - Şubat.xlsx', '3 satır')).toBeVisible()

  await chooseFile(page, 'parolali.xlsx', 'zip değil')
  await expect(page.getByRole('alert')).toContainText('Excel dosyası açılamadı.')
})

test('dosyalar iki listede de alfabetik sıralanır', async ({ page }) => {
  await page.goto('/datasets')
  for (const name of ['rapor 10.csv', 'Çalışma.csv', 'rapor 2.csv', 'zeytin.csv', 'Adana.csv'])
    await upload(page, name, `a,b\n1,${name}`)
  const names = [
    'Adana.csv',
    'Çalışma.csv',
    'e_ticaret_2025.csv',
    'rapor 2.csv',
    'rapor 10.csv',
    'zeytin.csv',
  ]
  await page.locator('.active-file').click()
  await expect(page.locator('.file-menu li')).toHaveText(names)
  await page.keyboard.press('Escape')
  await openDatasets(page)
  await expect(page.locator('.dataset-row a strong')).toHaveText(names)
})
