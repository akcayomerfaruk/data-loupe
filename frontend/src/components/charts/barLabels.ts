import type { ChartBar, RangeBar } from '../../engine/types'
import type { I18n } from '../../i18n'

/** Sayısal aralıkları dile göre yazar. Komşu sınırlar ayırt edilecek kadar basamak alır. */
export function rangeLabels(
  { formatNumber, formatExact, formatDecimal, language }: I18n,
  bars: RangeBar[],
  discrete: boolean,
  /** Bütün aralıklar yeterince genişse sınırlar tam sayıya yuvarlanır. */
  rounded = false,
): ChartBar[] {
  if (discrete) return bars.map(({ from, count }) => ({ label: formatExact(from), count }))
  const [first] = bars
  if (bars.length === 1) {
    const { from, to, count } = first
    return [{ label: from === to ? formatNumber(from) : join(from, to, formatNumber), count }]
  }
  const width = (bars[bars.length - 1].to - first.from) / bars.length
  const digits = Math.min(16, Math.max(2, 1 - Math.floor(Math.log10(width))))
  const coarse = rounded && bars.every(({ from, to }) => from === to || to - from >= 10)
  const write = (value: number) => {
    if (coarse) return formatDecimal(value, 0)
    if (digits < 16) return formatDecimal(value, digits)
    return language === 'tr' ? String(value).replace('.', ',') : String(value)
  }
  return bars.map(({ from, to, count }) => ({
    label: from === to ? write(from) : join(from, to, write),
    count,
  }))
}

const join = (from: number, to: number, write: (value: number) => string) =>
  `${write(from)} – ${write(to)}`

/** Grafik yanındaki kısa sayı: 100 ve üstünde ondalık, milyondan sonra basamaklar yazılmaz. */
export function shortNumber({ formatNumber, formatDecimal, formatCompact }: I18n, value: number) {
  if (Math.abs(value) >= 1e6) return formatCompact(value)
  return Math.abs(value) >= 100 ? formatDecimal(value, 0) : formatNumber(value)
}
