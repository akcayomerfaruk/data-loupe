import { integerBins, outlierBounds } from './profile'
import type { NumericSummary, RangeBar } from './types'

const binCount = 16

function count(sorted: number[], edges: number[]): RangeBar[] {
  const bars = edges.slice(1).map((to, index) => ({ from: edges[index], to, count: 0 }))
  let bin = 0
  for (const value of sorted) {
    while (bin < bars.length - 1 && value >= bars[bin].to) bin++
    bars[bin].count++
  }
  return bars
}

/**
 * Logaritmik ölçekte eşit genişlikte aralıklar. Sıfır veya negatif değer varsa,
 * ya da bütün değerler aynıysa logaritmik ölçek kurulamaz ve `null` döner.
 * @param sorted Küçükten büyüğe sıralı değerler.
 */
export function logarithmicBars(sorted: number[]): RangeBar[] | null {
  const min = sorted[0]
  const max = sorted[sorted.length - 1]
  if (!(min > 0) || min === max) return null
  const start = Math.log(min)
  const width = (Math.log(max) - start) / binCount
  const edges = Array.from({ length: binCount + 1 }, (_, index) =>
    index === 0 ? min : index === binCount ? max : Math.exp(start + index * width),
  )
  return count(sorted, edges)
}

/**
 * Aykırı değer adayları dışındaki değerlerin dağılımı ve gizlenen aday sayısı.
 * Aday yoksa `null` döner.
 * @param sorted Küçükten büyüğe sıralı değerler.
 */
export function trimmedBars(
  sorted: number[],
  numeric: NumericSummary,
): { bars: RangeBar[]; hidden: number } | null {
  const bounds = outlierBounds(numeric, sorted.length)
  if (!bounds) return null
  const { lowerFence, upperFence } = bounds
  const kept = sorted.filter((value) => value >= lowerFence && value <= upperFence)
  const hidden = sorted.length - kept.length
  if (!hidden) return null
  const first = kept[0]
  const last = kept[kept.length - 1]
  if (Number.isSafeInteger(last - first + 1) && kept.every(Number.isInteger)) {
    const { size, bars } = integerBins(first, last)
    for (const value of kept) bars[Math.floor((value - first) / size)].count++
    return { bars, hidden }
  }
  // Aday bulunan uçta aralık sınırda biter, öbür uçta verinin kendisinde.
  const from = sorted[0] < lowerFence ? lowerFence : first
  const to = sorted[sorted.length - 1] > upperFence ? upperFence : last
  const edges = Array.from({ length: binCount + 1 }, (_, index) => {
    const fraction = index / binCount
    return from * (1 - fraction) + to * fraction
  })
  return { bars: count(kept, edges), hidden }
}

/** Uzun kuyruklu verilerde doğrusal ölçek kayıtların çoğunu tek çubuğa sıkıştırır. */
export function prefersLogarithm({ min, max, skewness }: NumericSummary) {
  return min > 0 && max / min >= 10 && (skewness ?? 0) >= 1
}

/** Bir değerin eksendeki yerini yüzde olarak veren işlev. */
export function scalePosition(min: number, max: number, logarithmic: boolean) {
  if (min === max) return () => 50
  if (logarithmic) {
    const start = Math.log(min)
    const span = Math.log(max) - start
    return (value: number) => (100 * (Math.log(value) - start)) / span
  }
  // Çok büyük sayıların farkı taşmasın diye önce küçültülür.
  const unit = Math.max(Math.abs(min), Math.abs(max))
  const span = max / unit - min / unit
  return (value: number) => (100 * (value / unit - min / unit)) / span
}

/** Çubuğun kapladığı aralığın sonu. Tam sayılarda `10 – 19` çubuğu 20'ye kadar sürer. */
const endOf = (bars: RangeBar[], index: number, whole: boolean) =>
  index < bars.length - 1 ? bars[index + 1].from : bars[index].to + (whole ? 1 : 0)

/** Eşit genişlikte çizilen çubuklarda bir değerin yatay yeri, yüzde olarak. */
export function barPosition(bars: RangeBar[], value: number, whole = false) {
  let index = bars.length - 1
  while (index > 0 && bars[index].from > value) index--
  const { from } = bars[index]
  const width = endOf(bars, index, whole) - from
  const inside = width > 0 ? (value - from + (whole ? 1 : 0)) / width : 1
  return (100 * (index + Math.max(0, Math.min(1, inside)))) / bars.length
}

/** `barPosition` işleminin tersi: yatay yerdeki değer, okunabilecek kadar yuvarlanmış. */
export function valueAt(bars: RangeBar[], place: number, whole = false) {
  const first = bars[0].from
  const last = bars[bars.length - 1].to
  if (place <= 0) return first
  if (place >= 100) return last
  const along = (place * bars.length) / 100
  const index = Math.min(bars.length - 1, Math.floor(along))
  const { from } = bars[index]
  const value = from + (along - index) * (endOf(bars, index, whole) - from)
  // Yazılan değer ile sayılan değer aynı olsun diye yuvarlama saymadan önce yapılır.
  const rounded = whole ? Math.floor(value) : Number(value.toPrecision(4))
  return Math.min(last, Math.max(first, rounded))
}

/** Eksende yazılacak en çok beş yuvarlak değer. */
export function axisTicks(min: number, max: number, logarithmic: boolean): number[] {
  if (min === max) return [min]
  if (logarithmic) {
    const first = Math.ceil(Math.log10(min) - 1e-9)
    const last = Math.floor(Math.log10(max) + 1e-9)
    if (last > first) {
      const step = Math.ceil((last - first + 1) / 4)
      return Array.from({ length: Math.floor((last - first) / step) + 1 }, (_, index) =>
        Number(`1e${first + index * step}`),
      )
    }
  }
  const approximate = max / 4 - min / 4
  const magnitude = 10 ** Math.floor(Math.log10(approximate))
  const step =
    magnitude * ([1, 2, 2.5, 5, 10].find((size) => size >= approximate / magnitude) ?? 10)
  const first = Math.ceil(min / step)
  return Array.from({ length: Math.floor(max / step) - first + 1 }, (_, index) =>
    Number(((first + index) * step).toPrecision(12)),
  )
}
