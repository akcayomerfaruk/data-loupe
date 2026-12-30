import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv'
import { readDemo } from './demo'
import {
  gapsAreSpread,
  outlierChart,
  outliersWithinGroups,
  rankOutliers,
  summarizeRepeats,
} from './evidence'
import { inspectDataset } from './findings'
import { missingMap } from './missingMap'

const demo = readDemo()

const gaps = (isMissing: (row: number) => boolean) => {
  const rows = Array.from({ length: 240 }, (_, row) => `${row};${isMissing(row) ? '' : 'x'}`)
  return gapsAreSpread(missingMap(parseCsv(['a;b', ...rows].join('\n'), 'g', 'g.csv')))
}

describe('boşlukların dağılımı', () => {
  it('her bölgede boşluk varsa yayılmış sayar', () => {
    expect(gaps((row) => row % 6 === 0)).toBe(true)
    expect(gapsAreSpread(missingMap(demo))).toBe(true)
  })

  it('tek yerde toplanmışsa veya çok azsa yayılmış demez', () => {
    expect(gaps((row) => row >= 180)).toBe(false)
    expect(gaps((row) => row % 6 === 0 && row < 180)).toBe(false)
    expect(gaps((row) => row % 40 === 0)).toBe(false)
  })
})

describe('tekrar özeti', () => {
  it('örnek veride kopyaları, kimliği ve şişen toplamı bulur', () => {
    const summary = summarizeRepeats(demo, inspectDataset(demo, 'repeat'))
    expect(summary).toMatchObject({ extra: 12, idColumn: 0, tailStart: 1488 })
    expect(summary.groups[0]).toEqual({ first: 47, copies: [1488] })
    expect(demo.columns[summary.inflated!.column].name).toBe('Toplam Tutar')
    expect(Math.round(summary.inflated!.amount)).toBe(28417)
  })

  it('araya dağılmış ve ikiden çok kopyayı ayırt eder', () => {
    const data = parseCsv('a,b\nx,1\nx,1\ny,2\nx,1\nz,3', 't', 't.csv')
    expect(summarizeRepeats(data, inspectDataset(data, 'repeat'))).toEqual({
      groups: [{ first: 0, copies: [1, 3] }],
      extra: 2,
      idColumn: null,
      tailStart: null,
      inflated: { column: 1, amount: 2 },
    })
  })
})

describe('aykırı değer grafiği', () => {
  const outlier = (csv: string) => {
    const data = parseCsv(csv, 'o', 'o.csv')
    const [item] = inspectDataset(data, 'outlier')
    return { data, item }
  }

  it('örnek veride bütün kayıtları ve sınırı gösterir', () => {
    for (const item of inspectDataset(demo, 'outlier')) {
      const { bars, limits } = outlierChart(demo, item)
      const total = (key: 'inside' | 'outside') => bars.reduce((sum, bar) => sum + bar[key], 0)
      expect(total('outside')).toBe(item.count)
      expect(total('inside') + total('outside')).toBe(demo.columns[item.columns[0]].present)
      expect(limits.map(({ side }) => side)).toEqual(['upper'])
    }
  })

  it('tam sayılarda sınır iki çubuğun arasına düşer', () => {
    const { data, item } = outlier(['v', 10, 11, 11, 12, 12, 13, 13, 14, 20].join('\n'))
    const { bars, limits, from } = outlierChart(data, item)
    expect(from).toBe(10)
    expect(bars).toHaveLength(11)
    expect(item.upperFence).toBe(16)
    expect(limits[0].position).toBeCloseTo((100 * 7) / 11)
  })

  it('iki yönlü adayları sınırdan uzaklığa göre sıralar', () => {
    const { data, item } = outlier(['v', 10, 11, 11, 12, 12, 13, 13, 14, 30, -50].join('\n'))
    const { rows, side } = rankOutliers(data, item)
    expect(side).toBe('both')
    expect(rows).toEqual([
      { row: 9, value: -50 },
      { row: 8, value: 30 },
    ])
    expect(outlierChart(data, item).limits.map((limit) => limit.side)).toEqual(['lower', 'upper'])
  })

  it('örnek veride gruplara göre aday sayısı 17 olur', () => {
    const [price] = inspectDataset(demo, 'outlier')
    expect(outliersWithinGroups(demo, price)?.count).toBe(17)
    expect(
      rankOutliers(demo, price)
        .rows.slice(0, 2)
        .map(({ row }) => row + 1),
    ).toEqual([1103, 593])
  })
})
