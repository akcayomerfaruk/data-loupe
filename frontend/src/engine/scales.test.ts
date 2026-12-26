import { describe, expect, it } from 'vitest'
import { barPosition, valueAt } from './scales'

const bar = (from: number, to: number) => ({ from, to, count: 1 })
const whole = [bar(0, 9), bar(10, 19), bar(20, 29), bar(30, 39)]
const decimal = [bar(1, 2), bar(2, 4), bar(4, 8), bar(8, 16)]

describe('histogramda aralık seçme', () => {
  it('uçlarda en küçük ve en büyük değeri verir', () => {
    expect([valueAt(whole, 0, true), valueAt(whole, 100, true)]).toEqual([0, 39])
    expect([valueAt(decimal, 0), valueAt(decimal, 100)]).toEqual([1, 16])
  })

  it('tam sayılı veride ara değer göstermez', () => {
    expect(valueAt(whole, 37, true)).toBe(14)
    for (let place = 0; place <= 100; place++)
      expect(Number.isInteger(valueAt(whole, place, true))).toBe(true)
  })

  it('genişliği farklı aralıklarda değeri kendi çubuğunun üstünde gösterir', () => {
    expect(barPosition(decimal, 3)).toBe(37.5)
    expect(valueAt(decimal, 37.5)).toBe(3)
    expect(barPosition(decimal, 16)).toBe(100)
  })

  it('sağa gittikçe değer hiç azalmaz', () => {
    for (const [bars, integers] of [
      [whole, true],
      [decimal, false],
    ] as const) {
      const values = Array.from({ length: 101 }, (_, place) => valueAt(bars, place, integers))
      expect(values).toEqual([...values].sort((a, b) => a - b))
    }
  })
})
