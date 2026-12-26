import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

// Bağımlılık tek yönlüdür: app → pages → features → components → engine.
// Her katmanın kullanamayacağı klasörler:
const forbidden = {
  engine: ['app', 'pages', 'features', 'components', 'platform', 'storage', 'i18n', 'styles'],
  storage: ['app', 'pages', 'features', 'components', 'platform', 'i18n', 'styles'],
  platform: ['app', 'pages', 'features', 'components', 'storage', 'styles'],
  i18n: ['app', 'pages', 'features', 'components', 'platform', 'engine', 'styles'],
  components: ['app', 'pages', 'features', 'platform', 'storage'],
  features: ['app', 'pages'],
  pages: ['app'],
}
const features = ['datasets', 'overview', 'columns', 'findings', 'notes', 'report', 'settings']
const withoutReact = ['engine', 'storage', 'platform']

const imports = (folders, message) => ({
  regex: `^\\.{1,2}/(?:.*/)?(?:${folders.join('|')})(?:/|$)`,
  message,
})
const storageInternals = {
  regex: '^\\.{1,2}/(?:.*/)?storage/',
  message: 'Depolama yalnızca storage/index.ts üzerinden kullanılır.',
}
const react = {
  regex: '^(?:react|react-dom|react-router-dom|lucide-react)(?:/|$)',
  message: 'Bu katman React bilmez.',
}
const restrict = (patterns) => ({ 'no-restricted-imports': ['error', { patterns }] })

const layerRules = Object.entries(forbidden).map(([layer, folders]) => ({
  files: [`src/${layer}/**/*.{ts,tsx}`],
  rules: restrict([
    imports(folders, `${layer} katmanı bu klasörü kullanamaz.`),
    ...(layer === 'storage' ? [] : [storageInternals]),
    ...(withoutReact.includes(layer) ? [react] : []),
  ]),
}))
const featureRules = features.map((feature) => ({
  files: [`src/features/${feature}/**/*.{ts,tsx}`],
  rules: restrict([
    imports(forbidden.features, 'features katmanı bu klasörü kullanamaz.'),
    {
      // engine/findings.ts bir özellik değil, hesap dosyasıdır.
      regex: `^(?!(?:\\.\\./)+engine/)\\.{1,2}/(?:.*/)?(?:${features.filter((other) => other !== feature).join('|')})(?:/|$)`,
      message:
        'Bir özellik başka bir özelliğin dosyasını kullanamaz. Ortak parça components/ altına alınır.',
    },
    storageInternals,
  ]),
}))

const browserStorage = ['indexedDB', 'localStorage', 'sessionStorage']
const notStorage = 'Tarayıcı deposuna yalnızca storage/ katmanı erişir.'

export default defineConfig([
  globalIgnores(['dist', '.test-dist', 'test-results', 'playwright-report']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  { files: ['src/app/**/*.{ts,tsx}'], rules: restrict([storageInternals]) },
  ...layerRules,
  ...featureRules,
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/storage/**', '**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...browserStorage.map((name) => ({ name, message: notStorage })),
      ],
      'no-restricted-properties': [
        'error',
        ...browserStorage.map((property) => ({ object: 'window', property, message: notStorage })),
      ],
    },
  },
  {
    files: ['src/engine/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...[...browserStorage, 'window', 'document', 'navigator'].map((name) => ({
          name,
          message: 'Hesap katmanı tarayıcı arayüzünü ve deposunu bilmez.',
        })),
      ],
    },
  },
  {
    files: ['**/*.{js,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
    },
  },
])
