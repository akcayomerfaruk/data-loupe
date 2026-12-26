import { expect, test } from '@playwright/test'

test('sol listelerde seçili satır, üstündeki kutularla aynı hizadadır', async ({ page }) => {
  for (const [path, box, row] of [
    ['columns/9', '.search-field', '.column-indicator'],
    ['findings/missing', '.check-progress', '.list-row[aria-pressed="true"]'],
    ['notes/demo-note-comment', '.picker-button', '.note-card[data-active="true"]'],
  ] as const) {
    await page.goto(`/datasets/demo/${path}`)
    const panel = page.locator('.detail-layout > :first-child')
    await expect(panel.locator(row)).toBeVisible()
    await expect
      .poll(() =>
        panel.evaluate(
          (side, selectors) => {
            const edges = selectors.map((selector) => {
              const { left, right } = side.querySelector(selector)!.getBoundingClientRect()
              return [Math.round(left), Math.round(right)]
            })
            const { left, right } = side.getBoundingClientRect()
            // Kutular birbirine ve kartın iki kenarına göre eşittir.
            return {
              same: edges.every((edge) => edge.join() === edges[0].join()),
              even: Math.abs(edges[0][0] - left - (right - edges[0][1])) <= 1,
            }
          },
          [box, row, 'h2 + p, header, h2'] as string[],
        ),
      )
      .toEqual({ same: true, even: true })
  }
})

test('seçili satırın zemini yeni satıra kayar, bulgu kartı yumuşak değişir', async ({ page }) => {
  for (const reducedMotion of ['no-preference', 'reduce'] as const) {
    const moves = reducedMotion === 'no-preference'
    await page.emulateMedia({ reducedMotion })
    for (const [path, row] of [
      ['findings/missing', '.check-nav .list-row'],
      ['notes', '.note-open'],
    ]) {
      await page.goto(`/datasets/demo/${path}`)
      const pill = page.locator('.list-indicator')
      await expect(pill).toBeVisible()
      const last = page.locator(row).last()
      // Seçimden hemen sonra zemin yoldadır, ışınlanmaz.
      const slid = await last.evaluate(async (element: HTMLElement) => {
        const indicator = document.querySelector('.list-indicator')!
        // Tarayıcının ilk karesi bir saniyeyi aşabilir, kayma onun içinde kaybolmasın.
        for (let frame = 0; frame < 3; frame++) await new Promise(requestAnimationFrame)
        element.click()
        // Kayma kısa sürer, sayfanın içinde her karede bakılır.
        for (const start = performance.now(); performance.now() - start < 1000;) {
          if (indicator.getAnimations().length) return true
          await new Promise(requestAnimationFrame)
        }
        return false
      })
      expect(slid).toBe(moves)
      await expect
        .poll(async () => {
          const [a, b] = [
            await pill.boundingBox(),
            await last
              .locator(
                'xpath=ancestor-or-self::*[contains(@class,"list-row") or contains(@class,"note-card")][1]',
              )
              .boundingBox(),
          ]
          return Math.abs(a!.y - b!.y) + Math.abs(a!.height - b!.height) < 2
        })
        .toBe(true)
    }
    await page.goto('/datasets/demo/findings/missing')
    const next = page.getByRole('button', { name: 'Sonraki bulgu' })
    await expect(next).toBeVisible()
    const place = (await next.boundingBox())!.x
    await next.click()
    const card = page.locator('.finding-frame > *')
    await expect(card).toHaveAttribute('data-direction', 'next')
    await expect(card).toHaveCSS('animation-name', moves ? 'finding-enter' : 'none')
    // Seçici adlara göre dardır, bulgu değişince düğmeler yerinden oynamaz.
    expect((await next.boundingBox())!.x).toBe(place)
    const frame = (await page.locator('.finding-cards').boundingBox())!
    expect(place - frame.x).toBeLessThan(frame.width * 0.6)
  }
})
