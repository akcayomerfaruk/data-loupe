import en from './en.json' with { type: 'json' }
import { possessiveSuffix } from './suffix'
import tr from './tr.json' with { type: 'json' }

export const languages = ['tr', 'en'] as const
export type Language = (typeof languages)[number]

type Leaves<Tree, Prefix extends string = ''> = {
  [Key in keyof Tree & string]: Tree[Key] extends string
    ? `${Prefix}${Key}`
    : Leaves<Tree[Key], `${Prefix}${Key}.`>
}[keyof Tree & string]

export type MessageKey = Leaves<typeof tr>
export type MessageValues = Record<string, string | number>

/** Henüz cümleye çevrilmemiş metin. Dil değişince yeniden yazılabilsin diye bu hâlde saklanır. */
export interface Message {
  key: MessageKey
  values?: MessageValues
}

const dictionaries = { tr, en }

const dateStyles = {
  /** 31 Ara 2025 */
  day: { day: 'numeric', month: 'short', year: 'numeric' },
  month: { month: 'short', year: 'numeric' },
  shortMonth: { month: 'short' },
  monthYear: { month: 'short', year: '2-digit' },
  fullDay: { dateStyle: 'full' },
  fullMonth: { month: 'long', year: 'numeric' },
  monthName: { month: 'long' },
  weekday: { weekday: 'short' },
  weekdayName: { weekday: 'long' },
} satisfies Record<string, Intl.DateTimeFormatOptions>
export type DateStyle = keyof typeof dateStyles

export interface I18n {
  language: Language
  /** Sıralama ve biçimlendirme için. */
  locale: string
  /** Kullanıcının yazdığı sayılarda ondalık ayırıcı virgül mü? */
  decimalComma: boolean
  /**
   * Metni yazar. Sayılar dile göre biçimlenir.
   * İngilizcede tekil ve çoğul biçimi `count` belirler.
   */
  t: (key: MessageKey, values?: MessageValues) => string
  text: (message: Message) => string
  /** Yer tutucuları doldurulmamış metin. Araya öğe koymak için `rich` kullanılır. */
  template: (key: MessageKey) => string
  formatNumber: (value: number) => string
  /** Yuvarlamadan, verideki basamaklarıyla. */
  formatExact: (value: number, digits?: number) => string
  formatDecimal: (value: number, fractionDigits: number) => string
  /** 1,5 Mn / 1.5M */
  formatCompact: (value: number) => string
  /** Tam olmayan oran hiçbir zaman %100, sıfır olmayan oran da %0 yazılmaz. */
  formatPercent: (value: number, total: number, fractionDigits?: number) => string
  /** Bir bütünün payı, cümle içinde: "%6,47’si". İngilizcede yalnızca yüzde. */
  formatShare: (value: number, total: number) => string
  /** Dosyadaki takvim günleri için, saat diliminden etkilenmez. */
  formatDate: (value: string | Date, style: DateStyle) => string
  /** Bir işlemin yapıldığı gün, cihazın saat dilimiyle. */
  formatTimestamp: (value: number, style?: 'medium' | 'long') => string
  /** Tarih alanına yazılan biçim. */
  formatDateInput: (iso: string) => string
}

function lookup(language: Language, key: MessageKey) {
  let node: unknown = dictionaries[language]
  for (const part of key.split('.')) node = (node as Record<string, unknown> | undefined)?.[part]
  return node as string | { one: string; other: string } | undefined
}

export function createI18n(language: Language): I18n {
  const turkish = language === 'tr'
  const locale = turkish ? 'tr-TR' : 'en-US'
  const plural = new Intl.PluralRules(locale)
  const numbers = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const smallNumbers = new Intl.NumberFormat(locale, { maximumSignificantDigits: 3 })
  const timestamps = {
    medium: new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }),
    long: new Intl.DateTimeFormat(locale, { dateStyle: 'long' }),
  }
  const dates = new Map<DateStyle, Intl.DateTimeFormat>()

  function formatNumber(value: number) {
    if (!Number.isFinite(value)) return '—'
    if (value !== 0 && Math.abs(value) < 0.01) return smallNumbers.format(value)
    return numbers.format(value)
  }

  function template(key: MessageKey, count?: string | number) {
    const entry = lookup(language, key) ?? key
    if (typeof entry === 'string') return entry
    return typeof count === 'number' && plural.select(count) === 'one' ? entry.one : entry.other
  }

  function t(key: MessageKey, values: MessageValues = {}) {
    return template(key, values.count).replace(/\{(\w+)\}/g, (placeholder, name: string) => {
      const value = values[name]
      if (value === undefined) return placeholder
      return typeof value === 'number' ? formatNumber(value) : value
    })
  }

  function formatPercent(value: number, total: number, fractionDigits = 2) {
    let percent = total ? (100 * value) / total : 0
    const unit = 10 ** fractionDigits
    if (value < total && percent > 100 - 0.5 / unit) percent = 100 - 1 / unit
    const written =
      percent > 0 && percent < 0.5 / unit
        ? smallNumbers.format(percent)
        : formatNumber(Math.round(percent * unit) / unit)
    return turkish ? `%${written}` : `${written}%`
  }

  return {
    language,
    locale,
    decimalComma: turkish,
    t,
    text: ({ key, values }) => t(key, values),
    template,
    formatNumber,
    formatExact: (value, digits = 17) =>
      value.toLocaleString(locale, { maximumSignificantDigits: digits }),
    formatDecimal: (value, fractionDigits) =>
      value.toLocaleString(locale, { maximumFractionDigits: fractionDigits }),
    formatCompact: (value) =>
      value.toLocaleString(locale, { notation: 'compact', maximumFractionDigits: 1 }),
    formatPercent,
    formatShare: (value, total) => {
      const percent = formatPercent(value, total)
      return turkish ? percent + possessiveSuffix(percent) : percent
    },
    formatDate: (value, style) => {
      let format = dates.get(style)
      if (!format) {
        format = new Intl.DateTimeFormat(locale, { ...dateStyles[style], timeZone: 'UTC' })
        dates.set(style, format)
      }
      return format.format(new Date(value))
    },
    formatTimestamp: (value, style = 'medium') => timestamps[style].format(value),
    formatDateInput: (iso) => (turkish ? iso.split('-').reverse().join('.') : iso),
  }
}
