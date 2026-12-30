import { describe, expect, it } from 'vitest'
import { parseCsv } from '../../engine/csv'
import { readDemo } from '../../engine/demo'
import { inspectAll } from '../../engine/findings'
import { createI18n } from '../../i18n'
import { drawFigure } from './drawFigure'
import {
  addedCharts,
  chartKey,
  columnCharts,
  isBarChart,
  isNumbered,
  labelStep,
  peakIndex,
  reportCharts,
} from './reportCharts'
import { reportFileName, reportFindings } from './reportContent'

const demo = readDemo()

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

describe('eklenebilen grafikler', () => {
  const index = (name: string) => demo.columns.findIndex((column) => column.name === name)
  const chartsOf = (name: string) => columnCharts(tr, demo, index(name))
  const names = (name: string) => chartsOf(name).map((chart) => chart.name)

  it('her sütun türünün Sütunlar ekranındaki bütün grafikleri vardır', () => {
    expect(names('Birim Fiyat')).toEqual([
      'Dağılım',
      'Kutu grafiği',
      'Kümülatif dağılım',
      'Gruplara göre kutular',
    ])
    expect(names('Şehir')).toEqual(['Kategori oranları', 'Halka grafik', '%100 yığılmış çubuk'])
    expect(names('Sipariş Tarihi')).toEqual(['Aylık kayıtlar', 'Haftanın günleri', 'Zaman içinde'])
    expect(names('Müşteri Yorumu')).toEqual(['Karakter sayısı', 'Kelime sayısı'])
    expect(names('Sipariş No')).toEqual(['Kimlik özeti', 'Tekrarlanan kimlikler'])
    expect(names('Kupon Kodu')).toEqual([])
  })

  it('dilimler ve yığın bütün dolu kayıtları kapsar', () => {
    for (const chart of chartsOf('Şehir'))
      if (chart.type === 'ring' || chart.type === 'stacked')
        expect(chart.parts.reduce((sum, { count }) => sum + count, 0)).toBe(1500)
  })

  it('kendiliğinden gelen grafik, eklenen aynı grafikle aynı anahtarı taşır', () => {
    const keys = new Set(chartsOf('Birim Fiyat').map(({ key }) => key))
    expect(keys).toContain(reportCharts(tr, demo)[2].key)
  })

  it('seçilen gruba göre çizer, türe uymayanı ve olmayan sütunu atlar', () => {
    const column = index('Birim Fiyat')
    const reference = { column, id: 'groups', group: index('Şehir') }
    const charts = addedCharts(tr, demo, [
      reference,
      { column, id: 'donut' },
      { column: 99, id: 'box' },
    ])
    expect(charts.map(({ key }) => key)).toEqual([chartKey(reference)])
    expect(charts[0].title).toBe('Birim Fiyat: Şehir gruplarına göre kutular')
    expect(charts[0].caption).toContain('grup burada yok')
  })

  it('hiçbir çizim dar veya geniş kâğıdın dışına taşmaz', () => {
    const size = 10
    const widthOf = (text: string, style: string) =>
      text.length * size * (style === 'figure' ? 1.2 : 0.6)
    const charts = demo.columns.flatMap((_, column) => columnCharts(tr, demo, column))
    const figures = charts.filter((chart) => !isBarChart(chart))
    expect(new Set(figures.map(({ type }) => type)).size).toBe(6)
    for (const chart of figures)
      for (const width of [260, 480, 800]) {
        if (isBarChart(chart)) continue
        const { shapes, height } = drawFigure(chart, { width, size, measure: widthOf })
        for (const shape of shapes) {
          const xs =
            shape.type === 'text'
              ? [0, widthOf(shape.value, shape.style)].map(
                  (x) =>
                    shape.x +
                    x -
                    { left: 0, center: 0.5, right: 1 }[shape.align] *
                      widthOf(shape.value, shape.style),
                )
              : shape.type === 'rect'
                ? [shape.x, shape.x + shape.width]
                : shape.type === 'circle'
                  ? [shape.x - shape.radius, shape.x + shape.radius]
                  : shape.points.map(([x]) => x)
          const where = `${chart.title} ${width} ${shape.type}`
          expect(xs.every(Number.isFinite), where).toBe(true)
          expect(Math.min(...xs), where).toBeGreaterThanOrEqual(-size / 2)
          expect(Math.max(...xs), where).toBeLessThanOrEqual(width + size / 2)
          if (shape.type === 'text') expect(shape.y, where).toBeLessThanOrEqual(height)
        }
      }
  })
})

it('PDF adında dosya sisteminin kabul etmediği karakter kalmaz', () => {
  expect(reportFileName(tr, 'e_ticaret_2025.csv')).toBe('e_ticaret_2025_rapor.pdf')
  expect(reportFileName(en, 'a/b:c?.CSV')).toBe('a_b_c__report.pdf')
  expect(reportFileName(tr, '.csv')).toBe('Data Loupe_rapor.pdf')
})
