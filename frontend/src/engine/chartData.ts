import { dateKey } from './dates'
import { integerBins } from './profile'
import type { ChartBar, Dataset, RangeBar } from './types'

// Sonuç arayüz diline göre değişmesin diye eşit sıklıklar hep aynı sırada durur.
const collator = new Intl.Collator('tr')

export function compareFrequency(a: ChartBar, b: ChartBar) {
  return b.count - a.count || collator.compare(a.label, b.label)
}

/** Bu karakterlerin alfabedeki sırası kodlarının sırasıdır. */
const plainLabel = /^[-. \dA-Z]*$/
/** Eksi ve virgül birlikteyken sıra değişir, bu yüzden ayrı bakılır. */
const plainDecimal = /^[,.\d]*$/

/** Yalnızca düz etiketlerde. Yüz binlerce farklı sayı veya kimlik böyle birkaç kat hızlı dizilir. */
function compareFrequencyFast(a: ChartBar, b: ChartBar) {
  return b.count - a.count || (a.label < b.label ? -1 : a.label > b.label ? 1 : 0)
}

export function valueCounts(dataset: Dataset, index: number) {
  const counts = new Map<string, number>()
  for (const row of dataset.rows) {
    const value = row[index].trim()
    if (value) counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  return counts
}

export function frequencies(dataset: Dataset, index: number, minimum = 1) {
  const items: ChartBar[] = []
  for (const [label, count] of valueCounts(dataset, index)) {
    if (count >= minimum) items.push({ label, count })
  }
  const plain = [plainLabel, plainDecimal].some((pattern) =>
    items.every(({ label }) => pattern.test(label)),
  )
  return items.sort(plain ? compareFrequencyFast : compareFrequency)
}

/** Bundan çok dilim ayrı renklerle ayırt edilemez. */
const maximumGroups = 8

/** `rest` doluysa `groups` dizisinin son öğesi, adı arayüzde verilen "diğer" payıdır. */
export function groupCategories(bars: ChartBar[]) {
  // Çubuklar sıklığa göre gelir, birleştirme en küçük paydan başlar.
  const total = bars.reduce((sum, bar) => sum + bar.count, 0)
  let start = bars.length
  let count = 0
  while (start > maximumGroups) count += bars[--start].count
  if (start < bars.length) count += bars[--start].count
  while (start > 0) {
    const next = bars[start - 1].count
    if (next * 100 >= total * 4 || (count + next) * 10 > total) break
    count += next
    start--
  }
  if (bars.length - start < 2) return { groups: bars, rest: [] }
  const rest = bars.slice(start)
  const groups = [...bars.slice(0, start), { label: '', count }]
  return { groups, rest }
}

export function calendar(bars: ChartBar[]) {
  const days = new Map<string, number>()
  const months = new Map<string, number>()
  // Pazartesiden pazara kayıt sayıları.
  const weekdays = Array<number>(7).fill(0)
  for (const bar of bars) {
    const iso = dateKey(bar.label)
    // Bozuk tarihin yeri yoktur, "Tutarsız değerler" kontrolünde listelenir.
    if (!iso) continue
    const month = iso.slice(0, 7)
    days.set(iso, (days.get(iso) ?? 0) + bar.count)
    months.set(month, (months.get(month) ?? 0) + bar.count)
    weekdays[(new Date(iso).getUTCDay() + 6) % 7] += bar.count
  }
  const ordered = (counts: Map<string, number>) =>
    Array.from(counts.keys())
      .sort()
      .map((label) => ({ label, count: counts.get(label)! }))
  return { days: ordered(days), months: ordered(months), weekdays }
}

const dayLength = 86400000

/** Ayların sıra numarası. `2025-03` → 24302. */
const monthIndex = (iso: string) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1
const monthLabel = (index: number) =>
  `${String(Math.floor(index / 12)).padStart(4, '0')}-${String((index % 12) + 1).padStart(2, '0')}`
const dayLabel = (index: number) => new Date(index * dayLength).toISOString().slice(0, 10)

/** Tarihler yıllara yayılsa da en çok 32 aralık oluşur. */
export function timelineBins(items: ChartBar[], monthly: boolean) {
  const toIndex = monthly ? monthIndex : (iso: string) => Date.parse(iso) / dayLength
  const format = monthly ? monthLabel : dayLabel
  const first = toIndex(items[0].label)
  const last = toIndex(items[items.length - 1].label)
  const length = last - first + 1
  const step = Math.ceil(length / 32)
  const bins = Array.from({ length: Math.ceil(length / step) }, (_, i) => {
    const from = first + step * i
    const until = Math.min(last, from + step - 1)
    return { label: format(from) + (until === from ? '' : ' – ' + format(until)), count: 0 }
  })
  for (const item of items)
    bins[Math.floor((toIndex(item.label) - first) / step)].count += item.count
  return bins
}

/** Aylık sayıları yıllara toplar. Çok uzun aralıkta yıllar da birleşir. */
export function yearBins(months: ChartBar[]): ChartBar[] {
  const first = Number(months[0].label.slice(0, 4))
  const last = Number(months[months.length - 1].label.slice(0, 4))
  const step = Math.ceil((last - first + 1) / 32)
  const bins = Array.from({ length: Math.ceil((last - first + 1) / step) }, (_, i) => {
    const from = first + i * step
    const until = Math.min(last, from + step - 1)
    return { label: from === until ? String(from) : `${from} – ${until}`, count: 0 }
  })
  for (const { label, count } of months)
    bins[Math.floor((Number(label.slice(0, 4)) - first) / step)].count += count
  return bins
}

/**
 * Uzun dönemlerin toplamları: iki yıla kadar çeyrekler (`2025-1`), sonrasında yıllar.
 * Kayıtlar tek döneme sığıyorsa karşılaştıracak bir şey yoktur, boş döner.
 */
export function periodTotals(months: ChartBar[]): { unit: 'quarter' | 'year'; bins: ChartBar[] } {
  const index = (label: string) =>
    Number(label.slice(0, 4)) * 4 + Math.floor((Number(label.slice(5, 7)) - 1) / 3)
  const first = index(months[0].label)
  const length = index(months[months.length - 1].label) - first + 1
  if (length > 8) return { unit: 'year', bins: yearBins(months) }
  if (length < 2) return { unit: 'quarter', bins: [] }
  const bins = Array.from({ length }, (_, i) => ({
    label: `${String(Math.floor((first + i) / 4)).padStart(4, '0')}-${((first + i) % 4) + 1}`,
    count: 0,
  }))
  for (const { label, count } of months) bins[index(label) - first].count += count
  return { unit: 'quarter', bins }
}

/**
 * Zaman çizgisinin noktaları: iki aya kadar gün, üç yıla kadar hafta, sonrasında ay.
 * Haftalar ilk günden başlar. Sonda yarım kalan hafta düşüş gibi görünmesin diye çizilmez,
 * kaç gün kaldığı `leftover` ile döner.
 */
export function timeline(days: ChartBar[], months: ChartBar[]) {
  const first = Date.parse(days[0].label) / dayLength
  const span = Date.parse(days[days.length - 1].label) / dayLength - first + 1
  if (span > 3 * 366) {
    const start = monthIndex(months[0].label)
    const length = monthIndex(months[months.length - 1].label) - start + 1
    const bins = Array.from({ length }, (_, i) => {
      const month = monthLabel(start + i)
      return { from: month, to: month, count: 0 }
    })
    for (const { label, count } of months) bins[monthIndex(label) - start].count += count
    return { unit: 'month', bins, leftover: 0 } as const
  }
  const size = span > 62 ? 7 : 1
  const bins = Array.from({ length: Math.floor(span / size) }, (_, i) => ({
    from: dayLabel(first + i * size),
    to: dayLabel(first + i * size + size - 1),
    count: 0,
  }))
  for (const { label, count } of days) {
    const bin = bins[Math.floor((Date.parse(label) / dayLength - first) / size)]
    if (bin) bin.count += count
  }
  return { unit: size === 7 ? 'week' : 'day', bins, leftover: span % size } as const
}

export function lengthBars(counts: Map<number, number>): RangeBar[] {
  const lengths = [...counts.keys()].sort((a, b) => a - b)
  if (lengths.length <= 12) return lengths.map((n) => ({ from: n, to: n, count: counts.get(n)! }))
  const min = lengths[0]
  const { size, bars } = integerBins(min, lengths[lengths.length - 1])
  for (const [n, count] of counts) bars[Math.floor((n - min) / size)].count += count
  return bars
}

/** `value` ve altındaki değerlerin sayısı. */
export function cumulativeCount(sorted: number[], value: number) {
  let low = 0,
    high = sorted.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (sorted[mid] <= value) low = mid + 1
    else high = mid
  }
  return low
}
