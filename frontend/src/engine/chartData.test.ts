import { expect, it } from 'vitest'
import { compareFrequency, frequencies } from './chartData'
import { parseCsv } from './csv'

it.each([
  ['ondalık nokta ve eksi', ['10.5', '9', '-3.2', '10', '100', '-30', '9.75', '10']],
  ['ondalık virgül', ['10,5', '9', '3,2', '1.000', '10', '100', '10,5']],
  ['virgül ve eksi', ['10,5', '-9', '3,2', '-10', '-1,5', '1-5', '1,5']],
  ['kod', ['S-1001', 'S-101', 'SA 1', 'S.1', 'IB', 'ZA', 'S-101']],
  ['metin', ['ılık', 'İzmir', 'çam', 'Çam', 'cam', 'I', 'i', 'şal', 'sal']],
])('%s: etiketler alfabe sırasıyla dizilir', (_, values) => {
  const rows = values.map((value) => `${value};x`)
  const items = frequencies(parseCsv(['a;b', ...rows].join('\n'), 'f', 'f.csv'), 0)
  expect(items).toEqual([...items].reverse().sort(compareFrequency))
  expect(items.reduce((sum, { count }) => sum + count, 0)).toBe(values.length)
})
