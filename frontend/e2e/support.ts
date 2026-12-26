import { expect, type Page } from '@playwright/test'

const sampleCsv = 'grup,tutar,adet\nA,12,2\nB,25,3\nA,30,4\nB,25,5'

export function button(page: Page, name: string) {
  return page.getByRole('button', { name, exact: true })
}

export function section(page: Page, name: string) {
  return page.getByRole('navigation').getByRole('link', { name, exact: true })
}

/** Dosyalar sayfasına gider: açık dosya varken dosya menüsünden, yokken üst çubuktan. */
export async function openDatasets(page: Page) {
  // Sayfa açılırken üst çubukta henüz dosya yoktur.
  await expect(page.locator('h1')).toBeVisible()
  const active = page.locator('.active-file')
  const menu = await active.evaluate((element) => element.tagName === 'BUTTON')
  await active.click()
  if (menu) await page.locator('.file-menu a[href="/datasets"]').click()
  await expect(page).toHaveURL('/datasets')
}

/** Dosyalar sayfasında bir dosyanın satırı. `summary` örneği: "4 satır · 3 sütun". */
export function datasetRow(page: Page, name: string, summary = '') {
  return page.locator('.dataset-row').getByRole('link', { name: `${name} ${summary}`.trim() })
}

/** Üst çubukta bu dosya yazıyor. */
export async function expectDataset(page: Page, name: string) {
  await expect(page.locator('.active-file')).toContainText(name)
}

/** Bulgu kartının üstündeki seçiciyle bir bulguyu açar. */
export async function chooseFinding(page: Page, name: string) {
  await page.getByRole('button', { name: /^İncelenen bulgu:/ }).click()
  await page
    .getByRole('listbox')
    .getByRole('option')
    .filter({ has: page.getByText(name, { exact: true }) })
    .click()
}

export async function chooseFile(page: Page, name: string, content: string) {
  const input = page.locator('input[type=file]')
  // Dosyalar ekranında dosya, önde açılan pencereden seçilir.
  const add = page.locator('.dataset-add')
  await expect(input.or(add).first()).toBeAttached()
  if (!(await input.count())) await add.click()
  await input.setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(content) })
}

export async function upload(page: Page, name: string, csv = sampleCsv) {
  await openDatasets(page)
  await chooseFile(page, name, csv)
  await expect(page).toHaveURL(/\/overview$/)
  await expectDataset(page, name)
}

export async function deleteDataset(page: Page, name: string) {
  await button(page, `${name} dosyasını sil`).click()
  await deletionQuestion(page).getByRole('button', { name: 'Sil', exact: true }).click()
  await expect(datasetRow(page, name)).toHaveCount(0)
}

export async function choose(page: Page, label: RegExp, value: string) {
  await page.getByRole('button', { name: label }).click()
  await page.getByRole('listbox').getByRole('option', { name: value, exact: true }).click()
}

/** Notun okunan hâli. */
export const noteReader = (page: Page) => page.locator('.note-reader')

/** Ekranın önünde açılan not penceresi. */
export function noteForm(page: Page, name = 'Notu düzenle') {
  return page.getByRole('dialog', { name, exact: true })
}

/** Dosya silinmeden önce önde açılan soru. */
export function deletionQuestion(page: Page) {
  return page.getByRole('dialog', { name: 'Dosya silinsin mi?', exact: true })
}

/** Notlar dışındaki bir ekrandan not yazar, sonra o ekrana döner. */
export async function createNote(page: Page, title: string, text: string) {
  await button(page, 'Not al').click()
  const editor = noteForm(page, 'Yeni not')
  await editor.getByLabel('Başlık', { exact: true }).fill(title)
  await editor.getByLabel('Not', { exact: true }).fill(text)
  await editor.getByRole('button', { name: 'Kaydet', exact: true }).click()
  await expect(editor).toBeHidden()
}

/** Dosya hesabını istatistik adımında durdurur: yükleme ekranı açık kalır. */
export async function holdAnalysis(page: Page) {
  await page.addInitScript(() => {
    const NativeWorker = window.Worker
    window.Worker = class extends NativeWorker {
      #analysis: boolean
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options)
        this.#analysis = String(url).includes('analysis')
      }
      set onmessage(handler: (event: MessageEvent) => void) {
        super.onmessage = (event) => {
          const { step } = event.data as { step?: string }
          if (!this.#analysis || (step && step !== 'findings')) handler(event)
        }
      }
    }
  })
}

/** Sütun kartındaki bir ölçünün değeri. */
export function figure(page: Page, label: string) {
  return page
    .locator('.column-figures > div, .more-figures dl > div')
    .filter({ has: page.locator('dt', { hasText: new RegExp(`^${label}`) }) })
    .locator('dd')
}

/** Ekranın sağ altındaki geçici bildirim. */
export const toast = (page: Page) => page.locator('.toast-region:popover-open .toast')

/** "Diğer ölçüler" satırını açar. */
export async function openMoreFigures(page: Page) {
  await page.locator('.more-figures summary').click()
  await expect(page.locator('.more-figures')).toHaveAttribute('open', '')
}
