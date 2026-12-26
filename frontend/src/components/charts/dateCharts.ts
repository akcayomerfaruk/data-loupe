import {
  periodTotals,
  timeline,
  timelineBins,
  yearBins,
  type calendar,
} from '../../engine/chartData'
import type { ChartBar } from '../../engine/types'
import type { I18n } from '../../i18n'

const firstMonday = Date.UTC(2024, 0, 1)
/** Aylık çubukların okunabildiği en uzun aralık. */
const maximumMonths = 32

export interface DateChart {
  id: 'days' | 'months' | 'years' | 'weekdays' | 'timeline'
  title: string
  line?: boolean
  bars: ChartBar[]
  ticks: { bars: string[] } | { edges: string[] }
  summary: string
  /** Grafikte yer almayan kayıtlar. Yoksa boştur. */
  note: string
  /** Çubuk başına ortalama kayıt. Karşılaştıracak kadar çubuk yoksa bulunmaz. */
  average?: number
  /** En yüksek ve en düşük çubuk. */
  marked?: number[]
  /** Çizgi grafiğinin altındaki çeyrek veya yıl toplamları. */
  totals?: ChartBar[]
}

/** Bundan çok toplam yan yana okunmaz. */
const maximumTotals = 8
/** En yüksek ve en düşük çubuğun sayıları bundan sık çubukta birbirine değer. */
const maximumMarkedBars = 20

/** Tarih sütununun grafikleri: aylar (veya günler, yıllar), haftanın günleri ve zaman çizgisi. */
export function dateCharts(
  i18n: I18n,
  { days, months, weekdays }: ReturnType<typeof calendar>,
  present: number,
): DateChart[] {
  const { t, formatDate, formatNumber, locale } = i18n
  const total = weekdays.reduce((sum, count) => sum + count, 0)
  const undated = present - total
  const unreadable = undated ? t('charts.undated', { count: undated }) : ''
  const oneYear = months[0].label.slice(0, 4) === months[months.length - 1].label.slice(0, 4)
  // Türkçede ay ve gün adları cümle içinde küçük harfle yazılır.
  const inSentence = (text: string) =>
    i18n.language === 'tr' ? text.toLocaleLowerCase(locale) : text

  function peakSentence(
    key: 'peakMonth' | 'peakDay' | 'peakYear',
    bars: ChartBar[],
    write: (label: string, index: number) => string,
  ) {
    const maximum = bars.reduce((most, { count }) => Math.max(most, count), 0)
    const peaks = bars.filter(({ count }) => count === maximum).length
    const records = t('common.records', { count: maximum })
    if (peaks > 1) return t('charts.tied', { count: peaks, records })
    const index = bars.findIndex(({ count }) => count === maximum)
    return t(`charts.${key}`, { name: write(bars[index].label, index), records })
  }
  const chart = (
    id: DateChart['id'],
    title: string,
    content: Omit<DateChart, 'id' | 'title' | 'note'> & { note?: string },
  ): DateChart => ({ id, title, note: unreadable, ...content })

  function compared(bars: ChartBar[]): Pick<DateChart, 'average' | 'marked'> {
    if (bars.length < 3) return {}
    const counts = bars.map(({ count }) => count)
    const peak = counts.indexOf(Math.max(...counts))
    const low = counts.indexOf(Math.min(...counts))
    return {
      average: counts.reduce((sum, count) => sum + count, 0) / bars.length,
      marked: bars.length > maximumMarkedBars || low === peak ? [peak] : [peak, low],
    }
  }

  const charts: DateChart[] = []
  const monthly = timelineBins(months, true)
  if (months.length === 1) {
    const bins = timelineBins(days, false)
    charts.push(
      chart('days', t('charts.byDay'), {
        bars: bins.map(({ label, count }) => ({ label: formatDate(label, 'day'), count })),
        ticks: { bars: bins.map(({ label }) => String(Number(label.slice(8)))) },
        summary: peakSentence('peakDay', bins, (label) => formatDate(label, 'day')),
        ...compared(bins),
      }),
    )
  } else if (monthly.length <= maximumMonths && !monthly[0].label.includes(' – ')) {
    charts.push(
      chart('months', t('charts.byMonth'), {
        bars: monthly.map(({ label, count }) => ({ label: formatDate(label, 'fullMonth'), count })),
        ticks: {
          bars: monthly.map(({ label }) => formatDate(label, oneYear ? 'shortMonth' : 'monthYear')),
        },
        summary: peakSentence('peakMonth', monthly, (label) =>
          oneYear ? inSentence(formatDate(label, 'monthName')) : formatDate(label, 'fullMonth'),
        ),
        ...compared(monthly),
      }),
    )
  } else {
    const years = yearBins(months)
    charts.push(
      chart('years', t('charts.byYear'), {
        bars: years,
        ticks: { bars: years.map(({ label }) => label.slice(0, 4)) },
        summary: peakSentence('peakYear', years, (label) => label),
        ...compared(years),
      }),
    )
  }
  if (days.length > 1) {
    const day = (index: number, style: 'weekday' | 'weekdayName') =>
      formatDate(new Date(firstMonday + index * 86400000), style)
    const bars = weekdays.map((count, index) => ({ label: day(index, 'weekdayName'), count }))
    charts.push(
      chart('weekdays', t('charts.byWeekday'), {
        bars,
        ticks: { bars: weekdays.map((_, index) => day(index, 'weekday')) },
        summary: peakSentence('peakDay', bars, inSentence),
        marked: compared(bars).marked?.slice(0, 1),
      }),
    )
  }
  if (months.length > 1) {
    const { unit, bins, leftover } = timeline(days, months)
    const counts = bins.map(({ count }) => count)
    const style = unit === 'month' ? 'fullMonth' : 'day'
    const edge = (label: string) =>
      formatDate(label, oneYear ? 'monthName' : unit === 'month' ? 'month' : 'day')
    const middle = bins[Math.floor(bins.length / 2)]
    const totals = periodTotals(months)
    // Ana grafik zaten yıllardan oluşuyorsa aynı toplamlar yinelenmez.
    const repeated = totals.unit === 'year' && charts.some(({ id }) => id === 'years')
    const totalName = (label: string) => {
      if (totals.unit === 'year') return label
      const [year, number] = label.split('-')
      return t(oneYear ? 'charts.quarter' : 'charts.quarterOfYear', { year, number })
    }
    charts.push(
      chart('timeline', t('charts.timeline'), {
        line: true,
        bars: bins.map(({ from, to, count }) => ({
          label: [...new Set([from, to])].map((value) => formatDate(value, style)).join(' – '),
          count,
        })),
        ticks: { edges: [bins[0].from, middle.from, bins[bins.length - 1].to].map(edge) },
        summary: t(`charts.${unit}Range`, {
          min: formatNumber(Math.min(...counts)),
          max: formatNumber(Math.max(...counts)),
        }),
        note: [unreadable, leftover ? t('charts.leftover', { count: leftover }) : '']
          .filter(Boolean)
          .join(' '),
        totals:
          repeated || totals.bins.length > maximumTotals
            ? []
            : totals.bins.map(({ label, count }) => ({ label: totalName(label), count })),
      }),
    )
  }
  return charts
}
