import { describe, expect, it } from 'vitest'
import { readDemo } from './demo'
import reference from './fixtures/demo-statistics.json'
import { outlierBounds, parseNumericValue, summarize } from './profile'

const demo = readDemo()

describe('parseNumericValue', () => {
  it.each([
    ['1.234,56', true, 1234.56],
    ['1.234.567', true, 1234567],
    ['0,5', true, 0.5],
    ['1.5', false, 1.5],
    ['-3e2', false, -300],
    ['1,234', false, null],
    ['007', false, null],
    ['12 TL', false, null],
    ['', false, null],
    ['9007199254740993', false, null],
  ])('%j (ondalık virgül: %s) → %s', (value, decimalComma, expected) => {
    expect(parseNumericValue(value, decimalComma)).toBe(expected)
  })
})

describe('summarize', () => {
  it('tek değerde sapma ve çarpıklık vermez', () => {
    expect(summarize([5])).toMatchObject({
      mean: 5,
      median: 5,
      standardDeviation: null,
      skewness: null,
    })
  })

  it('sabit değerlerde sapmayı sıfır, çarpıklığı tanımsız sayar', () => {
    expect(summarize([2, 2, 2])).toMatchObject({ standardDeviation: 0, skewness: null })
  })

  it('çok büyük sayılarda taşmaz', () => {
    expect(summarize([1e308, 1e308, 1.5e308]).mean).toBeCloseTo(1.1666666666666667e308, -300)
  })
})

describe('outlierBounds', () => {
  it('çeyreklerin 1,5 IQR dışını sınır alır', () => {
    expect(outlierBounds(summarize([1, 2, 3, 4, 5]), 5)).toEqual({ lowerFence: -1, upperFence: 7 })
  })

  it('dörtten az değerde veya sıfır açıklıkta sınır vermez', () => {
    expect(outlierBounds(summarize([1, 2, 3]), 3)).toBeNull()
    expect(outlierBounds(summarize([4, 4, 4, 4]), 4)).toBeNull()
  })
})

// Beklenen değerler pandas ile üretildi: scripts/reference-statistics.py
describe('örnek veri pandas sonuçlarıyla aynı', () => {
  it('satır, tekrar ve eksik hücre sayıları', () => {
    expect(demo.rows).toHaveLength(reference.rows)
    expect(demo.duplicateRows).toBe(reference.duplicateRows)
    expect(demo.missingCells).toBe(reference.missingCells)
  })

  it.each(Object.entries(reference.columns))('%s', (name, expected) => {
    const column = demo.columns.find((item) => item.name === name)!
    const { present, missing, unique, outliers, ...numeric } = expected
    expect(column).toMatchObject({ present, missing, unique })
    expect(column.outlierCount ?? 0).toBe(outliers)
    for (const [key, value] of Object.entries(numeric)) {
      const actual = column.numeric![key as keyof typeof numeric]!
      expect(Math.abs(actual - value), key).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(value)))
    }
  })
})
