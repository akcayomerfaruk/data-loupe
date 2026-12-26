import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { licenses } from './licenses'

const dependenciesOf = (path: string) =>
  Object.keys(
    (JSON.parse(readFileSync(path, 'utf8')) as { dependencies?: Record<string, string> })
      .dependencies ?? {},
  )

it('dağıtılan bütün paketlerin lisansı var', () => {
  const needed = new Set(dependenciesOf('package.json'))
  // Set gezilirken eklenen paketler de gezilir.
  for (const name of needed)
    for (const inner of dependenciesOf(`node_modules/${name}/package.json`)) needed.add(inner)
  // Yalnızca sunucuda veya türlerde kullanılanlar pakete girmez.
  const names = licenses.map(({ name }) => name)
  expect(names).toEqual(
    expect.arrayContaining([...needed].filter((name) => !/^@types\//.test(name))),
  )
  for (const { name, purpose, text } of licenses) {
    expect(text, name).toMatch(/copyright/i)
    expect(purpose, name).toBeTruthy()
  }
})
