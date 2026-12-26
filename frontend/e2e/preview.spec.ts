import { expect, test } from '@playwright/test'
import { button, choose, upload } from './support'
import { parseCsv } from '../src/engine/csv'
import { getMatches, newRule } from '../src/engine/filters'

test('inclusive dates and decimals, category exclusions and missing values', () => {
  const data = parseCsv(
    'tarih;tutar;grup\n01.01.2025;2,5;A\n02.01.2025;3,5;B\n03.01.2025;4;C\n04.01.2025;;A',
    'f',
    'f.csv',
  )
  const dates = {
    ...newRule(data),
    operator: 'between' as const,
    value: '2025-01-02',
    end: '2025-01-03',
  }
  const amounts = { ...newRule(data, 1), operator: 'between' as const, value: '2,5', end: '3,5' }
  expect(getMatches(data, { mode: 'all', rules: [dates, amounts] })).toEqual([1])
  expect(getMatches(data, { mode: 'any', rules: [dates, amounts] })).toEqual([0, 1, 2])
  expect(
    getMatches(data, {
      mode: 'all',
      rules: [
        { ...newRule(data, 2), operator: 'noneOf', values: ['B', 'C'] },
        { ...newRule(data, 1), operator: 'present' },
      ],
    }),
  ).toEqual([0])
})

test('column selection is staged and can be narrowed by type', async ({ page }) => {
  await page.goto('/')
  await upload(page, 'kolon.csv')
  const panel = page.locator('.preview-panel')
  const open = panel.getByRole('button', { name: 'Sütunlar', exact: true })
  await open.click()
  await button(page, 'Seçimi kaldır').click()
  await expect(button(page, 'Uygula')).toBeDisabled()
  await button(page, 'Vazgeç').click()
  await expect(panel.locator('thead th')).toHaveCount(4)
  await open.click()
  await button(page, 'Seçimi kaldır').click()
  await choose(page, /^Sütun türü:/, 'Sayısal')
  await button(page, 'Eşleşenleri seç').click()
  await button(page, 'Uygula').click()
  await expect(panel.locator('thead th')).toHaveCount(3)
  await expect(panel.locator('thead')).not.toContainText('grup')
})

test('multi-value and numeric filters support both modes and individual removal', async ({
  page,
}) => {
  await page.goto('/')
  await upload(page, 'gruplar.csv', 'grup,tutar\nA,1\nB,2\nC,3\nA,4\nB,5\nC,6')
  await button(page, 'Filtre ekle').click()
  await choose(page, /^Koşul:/, 'Seçilenlerden biri')
  await choose(page, /^Filtre değeri:/, 'A')
  await choose(page, /^Filtre değeri:/, 'B')
  await button(page, 'Koşul ekle').click()
  const second = page.locator('.condition').nth(1)
  await second.getByRole('button', { name: /^Filtre sütunu:/ }).click()
  await page.getByRole('option', { name: 'tutar Sayısal' }).click()
  await second.getByRole('button', { name: /^Koşul:/ }).click()
  await page.getByRole('option', { name: 'Büyüktür' }).click()
  await second.getByLabel('Değer', { exact: true }).fill('3')
  await expect(page.getByText('2 kayıt kalır')).toBeVisible()
  await page.getByLabel('Biri yetsin').check()
  await expect(page.getByText('5 kayıt kalır')).toBeVisible()
  await button(page, 'Filtreyi uygula').click()
  const rows = page.locator('.preview-panel tbody tr')
  await expect(rows).toHaveCount(5)
  await page.locator('.preview-filter-summary .filter-pill').first().click()
  await expect(rows).toHaveCount(3)
  await button(page, 'Önizleme filtresini kaldır').click()
  await expect(rows).toHaveCount(6)
})

test('date range shows labels, a Turkish calendar and actionable validation', async ({ page }) => {
  await page.goto('/')
  await upload(page, 'tarihler.csv', 'tarih,kod\n2024-02-28,A\n2024-02-29,B\n2024-03-01,C')
  await button(page, 'Filtre ekle').click()
  await choose(page, /^Koşul:/, 'Tarih aralığında')
  await button(page, 'Filtreyi uygula').click()
  const error = page.getByRole('alert')
  await expect(error).toContainText('başlangıç tarihi')
  await button(page, 'Başlangıç tarihi için takvimi aç').click()
  const popup = page.locator('.calendar-popup')
  await expect(popup).toBeVisible()
  await expect(page.locator('dialog[open]')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(popup).toBeHidden()
  await expect(page.locator('.filter-dialog')).toBeVisible()
  await button(page, 'Başlangıç tarihi için takvimi aç').click()
  await button(page, '29 Şubat 2024 Perşembe, 1 kayıt').click()
  await button(page, 'Bitiş tarihi için takvimi aç').click()
  await expect(button(page, '28 Şubat 2024 Çarşamba, 1 kayıt')).toBeDisabled()
  await page.locator('.filter-dialog h2').click()
  await expect(popup).toBeHidden()
  await expect(page.getByLabel('Başlangıç tarihi', { exact: true })).toHaveValue('29.02.2024')
  const end = page.getByLabel('Bitiş tarihi', { exact: true })
  await end.fill('28.02.2024')
  await button(page, 'Filtreyi uygula').click()
  await expect(error).toContainText('önce olamaz')
  // Uyarı, hatalı olan ikinci kutuya bağlıdır.
  await expect(end).toHaveAccessibleDescription('Bitiş tarihi başlangıçtan önce olamaz.')
  await expect(end).toBeFocused()
  await end.fill('01.03.2024')
  await expect(error).toHaveCount(0)
  await button(page, 'Filtreyi uygula').click()
  await expect(page.locator('.preview-panel tbody tr')).toHaveCount(2)
})

test('görünen sütunlarda hazır seçenekler tek dokunuşla uygulanır', async ({ page }) => {
  await page.goto('/')
  const open = page.locator('.preview-controls').getByRole('button', { name: /^Sütunlar/ })
  await open.click()
  await button(page, 'Yalnızca sayısal').click()
  await expect(button(page, 'Yalnızca sayısal')).toHaveAttribute('aria-pressed', 'true')
  await button(page, 'Boşları gizle').click()
  await expect(page.getByText('18 / 19 sütun seçili')).toBeVisible()
  await button(page, 'Uygula').click()
  await expect(open).toHaveText('Sütunlar (18/19)')
  await expect(page.getByRole('columnheader', { name: /^Kupon Kodu/ })).toHaveCount(0)
})
