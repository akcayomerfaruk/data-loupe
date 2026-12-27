import { expect, test, type Locator, type Page } from '@playwright/test'
import {
  button,
  createNote,
  deletionQuestion,
  noteForm,
  openDatasets,
  section,
  toast,
  upload,
} from './support'

test('all dialogs restore keyboard focus, including nested confirmation', async ({ page }) => {
  await page.goto('/')
  await upload(page, 'pencere.csv')
  const tableColumns = page
    .locator('.preview-panel')
    .getByRole('button', { name: 'Sütunlar', exact: true })
  const openers = [
    [button(page, 'Filtre ekle'), 'Önizleme filtresi'],
    [tableColumns, 'Görünen sütunlar'],
  ] as const
  for (const [opener, name] of openers) {
    await opener.press('Enter')
    const dialog = page.getByRole('dialog', { name, exact: true })
    await expect(dialog).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Paneli kapat' })).toBeEnabled()
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(opener).toBeFocused()
  }

  await createNote(page, 'Veri seti silme testi', 'Silmeden önce kaydetme bildirimi görünmeli.')
  await openDatasets(page)
  const trash = button(page, 'pencere.csv dosyasını sil')
  await trash.press('Enter')
  const question = deletionQuestion(page)
  await expect(question.getByRole('button', { name: 'Vazgeç' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(question).toHaveCount(0)
  await expect(trash).toBeFocused()
  await trash.press('Enter')
  const notice = toast(page)
  await expectActiveToast(notice, 'Not kaydedildi')
  await question.getByRole('button', { name: 'Sil', exact: true }).click()
  await expect(question).toHaveCount(0)
  // Açan düğme dosyayla birlikte gitti, odak sayfanın başlığına döner.
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(page.getByRole('status').filter({ hasText: 'Dosya silindi' })).toBeAttached()
  await expect(notice).toHaveCount(1)
  await expect(notice).toHaveText('Dosya silindi')
  await expect
    .poll(() =>
      notice.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        const middle = document.documentElement.clientWidth / 2
        // Üst menünün altında, ortadadır.
        return height > 0 && y > 40 && y < 160 && Math.abs(x + width / 2 - middle) < 20
      }),
    )
    .toBe(true)
  const animation = await notice.evaluateHandle((element) => element.getAnimations()[0])
  await expect
    .poll(() => animation.evaluate((running) => Number(running.currentTime)))
    .toBeGreaterThan(500)
  await animation.dispose()
  await expectToastToContinueAcrossSection(page, notice, 'Sütunlar')
})

test('dirty notes warn before reload and stay open when leaving is canceled', async ({ page }) => {
  await page.goto('/')
  await button(page, 'Not al').click()
  const editor = noteForm(page, 'Yeni not')
  const field = editor.getByLabel('Not', { exact: true })
  await field.fill('Kaydedilmemiş içerik')

  const [warning] = await Promise.all([
    page.waitForEvent('dialog', { timeout: 5000 }),
    page.evaluate(() => {
      window.setTimeout(() => window.location.reload(), 0)
    }),
  ])
  expect(warning.type()).toBe('beforeunload')
  await warning.dismiss()
  await expect(field).toHaveValue('Kaydedilmemiş içerik')

  await editor.getByRole('button', { name: 'Vazgeç' }).click()
  const confirmation = page.getByRole('dialog', { name: 'Notun kaydedilmedi' })
  await expect(confirmation).toBeVisible()
  await expect
    .poll(() =>
      confirmation.evaluate((element) => {
        const { x, y, width, height } = element.getBoundingClientRect()
        return (
          Math.abs(x + width / 2 - innerWidth / 2) < 2 &&
          Math.abs(y + height / 2 - innerHeight / 2) < 2
        )
      }),
    )
    .toBe(true)
  await confirmation.getByRole('button', { name: 'Geri dön' }).click()
  await expect(confirmation).toBeHidden()
  await expect(field).toHaveValue('Kaydedilmemiş içerik')
  await editor.getByRole('button', { name: 'Vazgeç' }).click()
  await confirmation.getByRole('button', { name: 'Kaydetmeden çık' }).click()
  await expect(editor).toBeHidden()
  await expect(button(page, 'Not al')).toBeFocused()
  await page.reload()
  await expect(button(page, 'Not al')).toBeEnabled()
})

test('a select box stays below its trigger inside an animated dialog on a narrow screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 430 })
  await page.goto('/')
  await button(page, 'Filtre ekle').click()
  const editor = page.getByRole('dialog', { name: 'Önizleme filtresi' })
  const scope = editor.getByRole('button', { name: /^Filtre sütunu:/ })
  await scope.press('Enter')
  await expect(editor.getByRole('listbox')).toBeVisible()
  await expect
    .poll(() =>
      scope.evaluate((trigger) => {
        const menu = trigger.parentElement?.querySelector('.picker-popover:popover-open')
        if (!menu) return false
        const anchor = trigger.getBoundingClientRect()
        const bounds = menu.getBoundingClientRect()
        return Math.abs(bounds.top - anchor.bottom - 6) < 1 && bounds.bottom <= innerHeight
      }),
    )
    .toBe(true)

  await page.keyboard.press('Escape')
  await expect(editor).toBeVisible()
  await expect(scope).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(editor).toBeHidden()
})

test('switching sections does not restart the note save notification', async ({ page }) => {
  await page.goto('/')
  await createNote(page, 'Bildirim testi', 'Sekme değişince animasyon devam etmeli.')
  const notice = toast(page)
  await expect(notice).toHaveText('Not kaydedildi')
  await expectToastToContinueAcrossSection(page, notice, 'Sütunlar')
})

test('reduced motion shows the success notification without animation for three seconds', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') })
  await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'))
  await page.goto('/')
  await createNote(page, 'Azaltılmış hareket', 'Bildirim animasyonsuz görünmeli.')

  const notice = toast(page)
  await expect(notice).toHaveText('Not kaydedildi')
  await expect(notice).toBeVisible()
  expect(await notice.evaluate((element) => element.getAnimations({ subtree: true }).length)).toBe(
    0,
  )

  await page.clock.runFor(2999)
  await expect(notice).toBeVisible()
  await page.clock.runFor(1)
  await expect(notice).toHaveCount(0)
})

async function expectActiveToast(notice: Locator, message: string) {
  await expect(notice).toHaveText(message)
  // Let the old timer advance enough to detect a replacement that closes early.
  await expect
    .poll(() => notice.evaluate((element) => Number(element.getAnimations()[0]?.currentTime)))
    .toBeGreaterThan(800)
  await expect(notice).toBeVisible()
}

async function expectToastToContinueAcrossSection(
  page: Page,
  notice: Locator,
  nextSection: string,
) {
  await expect(notice).toBeVisible()
  const animations = await notice.evaluateHandle((element) =>
    element.getAnimations({ subtree: true }),
  )
  await expect
    .poll(() =>
      animations.evaluate((running) =>
        running.some(
          (animation) => animation.playState === 'running' && Number(animation.currentTime) > 500,
        ),
      ),
    )
    .toBe(true)
  const elapsed = await animations.evaluate((running) =>
    running.map((animation) => Number(animation.currentTime)),
  )
  const lifetime = await notice.evaluateHandle((element) => {
    const start = element.getAnimations()[0]?.startTime
    const region = element.parentElement
    if (typeof start !== 'number' || !region) throw new Error('Toast animation has not started')

    // Measure from the original animation start, even when the panel has already closed.
    const dismissedAfter = new Promise<number | null>((resolve) => {
      const observer = new MutationObserver(() => {
        if (region.contains(element)) return
        observer.disconnect()
        window.clearTimeout(deadline)
        resolve(performance.now() - start)
      })
      const deadline = window.setTimeout(
        () => {
          observer.disconnect()
          resolve(null)
        },
        Math.max(0, start + 3250 - performance.now()),
      )
      observer.observe(region, { childList: true })
    })
    return { dismissedAfter }
  })

  await section(page, nextSection).click()
  await expect(
    page.getByRole('heading', { name: nextSection, exact: true, level: 1 }),
  ).toBeVisible()
  await expect(notice).toBeVisible()
  // Bildirim kısa ömürlüdür: iki koşul aynı anda ölçülmezse arada kapanabilir.
  expect(
    await notice.evaluate(
      (element, { running, before }) => {
        const current = element.getAnimations({ subtree: true })
        return {
          same:
            current.length === running.length &&
            running.every((animation) => current.includes(animation)),
          continued: running.every(
            (animation, index) => Number(animation.currentTime) >= before[index],
          ),
        }
      },
      { running: animations, before: elapsed },
    ),
  ).toEqual({ same: true, continued: true })
  const dismissedAfter = await lifetime.evaluate((measurement) => measurement.dismissedAfter)
  expect(dismissedAfter, 'Toast must disappear on its original schedule').not.toBeNull()
  expect(dismissedAfter).toBeGreaterThanOrEqual(2800)
  expect(dismissedAfter).toBeLessThanOrEqual(3250)
  await expect(notice).toBeHidden()
  await lifetime.dispose()
  await animations.dispose()
}
