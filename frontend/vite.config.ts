import { readFileSync } from 'node:fs'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { licensesFile } from './licensesFile.ts'
import packageJson from './package.json' with { type: 'json' }

/** `_headers` içinde bütün adreslere verilen kurallar. Önizlemede de geçerlidir ki testler onlarla çalışsın. */
const [, everywhere] = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8').split(
  /^\/.*\n/m,
)
const headers = Object.fromEntries(
  [...everywhere.matchAll(/^ +([\w-]+): (.+)$/gm)].map(([, name, value]) => [name, value.trim()]),
)

export default defineConfig({
  base: '/',
  server: { host: 'localhost' },
  preview: { headers },
  plugins: [react(), licensesFile()],
  define: { __APP_VERSION__: JSON.stringify(packageJson.version) },
  build: {
    // Küçük yazı tipleri CSS'in içine gömülmez, güvenlik kuralı yalnızca dosyalara izin verir.
    assetsInlineLimit: 0,
    rolldownOptions: {
      // jsPDF bunları yalnızca HTML ve SVG çevirirken yükler. Rapor kullanmaz, pakete girmezler.
      external: ['html2canvas', 'dompurify', 'canvg'],
    },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/test/setup.ts'],
  },
})
