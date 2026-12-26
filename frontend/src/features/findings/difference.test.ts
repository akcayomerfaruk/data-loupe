import { expect, it } from 'vitest'
import { markDifference } from './difference'

const marked = (value: string, usual: string) =>
  markDifference(value, usual)
    .map(({ text, different }) => (different ? `[${text}]` : text))
    .join('')

it('yaygın yazımdan ayrılan harfleri işaretler', () => {
  expect(marked('OYUNCAK', 'Oyuncak')).toBe('O[YUNCAK]')
  expect(marked('Izmir', 'İzmir')).toBe('[I]zmir')
  expect(marked('Ev  Yaşam', 'Ev Yaşam')).toBe('Ev [ ]Yaşam')
  expect(marked('Kitap ', 'Kitap')).toBe('Kitap[ ]')
  expect(marked('Kitap', 'Kitap')).toBe('Kitap')
})

it('eksik harfte gösterecek bir şey yoktur, değer olduğu gibi kalır', () => {
  expect(marked('EvYaşam', 'Ev Yaşam')).toBe('EvYaşam')
})
