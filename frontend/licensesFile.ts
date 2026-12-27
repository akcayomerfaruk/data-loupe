import { readdirSync, readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

const fileName = 'licenses.txt'

/** Uygulamayla dağıtılan paketlerin lisans metinleri. Lisansı olmayan paket derlemeyi durdurur. */
function licensesText() {
  const dependenciesOf = (path: string) =>
    Object.keys(
      (JSON.parse(readFileSync(path, 'utf8')) as { dependencies?: Record<string, string> })
        .dependencies ?? {},
    )
  const names = new Set(dependenciesOf('package.json'))
  // Set gezilirken eklenen paketler de gezilir.
  for (const name of names)
    for (const inner of dependenciesOf(`node_modules/${name}/package.json`))
      // Tür paketleri tarayıcıya gitmez.
      if (!inner.startsWith('@types/')) names.add(inner)
  const texts = [...names].sort().map((name) => {
    const file = readdirSync(`node_modules/${name}`).find((entry) => /^licen[sc]e/i.test(entry))
    if (!file) throw new Error(`${name} paketinin lisans metni bulunamadı.`)
    const text = readFileSync(`node_modules/${name}/${file}`, 'utf8').replaceAll('\r\n', '\n')
    return `${name}\n\n${text.trim()}\n`
  })
  // Baştaki işaret, tarayıcının metni UTF-8 okumasını sağlar.
  return `\uFEFFOpen source licenses\n\n${texts.join(`\n${'-'.repeat(72)}\n\n`)}`
}

/** Lisansları sitenin köküne düz dosya olarak koyar. */
export function licensesFile(): Plugin {
  return {
    name: 'licenses-file',
    configureServer(server) {
      server.middlewares.use(`/${fileName}`, (_, response) => {
        response.setHeader('Content-Type', 'text/plain; charset=utf-8')
        response.end(licensesText())
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName, source: licensesText() })
    },
  }
}
