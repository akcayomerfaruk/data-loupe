// 1, 5 ve 15 MB'lik dosyaların açılma süresini ve bellek kullanımını Chromium'da ölçer.
// Önce `npm run build`, sonra `npm run measure`. İsteğe bağlı: `npm run measure -- 4`
// arayüzün işlemcisini 4 kat yavaşlatır. Hesaplar worker'da yapıldığı için onlar yavaşlamaz,
// bu yüzden sonuç gerçek bir telefonun yerine geçmez (docs/testing.md).
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const slowdown = Number(process.argv[2] ?? 1)
const megabyte = 1024 * 1024
const repeats = 3

/** Aynı sayı dizisiyle her çalıştırmada aynı dosya. */
function sampleCsv(size) {
  let seed = 7
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const pick = (items) => items[Math.floor(random() * items.length)]
  const pad = (value) => String(value).padStart(2, '0')
  const lines = ['siparis_no,tarih,sehir,kategori,adet,fiyat,indirim,yorum']
  let length = lines[0].length + 1
  for (let row = 1; ; row++) {
    const day = `2025-${pad(1 + Math.floor(random() * 12))}-${pad(1 + Math.floor(random() * 28))}`
    const line = [
      `SP-${String(row).padStart(7, '0')}`,
      day,
      pick(['Ankara', 'Bursa', 'Adana', 'Mersin', 'Konya']),
      pick(['Giyim', 'Kitap', 'Oyuncak', 'Mutfak']),
      1 + Math.floor(random() * 9),
      (Math.exp(random() * 6) * 10).toFixed(2),
      pick([0, 5, 10, 20]),
      random() < 0.3 ? '' : pick(['hizli teslimat', 'paket hasarli', 'cok memnun kaldim']),
    ].join(',')
    if (length + line.length + 1 > size) return lines.join('\n') + '\n'
    lines.push(line)
    length += line.length + 1
  }
}

/** Sekmenin işletim sistemindeki en yüksek bellek kullanımı (MB). */
function peakMemory(pid) {
  if (process.platform === 'win32') {
    const command = `(Get-Process -Id ${pid}).PeakWorkingSet64`
    return Number(execFileSync('powershell', ['-NoProfile', '-Command', command])) / megabyte
  }
  if (process.platform !== 'linux') return NaN
  return Number(/VmHWM:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'))[1]) / 1024
}

const server = await preview({ root, preview: { host: '127.0.0.1', port: 4239, strictPort: true } })
const url = 'http://127.0.0.1:4239'
try {
  const results = []
  for (const size of [1, 5, 15]) {
    const csv = Buffer.from(sampleCsv(size * megabyte))
    const times = []
    const memory = []
    for (let run = 0; run < repeats; run++) {
      // Her ölçüm yeni tarayıcıda: önceki dosyanın belleği karışmaz.
      const browser = await chromium.launch()
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        locale: 'tr-TR',
      })
      const page = await context.newPage()
      const session = await context.newCDPSession(page)
      await session.send('Emulation.setCPUThrottlingRate', { rate: slowdown })
      await page.goto(`${url}/welcome`)
      // 15 MB'lik dosyayı Playwright'tan geçirme süresi ölçüme girmesin.
      await page.evaluate(() => {
        document
          .querySelector('input[type=file]')
          .addEventListener('change', () => (window.started = performance.now()), true)
        new MutationObserver((_, observer) => {
          if (!document.querySelector('.preview-frame tbody tr')) return
          observer.disconnect()
          requestAnimationFrame(() => setTimeout(() => (window.finished = performance.now())))
        }).observe(document.body, { childList: true, subtree: true })
      })
      await page
        .locator('input[type=file]')
        .setInputFiles({ name: `${size}mb.csv`, mimeType: 'text/csv', buffer: csv })
      await page.waitForFunction(() => window.finished, null, { timeout: 120_000 })
      times.push(await page.evaluate(() => window.finished - window.started))
      const system = await browser.newBrowserCDPSession()
      const { processInfo } = await system.send('SystemInfo.getProcessInfo')
      const peaks = processInfo
        .filter(({ type }) => type === 'renderer')
        .map(({ id }) => peakMemory(id))
      memory.push(Math.max(...peaks))
      await browser.close()
    }
    const middle = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)]
    results.push({
      dosya: `${size} MB`,
      satır: csv.toString().split('\n').length - 2,
      'açılma (sn)': (middle(times) / 1000).toFixed(2),
      'en yüksek bellek (MB)': Math.round(middle(memory)),
    })
  }
  console.log(`İşlemci yavaşlatma: ${slowdown}x, ${repeats} ölçümün ortancası`)
  console.table(results)
} finally {
  await new Promise((resolve) => server.httpServer.close(resolve))
}
