import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv'
import { readDemo } from './demo'
import { describeNumericDistribution } from './exploration'
import reference from './fixtures/demo-charts.json'
import { calendar, frequencies, periodTotals, timeline, yearBins } from './chartData'
import { columnStatistics } from './columnStatistics'
import { groupColumns, groupedBoxes } from './groupedBoxes'
import { missingMap } from './missingMap'
import { summarize } from './profile'
import { axisTicks, logarithmicBars, prefersLogarithm, scalePosition, trimmedBars } from './scales'

const demo = readDemo()

// Örnek verinin beklenen değerleri pandas ile üretildi: scripts/reference-charts.py
const parse = (...lines: string[]) => parseCsv(lines.join('\n'), 't', 't.csv')
const column = (name: string) => demo.columns.findIndex((item) => item.name === name)
const price = column('Birim Fiyat')
const prices = describeNumericDistribution(demo, price)!.values
const counts = (bars: { count: number }[] | null | undefined) => bars?.map(({ count }) => count)

describe('logaritmik ölçek', () => {
  it('pandas ile aynı sayıları verir', () => {
    const bars = logarithmicBars(prices)!
    expect(counts(bars)).toEqual(reference.logarithmic)
    expect([bars[0].from, bars[15].to]).toEqual([prices[0], prices[prices.length - 1]])
    expect(bars[1].to / bars[1].from).toBeCloseTo(bars[9].to / bars[9].from, 9)
  })

  it('sıfır, negatif veya tek değerde kurulamaz', () => {
    expect(logarithmicBars([0, 1, 10])).toBeNull()
    expect(logarithmicBars([-1, 1, 10])).toBeNull()
    expect(logarithmicBars([5, 5])).toBeNull()
    expect(logarithmicBars([])).toBeNull()
  })

  it('çok uzak değerlerde kayıt kaybetmez', () => {
    const bars = logarithmicBars([1e-300, 1, 1e300])!
    expect(counts(bars)!.reduce((sum, count) => sum + count)).toBe(3)
  })
})

describe('uçları gizleme', () => {
  it('adayları çıkarır ve sayısını verir', () => {
    const { bars, hidden } = trimmedBars(prices, demo.columns[price].numeric!)!
    expect(counts(bars)).toEqual(reference.trimmed)
    expect(hidden).toBe(reference.hidden)
  })

  it('tam sayılarda sınırlar da tam sayıdır', () => {
    const values = [1, 2, 3, 4, 5, 90]
    const trimmed = trimmedBars(values, summarize(values))!
    expect(trimmed.hidden).toBe(1)
    expect(trimmed.bars.map(({ from, to }) => [from, to])).toEqual(
      [1, 2, 3, 4, 5].map((n) => [n, n]),
    )
  })

  it('aday yoksa seçenek yoktur', () => {
    expect(trimmedBars([1, 2, 3, 4], summarize([1, 2, 3, 4]))).toBeNull()
  })
})

describe('gruplara göre kutu grafiği', () => {
  it('pandas ile aynı kutuları verir', () => {
    const { groups, outlierCount, small } = groupedBoxes(demo, price, column('Ürün Kategorisi'))
    expect(groups.map(({ label }) => label)).toEqual(reference.groups.map(({ label }) => label))
    groups.forEach((group, index) => {
      const expected = reference.groups[index]
      expect(group.count).toBe(expected.count)
      expect(group.outliers.map(({ row }) => row)).toEqual(expected.outlierRows)
      expect(group.lowerWhisker).toBe(expected.lowerWhisker)
      expect(group.upperWhisker).toBe(expected.upperWhisker)
      for (const key of ['q1', 'median', 'q3'] as const)
        expect(group.numeric[key]).toBeCloseTo(expected[key], 8)
    })
    expect(outlierCount).toBe(17)
    // Tek kayıtlı "OYUNCAK" yazımı.
    expect(small).toEqual({ groups: 1, rows: 1 })
  })

  it('küçük grupları ve grubu boş kayıtları ayrı sayar', () => {
    const data = parse('g;n', ...[1, 1, 1, 1, 9].map((n) => `A;${n}`), 'B;1', ';3', 'A;')
    const { groups, small, ungrouped } = groupedBoxes(data, 1, 0)
    // Çeyrekler aynıysa sınır konamaz, aday da işaretlenmez.
    expect(groups).toMatchObject([
      { label: 'A', count: 5, outliers: [], lowerWhisker: 1, upperWhisker: 9 },
    ])
    expect([small, ungrouped]).toEqual([{ groups: 1, rows: 1 }, 1])
  })
})

describe('eksik veri haritası', () => {
  it('pandas ile aynı sayıları verir', () => {
    const map = missingMap(demo)
    expect(map.size).toBe(50)
    expect(
      Object.fromEntries(map.columns.map((item) => [demo.columns[item.column].name, item.counts])),
    ).toEqual(reference.missing)
    expect(map.peak).toEqual({
      column: column('Müşteri Yorumu'),
      from: 551,
      to: 600,
      count: 18,
      rows: 50,
    })
  })

  it('az satırda her satır bir kutudur, son kutu kısa kalabilir', () => {
    const data = parse('a;b;c', '1;;', ';2;', '3;4;')
    expect(missingMap(data).columns.map(({ counts }) => counts)).toEqual([
      [0, 1, 0],
      [1, 0, 0],
    ])
    expect(missingMap(data, 2).peak).toEqual({ column: 0, from: 1, to: 2, count: 1, rows: 2 })
  })

  it('eksik yoksa boştur', () => {
    expect(missingMap(parse('a;b', '1;2'))).toEqual({ size: 1, columns: [], peak: null })
  })
})

describe('eksen', () => {
  it('uzun kuyruklu ve sıfırdan büyük sütunda logaritmik ölçek önerilir', () => {
    const preferred = demo.columns.filter(({ numeric }) => numeric && prefersLogarithm(numeric))
    expect(preferred.map(({ name }) => name)).toContain('Birim Fiyat')
    expect(preferred.map(({ name }) => name)).not.toContain('Müşteri Yaşı')
    expect(prefersLogarithm(summarize([0, 1, 1, 1, 1000]))).toBe(false)
  })

  it('değerleri iki ölçekte yerine koyar', () => {
    expect(scalePosition(0, 200, false)(50)).toBe(25)
    expect(scalePosition(1, 10000, true)(100)).toBeCloseTo(50)
    expect(scalePosition(-1.7e308, 1.7e308, false)(0)).toBe(50)
    expect(scalePosition(3, 3, true)(3)).toBe(50)
  })

  it('yuvarlak ve az sayıda değer yazar', () => {
    expect(axisTicks(72.81, 11015.58, true)).toEqual([100, 1000, 10000])
    expect(axisTicks(1, 1e9, true)).toEqual([1, 1000, 1e6, 1e9])
    // Tek bir onluk varsa doğrusal değerler yazılır.
    expect(axisTicks(12, 95, true)).toEqual([25, 50, 75])
    expect(axisTicks(-0.3, 0.3, false)).toEqual([-0.2, 0, 0.2])
    expect(axisTicks(5, 5, false)).toEqual([5])
  })
})

describe('grup sütunu seçimi', () => {
  it('fiyatı en iyi ayıran kategoriyi önerir', () => {
    const { options, suggested } = groupColumns(demo, price)!
    expect(demo.columns[suggested].name).toBe('Ürün Kategorisi')
    expect(options.map((index) => demo.columns[index].name)).toEqual([
      'Şehir',
      'Bölge',
      'Ürün Kategorisi',
      'Ödeme Yöntemi',
      'İade Durumu',
      'Fatura Şehri',
    ])
  })

  it('karşılaştırılacak iki grup yoksa boştur', () => {
    expect(groupColumns(parse('g;n', 'A;1', 'A;2', 'A;3', 'A;4', 'B;5', 'B;6'), 1)).toBeNull()
    expect(groupColumns(parse('n;m', '1;1', '2;2'), 1)).toBeNull()
  })
})

describe('zaman çizgisi', () => {
  const bar = (label: string, count = 1) => ({ label, count })

  it('yılı tam haftalara böler, yarım haftayı ayrı bildirir', () => {
    const { days, months } = calendar(frequencies(demo, column('Sipariş Tarihi')))
    const { unit, bins, leftover } = timeline(days, months)
    const values = bins.map(({ count }) => count)
    expect([unit, bins.length, leftover]).toEqual(['week', 52, 1])
    expect([Math.min(...values), Math.max(...values)]).toEqual([19, 42])
    expect(bins[0]).toMatchObject({ from: '2025-01-01', to: '2025-01-07', count: 26 })
  })

  it('kısa aralıkta gün, uzun aralıkta ay kullanır ve boşlukları sıfır sayar', () => {
    const short = timeline([bar('2025-01-30'), bar('2025-02-02', 2)], [])
    expect([short.unit, counts(short.bins)]).toEqual(['day', [1, 0, 0, 2]])
    const months = [bar('2019-12'), bar('2023-02', 3)]
    const long = timeline([bar('2019-12-05'), bar('2023-02-01', 3)], months)
    expect([long.unit, long.bins.length, long.bins[1]]).toEqual([
      'month',
      39,
      { from: '2020-01', to: '2020-01', count: 0 },
    ])
    expect(yearBins(months)).toEqual([
      bar('2019'),
      bar('2020', 0),
      bar('2021', 0),
      bar('2022', 0),
      bar('2023', 3),
    ])
  })
})

describe('dönem toplamları', () => {
  const month = (label: string, count = 1) => ({ label, count })

  it('iki yıla kadar çeyrekleri toplar', () => {
    expect(periodTotals([month('2025-01', 2), month('2025-03', 3), month('2025-10', 4)])).toEqual({
      unit: 'quarter',
      bins: [month('2025-1', 5), month('2025-2', 0), month('2025-3', 0), month('2025-4', 4)],
    })
  })

  it('daha uzunsa yılları toplar, tek çeyrekte boş kalır', () => {
    expect(periodTotals([month('2022-01'), month('2024-12', 2)])).toEqual({
      unit: 'year',
      bins: [month('2022', 1), month('2023', 0), month('2024', 2)],
    })
    expect(periodTotals([month('2025-01'), month('2025-03')]).bins).toEqual([])
  })
})

describe('sütun ayrıntıları', () => {
  it('tekrar eden kimliklerin satırlarını verir', () => {
    const data = parse(
      'id,x',
      'A1,1',
      'A2,2',
      'A1,3',
      'A3,4',
      'A4,5',
      'A5,6',
      'A6,7',
      'A7,8',
      'A8,9',
      'A9,1',
    )
    const stats = columnStatistics(data, 0)
    if (stats.type !== 'id') throw new Error('Kimlik sütunu bekleniyordu.')
    expect(stats.repeated).toEqual([{ label: 'A1', count: 2, rows: [0, 2] }])
  })

  it('her uzunluk aralığına en sık metnini ekler', () => {
    const index = column('Müşteri Yorumu')
    const stats = columnStatistics(demo, index)
    if (stats.type !== 'text') throw new Error('Metin sütunu bekleniyordu.')
    for (const { from, to, count, example } of stats.characterBars) {
      if (!count) continue
      const length = Array.from(example).length
      expect(length).toBeGreaterThanOrEqual(from)
      expect(length).toBeLessThanOrEqual(to)
      expect(demo.rows.some((row) => row[index].trim() === example)).toBe(true)
    }
  })
})
