import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { views } from './views'

// Yazı kontrastı iki temada appearance.spec.ts içinde denetlenir.
test.describe('etiketler, roller ve başlık düzeni', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })
  for (const [name, open] of Object.entries(views)) {
    test(`${name}: erişilebilirlik kuralları geçiyor`, async ({ page }) => {
      await open(page)
      const { violations } = await new AxeBuilder({ page })
        .disableRules(['color-contrast'])
        .analyze()
      expect(
        violations.flatMap(({ id, nodes }) =>
          nodes.map(
            ({ target, failureSummary }) => `${id} · ${target.join(' ')} · ${failureSummary}`,
          ),
        ),
      ).toEqual([])
    })
  }
})

test.describe('hareketi azalt', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })
  for (const [name, open] of Object.entries(views)) {
    test(`${name}: hiçbir şey hareket etmez`, async ({ page }) => {
      await page.addInitScript(() => {
        const moving: string[] = []
        Object.assign(window, { moving })
        const describe = (target: EventTarget | null) => (target as Element).className || 'belge'
        const seconds = (value: string) => Math.max(...value.split(',').map(parseFloat))
        document.addEventListener(
          'animationstart',
          (event) => {
            const style = getComputedStyle(event.target as Element, event.pseudoElement)
            if (seconds(style.animationDuration) > 0.01)
              moving.push(`${event.animationName} · ${describe(event.target)}`)
          },
          true,
        )
        document.addEventListener(
          'transitionrun',
          (event) => {
            // Renk değişimi hareket değildir.
            if (
              /^(transform|translate|scale|rotate|width|height|top|left|right|bottom)$/.test(
                event.propertyName,
              )
            )
              moving.push(`${event.propertyName} · ${describe(event.target)}`)
          },
          true,
        )
        const animate = Element.prototype.animate
        Element.prototype.animate = function (...options) {
          moving.push(`animate · ${describe(this)}`)
          return animate.apply(this, options)
        }
      })
      await open(page)
      expect(await page.evaluate(() => (window as unknown as { moving: string[] }).moving)).toEqual(
        [],
      )
    })
  }
})

test.describe('büyük yazı', () => {
  test.use({ viewport: { width: 360, height: 740 }, contextOptions: { reducedMotion: 'reduce' } })
  for (const [name, open] of Object.entries(views)) {
    test(`${name}: iki kat büyük yazıda sayfa taşmaz, düğme yazıları kesilmez`, async ({
      page,
    }) => {
      // Tarayıcının "yazı boyutu" ayarı kök ölçüyü değiştirir.
      await page.addInitScript(() => {
        new MutationObserver((_, observer) => {
          if (!document.documentElement) return
          document.documentElement.style.fontSize = '32px'
          observer.disconnect()
        }).observe(document, { childList: true, subtree: true })
      })
      await open(page)
      const result = await page.evaluate(() => {
        const scope = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document
        return {
          font: getComputedStyle(document.documentElement).fontSize,
          width: document.documentElement.scrollWidth,
          clipped: [...scope.querySelectorAll<HTMLElement>('button, a[href], summary, h1, h2, h3')]
            .filter(
              (item) =>
                !item.matches('.skip-link, .sr-only, .bar-cell') && !item.closest('[inert]'),
            )
            .filter((item) => item.clientWidth && item.scrollWidth > item.clientWidth + 1)
            .map((item) => `${item.className} · ${item.textContent}`),
        }
      })
      expect(result).toEqual({ font: '32px', width: 360, clipped: [] })
    })
  }
})

for (const [size, viewport] of Object.entries({
  masaüstü: { width: 1280, height: 800 },
  telefon: { width: 360, height: 740 },
})) {
  test.describe(`yalnızca klavye, ${size}`, () => {
    test.use({ viewport, contextOptions: { reducedMotion: 'reduce' } })
    const screens = ['Genel bakış', 'Sayısal sütun', 'Kontrol: missing', 'Kontrol: outlier']
      .concat(
        'Notlar',
        'Not formu ve hatası',
        'Rapor',
        'Açılış',
        'Dosyalar ve silme sorusu',
        'Okunan not',
        'Not penceresi',
      )
      .concat('Gizlilik politikası', 'Görünen sütunlar', 'Filtre ve takvim')
    for (const name of screens) {
      test(`${name}: her düğmeye ulaşılır, odak görünür ve örtülmez`, async ({ page }) => {
        test.setTimeout(60_000)
        await views[name](page)
        // Açık takvim odağı kendi içinde tutar, önce kapatılır.
        if (await page.locator('.calendar-popup').isVisible()) await page.keyboard.press('Escape')
        const seen = new Set<number>()
        const missed = new Set<string>()
        const problems = new Set<string>()
        const describe = () =>
          page.evaluate(() => {
            const item = document.activeElement as HTMLElement
            if (!item || item === document.body) return null
            const label = `${item.tagName} ${item.className} · ${item.ariaLabel ?? item.textContent}`
            item.dataset.reached ??= String(document.querySelectorAll('[data-reached]').length)
            const target = item.matches('input')
              ? (item.closest<HTMLElement>('label, .search-field, .date-field') ?? item)
              : item
            const box = target.getBoundingClientRect()
            const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
            const onTop = document.elementFromPoint(x, y)
            const ringed = [item, target].some((element) =>
              [null, '::after'].some((part) => {
                const style = getComputedStyle(element, part)
                return style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2
              }),
            )
            return {
              label,
              order: Number(item.dataset.reached),
              ringed,
              covered: !onTop || !(target.contains(onTop) || onTop.contains(target)),
            }
          })
        for (let step = 0; step < 400; step++) {
          await page.keyboard.press('Tab')
          const focus = await describe()
          // Sayfanın sonunda odak tarayıcıya geçer, sonraki Tab baştan başlar.
          if (!focus) continue
          if (seen.has(focus.order)) break
          seen.add(focus.order)
          if (!focus.ringed) problems.add(`odak görünmüyor: ${focus.label}`)
          if (focus.covered) problems.add(`örtülü: ${focus.label}`)
        }
        for (const label of await page.evaluate(() =>
          [
            ...(
              [...document.querySelectorAll('dialog[open]')].at(-1) ?? document
            ).querySelectorAll<HTMLElement>('button, a[href], input, select, textarea, summary'),
          ]
            .filter((item) => item.checkVisibility({ visibilityProperty: true }))
            .filter(
              (item) =>
                !item.dataset.reached &&
                !item.matches(':disabled, [tabindex="-1"], [type="file"]') &&
                !item.closest('[inert]') &&
                // Radyo grubunda Tab yalnızca seçili olana gider, öbürlerine oklarla geçilir.
                !(item.matches('[type="radio"]') && !(item as HTMLInputElement).checked),
            )
            .map(
              (item) => `${item.tagName} ${item.className} · ${item.ariaLabel ?? item.textContent}`,
            ),
        ))
          missed.add(label)
        expect({ missed: [...missed], problems: [...problems] }).toEqual({
          missed: [],
          problems: [],
        })
      })
    }
  })
}
