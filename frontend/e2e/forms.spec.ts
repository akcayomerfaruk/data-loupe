import { expect, test } from '@playwright/test'
import { button, choose, noteForm } from './support'

test('uyarı balonu alanın altında durur, formu itmez ve düğmeleri örtmez', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height })
    await page.goto('/datasets/demo/overview')
    await button(page, 'Not al').click()
    const field = noteForm(page, 'Yeni not').getByLabel('Not', { exact: true })
    const save = button(page, 'Kaydet')
    const before = await save.boundingBox()
    await save.click()

    const bubble = page.getByRole('alert')
    await expect(bubble).toHaveText('Bu alanı doldur.')
    await expect(field).toBeFocused()
    await expect(field).toHaveAttribute('aria-invalid', 'true')
    await expect(field).toHaveAccessibleDescription('Bu alanı doldur.')
    expect(await save.boundingBox()).toEqual(before)
    const [tip, box] = [(await bubble.boundingBox())!, (await field.boundingBox())!]
    expect(Math.abs(tip.x - box.x)).toBeLessThan(2)
    expect(tip.y - box.y - box.height).toBeGreaterThanOrEqual(0)
    expect(tip.y - box.y - box.height).toBeLessThan(12)
    // Açık pencerelerin üstündedir ama dokunuşu altındakine bırakır.
    expect(await bubble.evaluate((element) => element.matches(':popover-open'))).toBe(true)
    expect(
      await bubble.evaluate((element) => {
        const { left, top, width, height } = element.getBoundingClientRect()
        return element.contains(document.elementFromPoint(left + width / 2, top + height / 2))
      }),
    ).toBe(false)
  }
})

test('uyarı balonu yazınca veya başka yere dokununca silinerek kapanır', async ({ page }) => {
  await page.goto('/datasets/demo/overview')
  await button(page, 'Not al').click()
  const form = noteForm(page, 'Yeni not')
  const field = form.getByLabel('Not', { exact: true })
  const bubble = form.locator('.field-warning')
  const closings = [
    async () => {
      // Uyarı kapanırken yazılan ilk harf kaybolmaz.
      await field.press('a')
      await expect(field).toHaveValue('a')
    },
    () => form.getByRole('heading').click(),
    () => form.getByLabel('Başlık', { exact: true }).focus(),
  ]
  for (const close of closings) {
    await field.fill('')
    await button(page, 'Kaydet').click()
    await expect(bubble).toBeVisible()
    await expect(bubble).toHaveCSS('opacity', '1')
    await close()
    await expect(page.getByRole('alert')).toHaveCount(0)
    await expect(bubble).toBeHidden()
    await expect(field).not.toHaveAttribute('aria-invalid')
  }
})

test('filtrede yalnızca ilk eksik alan uyarır, dolunca uyarı kapanır', async ({ page }) => {
  await page.goto('/datasets/demo/overview')
  await button(page, 'Filtre ekle').click()
  await button(page, 'Koşul ekle').click()
  const alert = page.getByRole('alert')
  const condition = (position: number) =>
    page.getByRole('group', { name: `${position}. koşul` }).locator('[data-invalid]')
  await expect(alert).toHaveCount(0)
  await button(page, 'Filtreyi uygula').click()
  await expect(alert).toHaveText('Listeden bir değer seç.')
  await expect(condition(1)).toBeFocused()
  await expect(condition(2)).toHaveCount(0)

  // Klavyeyle seçim yapılınca da kapanır.
  await page.keyboard.press('Enter')
  await expect(alert).toHaveCount(0)
  await page.keyboard.press('Enter')
  await expect(page.locator('.picker-popover')).toHaveCount(0)
  await button(page, 'Filtreyi uygula').click()
  await expect(condition(2)).toBeFocused()
  await expect(condition(1)).toHaveCount(0)

  await button(page, '2. koşulu kaldır').click()
  await expect(alert).toHaveCount(0)
  await choose(page, /^Filtre sütunu:/, 'Müşteri Yaşı Sayısal')
  await button(page, 'Filtreyi uygula').click()
  await expect(alert).toHaveText('Bir sayı gir.')
  await expect(page.getByLabel('Değer', { exact: true })).toBeFocused()
})

test('sayfa numarası tarayıcının balonu yerine aynı uyarıyı gösterir', async ({ page }) => {
  await page.goto('/datasets/demo/overview')
  await button(page, 'Sayfaya git').click()
  const field = page.getByRole('spinbutton')
  const alert = page.getByRole('alert')
  await field.press('Enter')
  await expect(alert).toHaveText('Bu alanı doldur.')
  await field.fill('9999')
  await expect(alert).toHaveCount(0)
  await field.press('Enter')
  await expect(alert).toHaveText('1 ile 150 arasında bir sayı gir.')
  await expect(field).toHaveValue('9999')
  // Kutu kapanıp yeniden açılınca eski uyarı kalmaz.
  await page.keyboard.press('Escape')
  await expect(field).toBeHidden()
  await button(page, 'Sayfaya git').click()
  await expect(field).toHaveValue('')
  await expect(alert).toHaveCount(0)
  await field.fill('5')
  await field.press('Enter')
  await expect(page.locator('.preview-panel [aria-current=page]')).toHaveText('5')
})

test('zorunlu alanlarda yıldız vardır, not kutusu elle büyütülemez', async ({ page }) => {
  await page.goto('/datasets/demo/notes/new')
  const form = noteForm(page, 'Yeni not')
  const star = (name: string) =>
    form
      .locator('label', { hasText: name })
      .evaluate((label) => getComputedStyle(label, '::after').content.includes('*'))
  expect(await star('Not')).toBe(true)
  expect(await star('Başlık')).toBe(false)
  const field = form.getByLabel('Not', { exact: true })
  await expect(field).toHaveCSS('resize', 'none')
  await expect(field).toHaveAttribute('required')
})
