import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv'
import { sortPreview, type PreviewSort } from './sorting'

const data = parseCsv(
  [
    'sayı;gün;ad',
    '10;2025-01-02;Çam',
    ';;',
    '1,0;2025-01-01;ağaç 10',
    '9;2025-01-02;ağaç 2',
    '1;2024-12-31;Çam',
    '-3;2025-01-01;çam',
  ].join('\n'),
  's',
  's.csv',
)
const sorted = (
  column: number,
  direction: PreviewSort['direction'],
  matches: number[] | null = null,
) => sortPreview(data, matches, { column, direction })

describe('önizlemeyi sıralama', () => {
  it('sayıları büyüklüğüne göre dizer, farklı yazılan eşitler dosyadaki sırada kalır', () => {
    expect(sorted(0, 'ascending')).toEqual([5, 2, 4, 3, 0, 1])
    expect(sorted(0, 'descending')).toEqual([0, 3, 2, 4, 5, 1])
  })

  it('tarihleri zamana göre dizer, boşlar iki yönde de sonda kalır', () => {
    expect(sorted(1, 'ascending')).toEqual([4, 2, 5, 0, 3, 1])
    expect(sorted(1, 'descending')).toEqual([0, 3, 2, 5, 4, 1])
  })

  it('metni alfabeye ve içindeki sayıya göre dizer', () => {
    expect(sorted(2, 'ascending')).toEqual([3, 2, 5, 0, 4, 1])
  })

  it('yalnızca filtreden geçen satırları dizer, sıralama yoksa onlara dokunmaz', () => {
    expect(sorted(0, 'ascending', [0, 1, 4])).toEqual([4, 0, 1])
    expect(sortPreview(data, [3, 4], null)).toEqual([3, 4])
  })

  it('çok yinelenen değerlerde de eşitleri dosyadaki sırada tutar', () => {
    const repeated = parseCsv(
      [
        'sayı;b',
        ...['2', '1', '1,0', '', '1', '2,0', '1,0', '2', '1', '1'].map((n) => `${n};x`),
      ].join('\n'),
      'r',
      'r.csv',
    )
    const order = (direction: PreviewSort['direction']) =>
      sortPreview(repeated, null, { column: 0, direction })
    expect(order('ascending')).toEqual([1, 2, 4, 6, 8, 9, 0, 5, 7, 3])
    expect(order('descending')).toEqual([0, 5, 7, 1, 2, 4, 6, 8, 9, 3])
  })

  it('kesirli saniyeleri zaman sırasına koyar', () => {
    const times = parseCsv(
      ['an', ...['04.5', '04.25', '04', '04.100'].map((s) => `2025-01-01 10:00:${s}`)].join('\n'),
      't',
      't.csv',
    )
    expect(times.columns[0].kind).toBe('date')
    expect(sortPreview(times, null, { column: 0, direction: 'ascending' })).toEqual([2, 3, 1, 0])
  })
})
