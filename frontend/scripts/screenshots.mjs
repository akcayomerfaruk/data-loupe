import { spawn, spawnSync } from 'node:child_process'
import { mkdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = path.join(root, '..', 'docs', 'screenshots')
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js')
const host = '127.0.0.1'
const port = 4238
const url = `http://${host}:${port}`

async function waitForServer(targetUrl, timeoutMs = 20000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const response = await fetch(targetUrl)
      if (response.ok) return
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  throw new Error(`Önizleme sunucusu zamanında başlatılamadı: ${targetUrl}`)
}

function stopServer(child) {
  if (!child || child.exitCode !== null) return
  if (process.platform === 'win32' && child.pid) {
    spawnSync('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore' })
  } else {
    child.kill('SIGTERM')
  }
}

/** Site bağlantısı paylaşılınca görünen kapak: solda ad ve cümle, sağda uygulamanın kendisi. */
async function saveCover(browser, screenshot) {
  const font = await readFile(
    path.join(
      root,
      'node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2',
    ),
  )
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
  await page.setContent(`
    <style>
      @font-face {
        font-family: Manrope;
        font-weight: 200 800;
        src: url(data:font/woff2;base64,${font.toString('base64')});
      }
      body { position: relative; height: 630px; margin: 0; overflow: hidden; background: #204c38; color: #fff; font-family: Manrope; }
      .name { position: absolute; top: 64px; left: 64px; display: flex; align-items: center; gap: 16px; font-size: 34px; font-weight: 750; }
      .name span { display: grid; place-items: center; width: 64px; height: 64px; border-radius: 17px; background: #d6e8da; color: #22634c; }
      h1 { position: absolute; top: 226px; left: 64px; width: 440px; margin: 0; font-size: 60px; font-weight: 750; line-height: 1.12; letter-spacing: -0.03em; }
      p { position: absolute; top: 390px; left: 64px; width: 400px; margin: 0; color: #cfe3d7; font-size: 27px; font-weight: 500; line-height: 1.45; }
      img { position: absolute; top: 88px; left: 548px; width: 1010px; border-radius: 22px; box-shadow: 0 24px 70px #0006; }
    </style>
    <div class="name">
      <span><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round">
        <circle cx="10.5" cy="10.5" r="8.4" />
        <path d="M16.6 16.6 21.6 21.6M7.2 13.8v-2.4M10.5 13.8V6.8M13.8 13.8V9.4" />
      </svg></span>
      Data Loupe
    </div>
    <h1>See what is in your data</h1>
    <p>CSV and Excel files, explored in your browser. Nothing is uploaded.</p>
    <img src="data:image/png;base64,${screenshot.toString('base64')}" />`)
  await page.evaluate(() => document.fonts.ready)
  await page.locator('img').evaluate((image) => image.decode())
  await page.screenshot({ path: path.join(root, 'public', 'cover.png') })
  await page.close()
}

async function main() {
  const build = spawnSync(process.execPath, [viteBin, 'build'], {
    cwd: root,
    stdio: 'inherit',
  })
  if (build.status !== 0) {
    process.exit(build.status ?? 1)
  }

  await mkdir(outDir, { recursive: true })

  const server = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', host, '--port', String(port), '--strictPort'],
    {
      cwd: root,
      stdio: 'ignore',
    },
  )

  let browser
  try {
    await waitForServer(url)
    browser = await chromium.launch()
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: 'en-US',
    })
    const page = await context.newPage()
    const nav = (name) => page.getByRole('navigation').getByRole('link', { name, exact: true })

    await page.goto(`${url}/datasets/demo/overview`, { waitUntil: 'networkidle' })
    await page.locator('.active-file').getByText('e_ticaret_2025.csv').waitFor()
    await page.evaluate(() => document.fonts.ready)

    const shoot = async (name) => {
      await page.mouse.move(0, 0)
      await page.evaluate(() => window.scrollTo(0, 0))
      // Giriş animasyonları bitsin.
      await page.waitForTimeout(600)
      await page.screenshot({ path: path.join(outDir, name) })
    }
    await page.locator('.preview-frame tbody tr').first().waitFor()
    await shoot('01-overview.png')

    await nav('Columns').click()
    await page.getByRole('button', { name: 'Birim Fiyat Numeric', exact: true }).click()
    await page.locator('.grouped-boxes').waitFor()
    await shoot('02-columns.png')

    await page.goto(`${url}/datasets/demo/findings/missing`)
    await page.locator('.finding-advice').first().waitFor()
    await shoot('03-findings.png')

    await nav('Notes').click()
    await page.locator('.note-card').first().waitFor()
    await shoot('04-notes.png')

    await page.goto(`${url}/datasets/demo/report`)
    await page.locator('.report-paper h5').first().waitFor()
    await shoot('05-report.png')

    await saveCover(browser, await readFile(path.join(outDir, '01-overview.png')))

    console.log('Ekran görüntüleri kaydedildi:', outDir)
  } finally {
    if (browser) await browser.close()
    stopServer(server)
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
