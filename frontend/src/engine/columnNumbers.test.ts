import { expect, it } from 'vitest'
import { columnNumbers } from './columnNumbers'
import { parseCsv } from './csv'

const data = parseCsv('a;b;c;d;e\n10;1;1;1;1\n;2;2;2;2\nyok;3;3;3;3\n -2,5 ;4;4;4;4', 'n', 'n.csv')

it('sayıları satırların sırasıyla ve küçükten büyüğe verir', () => {
  const { byRow, sorted } = columnNumbers(data, 0)
  expect([...byRow]).toEqual([10, NaN, NaN, -2.5])
  expect(sorted).toEqual([-2.5, 10])
})

it('son kullanılan sütunları saklar, türü değişen veri setinde de geçerlidir', () => {
  const first = columnNumbers(data, 0)
  columnNumbers(data, 1)
  columnNumbers(data, 2)
  expect(columnNumbers({ ...data }, 0)).toBe(first)
  for (const column of [1, 2, 3]) columnNumbers(data, column)
  expect(columnNumbers(data, 0)).not.toBe(first)
})
