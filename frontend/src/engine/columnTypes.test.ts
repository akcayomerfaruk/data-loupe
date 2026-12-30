import { describe, expect, it } from 'vitest'
import { applyKinds, availableKinds } from './columnTypes'
import { parseCsv } from './csv'
import { dateKey, dateTimeKey, mainDateFormat } from './dates'
import { readDemo } from './demo'
import { columnStatistics } from './columnStatistics'
import { getMatches, newRule } from './filters'
import { sortPreview } from './sorting'

const demo = readDemo()

const column = (name: string, values: string[]) =>
  parseCsv([`${name};x`, ...values.map((value) => `${value};1`)].join('\n'), 'test', 'test.csv')

describe('dateKey', () => {
  it.each([
    ['2024-02-29', '2024-02-29'],
    ['29.02.2024', '2024-02-29'],
    ['29/02/2024', '2024-02-29'],
    ['29.02.2023', null],
    ['31.02.2025', null],
    ['29.02/2024', null],
    ['1.2.2024', null],
    ['2024-13-01', null],
    ['1900-02-29', null],
    ['2000-02-29', '2000-02-29'],
    ['2025-01-01 10:20', '2025-01-01'],
    ['2025-01-01T10:20:30.125Z', '2025-01-01'],
    ['2025-01-01T23:30:00+03:00', '2025-01-01'],
    ['01.02.2025 9:05', '2025-02-01'],
    ['01/02/2025 09:05:59', '2025-02-01'],
    ['2025-01-01 24:00', null],
    ['2025-01-01 10:60', null],
    ['2025-01-01 10', null],
    ['2025-01-01Z', null],
  ])('%s → %s', (value, expected) => {
    expect(dateKey(value)).toBe(expected)
  })
})

describe('tür bulma', () => {
  it.each([
    ['tutar', ['1,5', '2', '3', '3'], 'number'],
    ['şehir', ['Ankara', 'Ankara', 'Bursa', 'Bursa'], 'category'],
    ['onay', ['Evet', 'Hayır'], 'category'],
    ['gün', ['2025-01-01', '2025-01-02'], 'date'],
    ['müşteri_id', ['1', '2', '3'], 'id'],
    ['ref', ['A-1', 'A-2', 'A-3', 'A-4', 'A-5'], 'id'],
    ['yorum', ['İlk yorum', 'Başka bir yorum', 'Üçüncü'], 'text'],
    ['boş', ['', ''], 'empty'],
  ])('%s sütunu', (name, values, kind) => {
    expect(column(name, values).columns[0].kind).toBe(kind)
  })

  it('karışık tarih biçimini tarih saymaz', () => {
    expect(column('gün', ['2025-01-01', '02.01.2025']).columns[0].kind).not.toBe('date')
  })
})

describe('büyük bölümü tarih olan sütun', () => {
  const days = Array.from({ length: 9 }, (_, i) => `2025-01-0${i + 1}`)

  it('değerlerin %90’ı tarihse sütunu tarih sayar', () => {
    const { columns } = column('gün', [...days, '31.02.2025'])
    expect(columns[0]).toMatchObject({
      kind: 'date',
      calendar: { first: '2025-01-01', last: '2025-01-09', years: 1 },
    })
  })

  it('%90’ın altında tarih saymaz', () => {
    expect(column('gün', [...days.slice(1), '31.02.2025']).columns[0].kind).not.toBe('date')
  })

  it('eksik işaretlerini orana katmaz', () => {
    expect(column('gün', ['2025-01-01', '2025-01-02', 'N/A', '-']).columns[0].kind).toBe('date')
  })

  it('ay/gün sırasıyla yazılmış olabilecek sütunu tarih saymaz', () => {
    const slashed = days.map((day) => `0${day[9]}/01/2025`)
    expect(column('gün', [...slashed, '01/13/2025']).columns[0].kind).not.toBe('date')
    expect(column('gün', [...slashed, '31/02/2025']).columns[0].kind).toBe('date')
  })

  it('örnek verideki Teslimat Tarihi sütununu tanır', () => {
    expect(demo.columns[15]).toMatchObject({ name: 'Teslimat Tarihi', kind: 'date' })
    const stats = columnStatistics(demo, 15)
    if (stats.type !== 'date') throw new Error(stats.type)
    // Yalnızca 31.02.2025 bir güne yerleştirilemez.
    expect(stats.dates.days.reduce((sum, { count }) => sum + count, 0)).toBe(1499)
    expect(stats.dates.weekdays.reduce((sum, count) => sum + count, 0)).toBe(1499)
  })

  it('en sık yazılan biçimi bulur', () => {
    expect(
      mainDateFormat(
        new Map([
          ['01.01.2025', 9],
          ['2025-01-01', 1],
        ]),
      ),
    ).toBe('.')
    expect(
      mainDateFormat(
        new Map([
          ['01.01.2025', 8],
          ['2025-01-01', 2],
        ]),
      ),
    ).toBeNull()
    expect(mainDateFormat(new Map())).toBeNull()
  })
})

describe('saatli tarih', () => {
  const data = column('an', [
    '2025-01-02 09:30',
    '2025-01-01T23:15:00',
    '2025-01-02 8:05',
    '2025-01-03',
  ])

  it('sütunu tarih sayar', () => {
    expect(data.columns[0].kind).toBe('date')
    expect(column('an', ['01.02.2025 10:20', '02.02.2025 11:30']).columns[0].kind).toBe('date')
  })

  it('saate göre sıralar, güne göre süzer', () => {
    expect(sortPreview(data, null, { column: 0, direction: 'ascending' })).toEqual([1, 2, 0, 3])
    const rules = [{ ...newRule(data, 0), value: '02.01.2025' }]
    expect(getMatches(data, { mode: 'all', rules })).toEqual([0, 2])
    expect(dateTimeKey('2025-01-02 8:05')).toBe('2025-01-02T08:05:00')
  })
})

describe('elle tür seçimi', () => {
  const data = column('tutar', ['1', '2', '3', '3'])

  it('sayısal sütunu kategoriye çevirir ve kaynağı değiştirmez', () => {
    const changed = applyKinds(data, { 0: 'category' })
    expect(changed.columns[0]).toMatchObject({
      kind: 'category',
      numeric: null,
      inferred: 'number',
    })
    expect(data.columns[0].kind).toBe('number')
  })

  it('uygun olmayan türü yok sayar', () => {
    expect(availableKinds(data.columns[0])).not.toContain('date')
    expect(applyKinds(data, { 0: 'date' }).columns[0].kind).toBe('number')
  })
})
