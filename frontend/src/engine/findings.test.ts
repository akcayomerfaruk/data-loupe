import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv'
import { readDemo } from './demo'
import { describeNumericDistribution } from './exploration'
import { applyKinds, availableKinds } from './columnTypes'
import { checks, inspectAll, inspectDataset, numericView, updateFindings } from './findings'

const demo = readDemo()

const parse = (...lines: string[]) => parseCsv(lines.join('\n'), 'test', 'test.csv')

describe('tutarsız değerler', () => {
  const spelling = (...values: string[]) => {
    const [finding] = inspectDataset(parse('a;b', ...values.map((v) => `${v};1`)), 'inconsistent')
    if (!finding) return null
    if (finding.reason !== 'spelling') throw new Error(finding.reason)
    return finding
  }

  it('örnek veride bozuk tarihi, farklı biçimi ve OYUNCAK yazımını bulur', () => {
    expect(inspectDataset(demo, 'inconsistent')).toEqual([
      {
        type: 'inconsistent',
        reason: 'spelling',
        columns: [4],
        rows: [1400],
        groups: [
          {
            variants: [
              { value: 'Oyuncak', count: 165 },
              { value: 'OYUNCAK', count: 1 },
            ],
            differences: ['case'],
          },
        ],
      },
      {
        type: 'inconsistent',
        reason: 'dates',
        columns: [15],
        rows: [1401, 1402],
        cells: [
          { row: 1401, value: '31.02.2025', problem: 'day', day: 31, month: 2 },
          { row: 1402, value: '12.06.2025', problem: 'format', expected: '2025-06-12' },
        ],
      },
    ])
  })

  it('tarihe uymayan her değerin nedenini verir', () => {
    const good = Array.from({ length: 60 }, () => '01.01.2025 10:00;1')
    const bad = ['01.13.2025', '01.01.2025 25:00', 'yarın', '00.01.2025', '2025-01-02 09:00', '-']
    const [finding] = inspectDataset(
      parse('a;b', ...good, ...bad.map((value) => `${value};1`)),
      'inconsistent',
    )
    if (finding.reason !== 'dates') throw new Error(finding.reason)
    expect(finding.cells.map(({ row, problem }) => [row, problem])).toEqual([
      [60, 'month'],
      [61, 'time'],
      [62, 'unreadable'],
      [63, 'unreadable'],
      [64, 'format'],
    ])
    expect(finding.cells[4]).toMatchObject({ expected: '02.01.2025 09:00' })
  })

  it.each([
    [['Ankara', 'Ankara', 'ankara', 'ANKARA'], ['case']],
    [['KIRMIZI', 'Kırmızı'], ['case']],
    [['TITLE', 'title'], ['case']],
    [['Izmir', 'İzmir'], ['letters']],
    [
      ['ISTANBUL', 'İstanbul'],
      ['case', 'letters'],
    ],
    [['İç Anadolu', 'İç  Anadolu'], ['space']],
    [['Ankara', 'Ankara '], ['edges']],
  ])('%j → %j', (values, differences) => {
    expect(spelling(...values)?.groups.map((group) => group.differences)).toEqual([differences])
  })

  it('en sık yazımı öne alır, yalnızca öbür yazımların satırlarını verir', () => {
    const finding = spelling('ankara', 'Ankara', 'Bursa', 'Ankara', 'ANKARA')!
    expect(finding.groups[0].variants.map(({ value }) => value)).toEqual([
      'Ankara',
      'ankara',
      'ANKARA',
    ])
    expect(finding.rows).toEqual([0, 4])
  })

  it('sayı, kimlik, eksik işareti ve uzun metinde yazım farkı aramaz', () => {
    expect(spelling('1', '1 ', '2', '3')).toBeNull()
    expect(spelling('N/A', 'n/a', 'x', 'y')).toBeNull()
    expect(spelling('bu yorum beş kelimeden daha uzun', 'Güzel', 'güzel')).toBeNull()
    const codes = Array.from({ length: 20 }, (_, i) => `A${i};1`)
    expect(inspectDataset(parse('kod;b', ...codes, 'a1;1'), 'inconsistent')).toEqual([])
  })
})

describe('eksik değerler', () => {
  it('boş hücreleri ve olası işaretleri ayrı sayar', () => {
    const [finding] = inspectDataset(parse('a;b', 'x;1', ';1', 'N/A;1', 'n/a;1', ' ;1'), 'missing')
    expect(finding.rows).toEqual([1, 4])
    expect(finding.count).toBe(2)
    expect(finding.markers).toEqual([
      { value: 'N/A', count: 1 },
      { value: 'n/a', count: 1 },
    ])
  })

  it('tamamen boş sütunu burada değil, sabit sütunlarda gösterir', () => {
    const data = parse('a;b', '1;', '2;')
    expect(inspectDataset(data, 'missing')).toEqual([])
    expect(inspectDataset(data, 'constant')).toEqual([
      { type: 'constant', columns: [1], rows: [], value: null, count: 0 },
    ])
  })
})

describe('tekrarlanan satırlar', () => {
  it('yalnızca bire bir aynı satırları gruplar', () => {
    const data = parse('a;b', '1;x', '2;y', '1;x', '1;X', '1;x')
    expect(inspectDataset(data, 'repeat').map(({ rows }) => rows)).toEqual([[0, 2, 4]])
    expect(data.duplicateRows).toBe(2)
  })
})

describe('sabit sütunlar', () => {
  it('tek değerli sütunu bulur', () => {
    const data = parse('a;b', '1;Online', '2;Online')
    expect(inspectDataset(data, 'constant').map(({ columns }) => columns)).toEqual([[1]])
  })
})

describe('aykırı değer adayları', () => {
  it('iki yöndeki adayları satırlarıyla bulur', () => {
    const data = parse('a;b', ...[-90, 10, 11, 12, 12, 13, 14, 90].map((value) => `${value};x`))
    expect(inspectDataset(data, 'outlier')[0].rows).toEqual([0, 7])
  })

  it('değerler negatif değilse alt sınır vermez', () => {
    const fence = (values: number[]) => {
      const data = parse('a;b', ...values.map((value) => `${value};x`))
      return describeNumericDistribution(data, 0)!.boxPlot!.lowerFence
    }
    expect(fence([0, 1, 2, 3, 90])).toBeNull()
    expect(fence([-1, 1, 2, 3, 90])).toBe(-2)
    expect(fence([1, 100, 101, 102, 103])).toBe(97)
    expect(describeNumericDistribution(demo, 8)!.boxPlot!.lowerFence).toBeNull()
  })

  it('yüzde 90’dan azı sayı olan sütunu incelemez', () => {
    const data = parse('a;b', ...['1', '2', '3', '4', 'yok', '900'].map((value) => `${value};x`))
    expect(numericView(data, 0)).toBeNull()
    expect(inspectDataset(data, 'outlier')).toEqual([])
  })
})

describe('aynı içerikli sütunlar', () => {
  it('aynı sütunları gruplar, boş sütunları karşılaştırmaz', () => {
    const data = parse('a;b;c;d', '1;1;;', '2;2;;')
    expect(inspectDataset(data, 'equal').map(({ columns }) => columns)).toEqual([[0, 1]])
  })
})

it('temiz veri hiçbir kontrolde bulgu üretmez', () => {
  const data = parse('a;b', '1;x', '2;y', '3;x', '4;y')
  for (const check of checks) expect(inspectDataset(data, check), check).toEqual([])
})

describe('tür değişince güncellenen bulgular', () => {
  const mixed = parse(
    'sayı;gün;etiket;fiyat',
    ...Array.from({ length: 40 }, (_, i) =>
      [
        i === 7 ? 'yok' : i === 9 ? 900 : i % 5,
        i === 3 ? '31.02.2025' : `2025-01-${String((i % 28) + 1).padStart(2, '0')}`,
        i === 5 ? 'EV' : ['ev', 'iş', ''][i % 3],
        i === 11 ? 5000 : `${i},5`,
      ].join(';'),
    ),
  )

  it.each([
    ['örnek veri', demo],
    ['karışık veri', mixed],
  ])('%s: bütün kontrolleri baştan çalıştırmakla aynıdır', (_, data) => {
    const report = inspectAll(data)
    data.columns.forEach((column, index) => {
      for (const kind of availableKinds(column)) {
        const changed = applyKinds(data, { [index]: kind })
        const updated = updateFindings(report, data, changed)
        expect(updated, `${column.name}: ${kind}`).toEqual(inspectAll(changed))
        expect(updateFindings(updated, changed, data)).toEqual(report)
      }
    })
  })

  it('birden çok sütun değişince de aynıdır', () => {
    const changed = applyKinds(mixed, { 0: 'category', 1: 'text', 3: 'text' })
    expect(updateFindings(inspectAll(mixed), mixed, changed)).toEqual(inspectAll(changed))
  })
})
