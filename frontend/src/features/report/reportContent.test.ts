import { describe, expect, it } from 'vitest'
import { parseCsv } from '../../engine/csv'
import { demo } from '../../engine/demo'
import { inspectAll } from '../../engine/findings'
import { createI18n } from '../../i18n'
import { isNumbered, labelStep, peakIndex, reportCharts } from './reportCharts'
import { reportFileName, reportFindings } from './reportContent'

const tr = createI18n('tr')
const en = createI18n('en')
const csv = (text: string) => parseCsv(text, 'test', 'test.csv')
const report = inspectAll(demo)
const texts = (items: ReturnType<typeof reportFindings>) =>
  Object.fromEntries(items.map(({ key, text }) => [key.slice('finding:'.length), text]))

describe('rapordaki bulgular', () => {
  it('örnek verinin altı kontrolünü cümleyle anlatır', () => {
    expect(texts(reportFindings(tr, demo, report, {}))).toEqual({
      inconsistent:
        'Teslimat Tarihi: 2 kayıt diğer tarihlere uymuyor (31.02.2025, 12.06.2025). Ürün Kategorisi: “Oyuncak” değeri 1 kayıtta farklı yazılmış (“OYUNCAK”).',
      missing:
        'Müşteri Yorumu 250, Müşteri Yaşı 52, Teslimat Süresi 41 kayıtta boş. Müşteri Yorumu: 1 kayıtta olası eksik işareti var (N/A).',
      repeat:
        '12 satır iki kez yazılmış. Tekrarların hepsi dosyanın sonunda. Toplam Tutar bu yüzden 28.417 fazla çıkıyor.',
      constant: 'Tamamen boş: Kupon Kodu. Satış Kanalı: bütün kayıtlarda “Online”.',
      outlier: 'Birim Fiyat 132, Toplam Tutar 115, Teslimat Süresi 66 aday içeriyor.',
      equal: 'Şehir ve Fatura Şehri 1.500 satırın hepsinde aynı.',
    })
    expect(texts(reportFindings(en, demo, report, {})).equal).toBe(
      'Şehir and Fatura Şehri are identical in all 1,500 rows.',
    )
  })

  it('tamamı "Sorun değil" olan kontrol baştan seçili gelmez', () => {
    const [index] = report.equal[0].columns
    const other = report.equal[0].columns[1]
    const items = reportFindings(tr, demo, report, { [`equal:${index},${other}`]: 'fine' })
    const equal = items.find(({ key }) => key === 'finding:equal')!
    expect(equal).toMatchObject({ selected: false, mark: 'Sorun değil' })
    // Kullanıcı yine de seçerse içeriği vardır.
    expect(equal.text).toContain('Fatura Şehri')
    expect(items.filter(({ selected }) => selected)).toHaveLength(5)
  })

  it('bir bölümü "Sorun değil" olan kontrolde yalnızca o bulgular çıkarılır', () => {
    const [first] = report.outlier
    const items = reportFindings(tr, demo, report, { [`outlier:${first.columns[0]}`]: 'fine' })
    expect(items.find(({ key }) => key === 'finding:outlier')).toMatchObject({
      selected: true,
      mark: '1 “sorun değil” hariç',
      text: 'Toplam Tutar 115, Teslimat Süresi 66 aday içeriyor.',
    })
  })

  it('çok sütunlu bulguyu ve uzun değeri kısaltır', () => {
    const names = Array.from({ length: 9 }, (_, i) => `s${i + 1}`)
    const long = 'uzun '.repeat(40).trim()
    const data = csv(`${names.join(',')}\n${`${names.map(() => long).join(',')}\n`.repeat(3)}`)
    const text = texts(reportFindings(tr, data, inspectAll(data), {})).constant
    expect(text).toContain('s6')
    expect(text).not.toContain('s7')
    expect(text).toMatch(/3 bulgu daha var\.$/)
    expect(text).not.toContain(long)
  })
})

describe('rapordaki grafikler', () => {
  it('örnek veride tarih ve en çok adayı olan sayı sütununu seçer', () => {
    const charts = reportCharts(tr, demo)
    expect(charts.map(({ title, selected }) => [title, selected])).toEqual([
      ['Aylık kayıtlar', true],
      ['Haftanın günleri', false],
      ['Birim Fiyat dağılımı', true],
    ])
    const [months, , price] = charts
    expect(months.bars.map(({ count }) => count)).toEqual([
      128, 117, 118, 118, 137, 152, 123, 121, 129, 104, 124, 129,
    ])
    expect(months.caption).toBe('Sipariş Tarihi. En yoğun ay haziran: 152 kayıt.')
    expect(price.caption).toBe('Medyan 592,26. Logaritmik ölçek.')
    expect(price.edges).toEqual(['72,81', '11.015,58'])
    expect(price.bars[peakIndex(price)].written).toBe('245')
  })

  it('tarih ve sayı yoksa ilk kategori sütununu çizer', () => {
    const rows = Array.from({ length: 60 }, (_, i) => (i % 2 ? 'evet' : 'hayır'))
    const charts = reportCharts(tr, csv(['yanıt', ...rows].join('\n')))
    expect(charts).toMatchObject([{ title: 'yanıt dağılımı', type: 'rows' }])
    expect(charts[0].bars.map(({ count }) => count)).toEqual([30, 30])
  })

  it('boş aralıkta sıfır yazmaz', () => {
    const [months] = reportCharts(tr, demo)
    const bars = [5, 0, 3].map((count) => ({ label: '', count, written: String(count) }))
    const written = bars.filter((_, index) => isNumbered({ ...months, bars }, index))
    expect(written.map(({ count }) => count)).toEqual([5, 3])
  })

  it('çok sayıda uzun ad, aralıklı yazılır', () => {
    const [months] = reportCharts(tr, demo)
    expect(labelStep(months)).toBe(1)
    const bars = Array.from({ length: 24 }, () => ({ label: 'Haz 25', count: 1, written: '1' }))
    expect(labelStep({ ...months, bars })).toBe(4)
  })
})

it('PDF adında dosya sisteminin kabul etmediği karakter kalmaz', () => {
  expect(reportFileName(tr, 'e_ticaret_2025.csv')).toBe('e_ticaret_2025_rapor.pdf')
  expect(reportFileName(en, 'a/b:c?.CSV')).toBe('a_b_c__report.pdf')
  expect(reportFileName(tr, '.csv')).toBe('Data Loupe_rapor.pdf')
})
