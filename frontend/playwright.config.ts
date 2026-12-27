import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4237'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : '40%',
  reporter: 'list',
  // GitHub'ın makinesi yavaştır, ekranın gelmesi daha uzun sürer.
  timeout: process.env.CI ? 60_000 : 30_000,
  expect: { timeout: process.env.CI ? 15_000 : 5_000 },
  // Arayüz dili cihazdan alınır. İngilizce, language.spec.ts içinde ayrıca denenir.
  use: {
    baseURL,
    locale: 'tr-TR',
    // Testler, daha önce örnek veriyi açmış kullanıcıyla başlar. İlk açılış welcome.spec.ts içindedir.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: baseURL,
          localStorage: [{ name: 'veri-atlasi.active.v1', value: 'demo-siparisler-v2' }],
        },
      ],
    },
  },
  webServer: {
    command:
      'npm run build -- --outDir .test-dist && npm run preview -- --outDir .test-dist --host 127.0.0.1 --port 4237 --strictPort --bypass-lock',
    url: baseURL,
    reuseExistingServer: false,
  },
})
