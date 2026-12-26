import { expect, it } from 'vitest'
import { parseCsv } from '../../engine/csv'
import { createI18n } from '../../i18n'
import { nameColumns } from './nameColumns'

const names = (header: string, language: 'tr' | 'en') =>
  nameColumns(parseCsv(`${header}\n1,2,3`, 'x', 'x.csv'), createI18n(language)).columns.map(
    ({ name }) => name,
  )

it('başlığı boş sütunlara dile göre, benzersiz bir ad verir', () => {
  expect(names('a,,', 'tr')).toEqual(['a', 'Sütun 2', 'Sütun 3'])
  expect(names('a,,', 'en')).toEqual(['a', 'Column 2', 'Column 3'])
  expect(names(',Sütun 1,b', 'tr')).toEqual(['Sütun 1 (2)', 'Sütun 1', 'b'])
})

it('bütün başlıklar doluysa veri setini olduğu gibi bırakır', () => {
  const dataset = parseCsv('a,b\n1,2', 'x', 'x.csv')
  expect(nameColumns(dataset, createI18n('tr'))).toBe(dataset)
})
