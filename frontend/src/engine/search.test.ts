import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv'
import { searchRows } from './search'

const data = parseCsv(
  'şehir,ürün\nİzmir,Çanta\nIğdır,Kalem\nAnkara,İzmir lokumu',
  'test',
  'test.csv',
)

describe('tabloda arama', () => {
  it('harf büyüklüğüne ve Türkçe karaktere bakmadan bütün sütunlarda arar', () => {
    expect(searchRows(data, null, 'izmir', [0, 1])).toEqual([0, 2])
    expect(searchRows(data, null, 'ığdir', [0, 1])).toEqual([1])
  })

  it('gizlenen sütunda bulunanı saymaz', () => {
    expect(searchRows(data, null, 'izmir', [0])).toEqual([0])
  })

  it('filtreden geçen satırların içinde arar', () => {
    expect(searchRows(data, [1, 2], 'izmir', [0, 1])).toEqual([2])
  })

  it('boş arama satırları değiştirmez', () => {
    expect(searchRows(data, null, '  ', [0, 1])).toBeNull()
    expect(searchRows(data, [1], '', [0, 1])).toEqual([1])
  })
})
