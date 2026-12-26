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
