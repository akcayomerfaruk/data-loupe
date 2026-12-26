// Örnek veri setini CSV olarak yazar. reference-statistics.py bu çıktıyı okur.
import Papa from 'papaparse'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, logLevel: 'error' })
try {
  const { demo } = await server.ssrLoadModule('/src/engine/demo.ts')
  process.stdout.write(Papa.unparse([demo.columns.map(({ name }) => name), ...demo.rows]))
} finally {
  await server.close()
}
