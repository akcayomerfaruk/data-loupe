import { describe, expect, it } from 'vitest'
import { createI18n } from '../../i18n'
import { rangeLabels, shortNumber } from './barLabels'

const [tr, en] = [createI18n('tr'), createI18n('en')]
const labels = (i18n: typeof tr, pairs: [number, number][], discrete = false) =>
  rangeLabels(
    i18n,
    pairs.map(([from, to]) => ({ from, to, count: 1 })),
    discrete,
  ).map(({ label }) => label)

describe('grafik aralıkları', () => {
  it('dile göre yazılır', () => {
    const pairs: [number, number][] = [
      [0.5, 1250.25],
      [1250.25, 2500],
    ]
    expect(labels(tr, pairs)).toEqual(['0,5 – 1.250,25', '1.250,25 – 2.500'])
    expect(labels(en, pairs)).toEqual(['0.5 – 1,250.25', '1,250.25 – 2,500'])
  })

  it('tek değerli aralığı bir kez yazar', () => {
    expect(
      labels(tr, [
        [1, 1],
        [2, 2],
      ]),
    ).toEqual(['1', '2'])
  })

  it('dar aralıklarda komşu sınırlar birbirine karışmaz', () => {
    const steps = Array.from({ length: 5 }, (_, i): [number, number] => [
      1 + i * 0.0001,
      1 + (i + 1) * 0.0001,
    ])
    expect(new Set(labels(tr, steps)).size).toBe(5)
    expect(labels(tr, steps)[1]).toBe('1,0001 – 1,0002')
  })

  it('tek tek sayılan değerleri yuvarlamaz', () => {
    expect(labels(tr, [[0.123456, 0.123456]], true)).toEqual(['0,123456'])
  })

  it('geniş aralıkları istenirse tam sayıya yuvarlar', () => {
    const write = (pairs: [number, number][]) =>
      rangeLabels(
        tr,
        pairs.map(([from, to]) => ({ from, to, count: 1 })),
        false,
        true,
      ).map(({ label }) => label)
    expect(
      write([
        [478.2, 654.4],
        [654.4, 895.6],
      ]),
    ).toEqual(['478 – 654', '654 – 896'])
    expect(
      write([
        [1.5, 3.25],
        [3.25, 5],
      ]),
    ).toEqual(['1,5 – 3,25', '3,25 – 5'])
  })

  it('kısa sayı yazar', () => {
    expect([0.05, 72.81, 2326.4, -1500000].map((value) => shortNumber(tr, value))).toEqual([
      '0,05',
      '72,81',
      '2.326',
      '-1,5\u00a0Mn',
    ])
  })
})
