import { isMissingMarker } from './text'

/** Gün yazımı: 2025-01-31, 31.01.2025 veya 31/01/2025. */
export type DateFormat = 'iso' | '.' | '/'

interface WrittenDate {
  format: DateFormat
  /** Yıl-ay-gün. `problem` varsa böyle bir gün veya saat yoktur. */
  day: string
  time: string
  monthNumber: number
  dayNumber: number
  problem: 'month' | 'day' | 'time' | null
}

const written =
  /^(?:(\d{4})-(\d{2})-(\d{2})|(\d{2})([./])(\d{2})\5(\d{4}))(?:(?:T| +)(\d{1,2}):(\d{2})(?::(\d{2}(?:\.\d+)?))?(?:Z|[+-]\d{2}:?\d{2})?)?$/

function daysInMonth(year: number, month: number) {
  if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28
  return month === 4 || month === 6 || month === 9 || month === 11 ? 30 : 31
}

/** Tarih gibi yazılmış değeri okur. Saat dilimi çevrilmez, gün dosyada yazıldığı gibi kalır. */
export function readDate(value: string): WrittenDate | null {
  const match = written.exec(value)
  if (!match) return null
  const [, isoYear, isoMonth, isoDay, localDay, mark, localMonth, localYear] = match
  const [, , , , , , , , hour = '0', minute = '00', second = '00'] = match
  const year = isoYear ?? localYear
  const month = isoMonth ?? localMonth
  const day = isoDay ?? localDay
  const monthNumber = Number(month)
  const dayNumber = Number(day)
  let problem: WrittenDate['problem'] = null
  if (monthNumber < 1 || monthNumber > 12) problem = 'month'
  else if (dayNumber < 1 || dayNumber > daysInMonth(Number(year), monthNumber)) problem = 'day'
  else if (Number(hour) > 23 || Number(minute) > 59 || Number(second) >= 60) problem = 'time'
  return {
    format: isoYear ? 'iso' : (mark as '.' | '/'),
    day: `${year}-${month}-${day}`,
    time: `${hour.padStart(2, '0')}:${minute}:${second}`,
    monthNumber,
    dayNumber,
    problem,
  }
}

/** Geçerli tarihin günü (yıl-ay-gün), değilse `null`. */
export function dateKey(value: string) {
  const date = readDate(value)
  return date && !date.problem ? date.day : null
}

/** Metin olarak sıralanınca zaman sırasını veren anahtar. */
export function dateTimeKey(value: string) {
  const date = readDate(value)
  return date && !date.problem ? `${date.day}T${date.time}` : null
}

export function writeDate(iso: string, format: DateFormat) {
  return format === 'iso' ? iso : iso.split('-').reverse().join(format)
}

/**
 * Dolu değerlerin en az %90'ı aynı biçimde yazılmış geçerli tarihse o biçim, değilse `null`.
 * "N/A" gibi eksik işaretleri orana katılmaz.
 * @param counts Kırpılmış değerlerin kayıt sayıları.
 */
export function mainDateFormat(counts: ReadonlyMap<string, number>): DateFormat | null {
  let present = 0
  for (const [value, count] of counts) if (!isMissingMarker(value)) present += count
  const allowed = present / 10
  const formats: Record<DateFormat, number> = { iso: 0, '.': 0, '/': 0 }
  let invalid = 0
  for (const [value, count] of counts) {
    if (isMissingMarker(value)) continue
    const date = readDate(value)
    // 01/13/2025 ay/gün sırasını gösterir. Öbür değerlerin gün/ay olduğu da kesin değildir.
    if (date?.format === '/' && date.problem === 'month' && date.monthNumber <= 31) return null
    if (date && !date.problem) formats[date.format] += count
    else if ((invalid += count) > allowed) return null
  }
  for (const format of ['iso', '.', '/'] as const)
    if (present && formats[format] * 10 >= present * 9) return format
  return null
}
