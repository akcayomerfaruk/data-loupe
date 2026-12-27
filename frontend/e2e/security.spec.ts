import { expect, test, type Page } from '@playwright/test'
import { button, chooseFile, section, upload } from './support'
import { crashView, views } from './views'

test('güvenlik kuralları her yanıtta gönderilir', async ({ request }) => {
  for (const path of ['/', '/datasets/demo/overview', '/privacy']) {
    const headers = (await request.get(path)).headers()
    const policy = headers['content-security-policy']
    expect(policy).toContain("default-src 'none'")
    expect(policy).toContain("script-src 'self';")
    expect(policy).not.toMatch(/unsafe|https?:|\*/)
    expect(headers['x-content-type-options']).toBe('nosniff')
    expect(headers['referrer-policy']).toBe('no-referrer')
  }
})

test('hiçbir ekran güvenlik kuralına takılmaz ve başka adrese bağlanmaz', async ({
  page,
  context,
  baseURL,
}) => {
  // Bütün ekranlar açılır.
  test.setTimeout(180_000)
  const problems: string[] = []
  const watch = (target: Page) => {
    target.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text())
    })
    target.on('pageerror', (error) => problems.push(error.message))
    target.on('request', (request) => {
      const url = request.url()
      if (!url.startsWith(baseURL!) && !url.startsWith('blob:' + baseURL!)) problems.push(url)
    })
  }
  const waiting = Object.entries(views)
  const openNext = async () => {
    for (let view = waiting.shift(); view; view = waiting.shift()) {
      const [name, open] = view
      const other = await context.newPage()
      // Orada hata bilerek çıkarılır.
      if (name !== crashView) watch(other)
      await open(other)
      await other.close()
    }
  }
  // Hepsi birden açılırsa yavaş makinede süre yetmez.
  await Promise.all([openNext(), openNext(), openNext(), openNext()])
  watch(page)
  await page.goto('/datasets/demo/report')
  const download = page.waitForEvent('download')
  await button(page, 'Raporu indir').click()
  await download
  expect(problems).toEqual([])
})

test('paylaşım kartının görseli tam adresle yazılıdır ve yayımlanır', async ({ page }) => {
  await page.goto('/')
  const content = (name: string) => page.locator(`meta[property="${name}"]`).getAttribute('content')
  const image = new URL((await content('og:image'))!)
  expect(image.origin + '/').toBe(await content('og:url'))
  const response = await page.request.get(image.pathname)
  expect(response.headers()['content-type']).toBe('image/png')
  // PNG ölçüsü dosyanın başında durur.
  const bytes = await response.body()
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)].map(String)).toEqual([
    await content('og:image:width'),
    await content('og:image:height'),
  ])
})

test('sayfaya sonradan eklenen betik çalışmaz', async ({ page }) => {
  await page.goto('/privacy')
  await expect(page.locator('.policy')).toBeVisible()
  const ran = await page.evaluate(async () => {
    const script = document.createElement('script')
    script.textContent = 'window.injected = true'
    document.body.append(script)
    const sent = await fetch('https://example.com/').then(
      () => true,
      () => false,
    )
    return { script: 'injected' in window, sent }
  })
  expect(ran).toEqual({ script: false, sent: false })
})

test('dosyadaki HTML metin olarak görünür', async ({ page }) => {
  await page.goto('/')
  const attack = '<img src=x onerror=alert(1)>'
  await upload(page, 'html.csv', `ad,grup\n${attack},a\n${attack},b\nc,a`)
  await expect(page.locator('.preview-frame')).toContainText(attack)
  await expect(page.locator('img')).toHaveCount(0)
  await section(page, 'Sütunlar').click()
  await expect(page.locator('#column-detail-title')).toBeVisible()
  await expect(page.locator('img')).toHaveCount(0)
})

test('gizlilik politikası ayarlardan açılır, geri dönülür ve doğrudan açılır', async ({ page }) => {
  await page.goto('/datasets')
  const link = page.getByRole('link', { name: 'Gizlilik politikası', exact: true })
  await link.click()
  await expect(page).toHaveURL('/privacy')
  await expect(page).toHaveTitle('Gizlilik politikası · Data Loupe')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await page.getByRole('link', { name: 'Dosyalar ve ayarlara dön' }).click()
  await expect(page).toHaveURL('/datasets')
  await page.goto('/privacy')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gizlilik politikası')
})

test('politikada yazandan başka kayıt tutulmaz', async ({ page, context }) => {
  await page.goto('/datasets')
  await chooseFile(page, 'kayit.csv', 'a,b\n1,2\n3,4')
  await expect(page).toHaveURL(/\/overview$/)
  await page.reload()
  await expect(page.locator('.preview-frame')).toBeVisible()
  const stored = await page.evaluate(async () => ({
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    databases: (await indexedDB.databases()).map(({ name }) => name),
  }))
  const known = ['active', 'language', 'theme'].map((name) => `veri-atlasi.${name}.v1`)
  expect(stored.local.filter((key) => !known.includes(key))).toEqual([])
  expect(stored.session).toEqual(['veri-atlasi.scroll.v1'])
  expect(stored.databases).toEqual(['veri-atlasi'])
  expect(await context.cookies()).toEqual([])
})
