import { describe, expect, it } from 'vitest'
import { parseCsv } from './csv'
import { readDemo } from './demo'
import { suggestedColumn } from './suggestedColumn'

const demo = readDemo()

const suggest = (...lines: string[]) => suggestedColumn(parseCsv(lines.join('\n'), 't', 't.csv'))

describe('ilk gösterilecek sütun', () => {
  it('örnek veride kimliği atlar, Sipariş Tarihi’ni seçer', () => {
    expect(demo.columns[suggestedColumn(demo)].name).toBe('Sipariş Tarihi')
  })

  it('dosyadaki ilk tarih, sayı veya kategori sütununu seçer', () => {
    expect(suggest('id;boş;şehir;tutar', '1;;A;5', '2;;A;6', '3;;B;7', '4;;B;8')).toBe(2)
  })

  it('sabit ve çoğu boş sütunları atlar', () => {
    expect(suggest('kanal;puan;tutar', 'X;;5', 'X;;6', 'X;3;7', 'X;;8', 'X;4;9')).toBe(2)
    // Başka seçenek yoksa çoğu boş olan sütun yine gösterilir.
    expect(suggest('kanal;puan', 'X;', 'X;', 'X;3', 'X;', 'X;4')).toBe(1)
  })

  it('bilgi veren sütun yoksa metne, sonra dolu olan ilk sütuna düşer', () => {
    expect(suggest('id;yorum', '1;ilk yorum', '2;ikinci yorum')).toBe(1)
    expect(suggest('boş;id', ';1', ';2')).toBe(1)
    expect(suggest('a;b', ';', ' ; ')).toBe(0)
  })
})
