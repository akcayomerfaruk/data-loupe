import { parseCsv } from './csv'
import { legacyDemoId, readLegacyDemo } from './legacyDemo'
import type { Dataset } from './types'

// Tohum ve sütun sırası değişmez, kayıtlı sütun notları onlara bağlıdır.
function sampleOrders() {
  let seed = 20251231
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  function pick<T>(items: readonly T[]) {
    return items[Math.floor(random() * items.length)]
  }

  // Sayılara tekrarlanan siparişler dahildir, iki kopyanın yeri baştan ayrılır.
  const cities = [
    ['İstanbul', 'Marmara', 390],
    ['Ankara', 'İç Anadolu', 320],
    ['İzmir', 'Ege', 230],
    ['Bursa', 'Marmara', 160],
    ['Antalya', 'Akdeniz', 110],
    ['Adana', 'Akdeniz', 83],
    ['Eskişehir', 'İç Anadolu', 60],
    ['Muğla', 'Ege', 59],
    ['Denizli', 'Ege', 13],
    ['Trabzon', 'Karadeniz', 12],
    ['Mardin', 'Güneydoğu Anadolu', 11],
    ['Kars', 'Doğu Anadolu', 10],
    ['Rize', 'Karadeniz', 9],
    ['Van', 'Doğu Anadolu', 8],
    ['Bolu', 'Karadeniz', 7],
    ['Uşak', 'Ege', 6],
    ['Sinop', 'Karadeniz', 5],
    ['Artvin', 'Karadeniz', 4],
    ['Burdur', 'Akdeniz', 3],
  ] as const
  const duplicates = new Map(
    Array.from({ length: 12 }, (_, i) => [47 + i * 113, cities[i % 6]] as const),
  )
  const locations = cities.flatMap((location) => {
    const pairs = [...duplicates.values()].filter((item) => item === location).length
    return Array.from({ length: location[2] - 2 * pairs }, () => location)
  })
  const products = [
    ['Giyim', 550],
    ['Elektronik', 2100],
    ['Kitap', 180],
    ['Ev & Yaşam', 630],
    ['Spor', 750],
    ['Kozmetik', 360],
    ['Oyuncak', 420],
    ['Ayakkabı', 1250],
    ['Aksesuar', 290],
  ] as const
  const rows: string[] = []
  for (let i = 0; i < 1500 - duplicates.size; i++) {
    // Rastgele sayıların sırası korunur, yoksa öbür sütunların değerleri değişir.
    const draw = random()
    const position = draw < 0.23 ? draw / 0.23 : random()
    const [city, region] =
      duplicates.get(i) ?? locations.splice(Math.floor(position * locations.length), 1)[0]
    const [category, base] = pick(products)
    const day = i === 0 ? 0 : i === 1487 ? 364 : Math.floor(random() * 365)
    const date = new Date(Date.UTC(2025, 0, 1 + day)).toISOString().slice(0, 10)
    const age = 18 + Math.floor((random() + random() + random()) * 18)
    const units = pick([1, 1, 1, 1, 2, 2, 3, 4, 5])
    const cents = Math.round(base * (40 + random() * 155) * (random() < 0.012 ? 6 : 1))
    const discount = pick([0, 0, 0, 5, 10, 15, 20, 25])
    const total = Math.round((cents * units * (100 - discount)) / 100)
    const days = pick([1, 2, 2, 3, 3, 4, 5, 6]) + (random() < 0.04 ? 10 : 0)
    const apparel = category === 'Giyim' || category === 'Ayakkabı'
    const returned = random() < 0.045 + (apparel ? 0.15 : 0) + (days > 5 ? 0.17 : 0)
    const comment =
      days > 5
        ? pick([
            'Teslimat gecikti.',
            'Paket sağlamdı fakat siparişimi beklediğimden birkaç gün geç teslim aldım.',
          ])
        : pick([
            'Teşekkürler.',
            'Paketleme özenliydi.',
            'Ürün açıklaması yeterliydi ve paket hasarsız bir şekilde elime ulaştı.',
            'Kargo hızlıydı.',
          ])
    // Tutarsız tarih örnekleri dağılımı bozmasın diye son siparişlerden seçilir.
    const orderedAt = Date.parse(date + 'T00:00:00Z')
    const delivered = new Date(orderedAt + (i === 1400 ? -1 : days) * 86400000)
      .toISOString()
      .slice(0, 10)
    const deliveryDate =
      i === 1401 ? '31.02.2025' : i === 1402 ? delivered.split('-').reverse().join('.') : delivered
    rows.push(
      [
        'S-' + (10001 + i),
        date,
        city,
        region,
        i === 1400 ? category.toLocaleUpperCase('tr-TR') : category,
        pick([
          'Kredi kartı',
          'Kredi kartı',
          'Kredi kartı',
          'Banka kartı',
          'Havale',
          'Dijital cüzdan',
        ]),
        random() < 0.035 ? '' : age,
        units,
        (cents / 100).toFixed(2),
        discount,
        (total / 100).toFixed(2),
        random() < 0.02 ? '' : days,
        random() < 0.18 ? '' : comment,
        returned ? 'İade' : 'İade edilmedi',
        '',
        deliveryDate,
        city,
        'Online',
        'M-' + (i === 1401 ? 1400 : i),
      ]
        .map((value, column) => (i === 1403 && column === 12 ? 'N/A' : value))
        .join(';'),
    )
  }
  for (const index of duplicates.keys()) rows.push(rows[index])
  return rows
}

/** Örnek verinin, dosyalar listesinde ve adreslerde gereken yanları. Hesap yapmadan bilinir. */
export const demoInfo = {
  id: 'demo-siparisler-v2',
  name: 'e_ticaret_2025.csv',
  rowCount: 1500,
  columnCount: 19,
}

let dataset: Dataset | undefined

/** Örnek veri. Kendi dosyasıyla gelen kullanıcı beklemesin diye ilk istendiğinde hesaplanır. */
export const readDemo = () =>
  (dataset ??= parseCsv(
    [
      'Sipariş No;Sipariş Tarihi;Şehir;Bölge;Ürün Kategorisi;Ödeme Yöntemi;Müşteri Yaşı;Ürün Adedi;Birim Fiyat;İndirim Oranı (%);Toplam Tutar;Teslimat Süresi;Müşteri Yorumu;İade Durumu;Kupon Kodu;Teslimat Tarihi;Fatura Şehri;Satış Kanalı;Müşteri Kodu',
      ...sampleOrders(),
    ].join('\n'),
    demoInfo.id,
    demoInfo.name,
    { isDemo: true },
  ))

export function demoById(id: string) {
  if (id === demoInfo.id) return readDemo()
  return id === legacyDemoId ? readLegacyDemo() : undefined
}
