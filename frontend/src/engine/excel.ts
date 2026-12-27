import { strFromU8, unzipSync } from 'fflate'

export class ExcelError extends Error {
  constructor(readonly failure: { code: 'excel-unreadable' | 'too-much' }) {
    super(failure.code)
    this.name = 'ExcelError'
  }
}

/** Sıkıştırılmış küçük bir dosya açılınca belleği doldurmasın. */
const maxUnpackedBytes = 200 * 1024 * 1024

// Bazı programlar etiketlerin önüne ad alanı yazar: `<x:row>`.
const element = (name: string) =>
  new RegExp(`<(?:\\w+:)?${name}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</(?:\\w+:)?${name}>)`, 'g')
const attribute = (name: string) => new RegExp(`(?:^|\\s)${name}=["']([^"']*)["']`)

const patterns = {
  relationship: element('Relationship'),
  sheet: element('sheet'),
  row: element('row'),
  cell: element('c'),
  item: element('si'),
  phonetic: element('rPh'),
  text: element('t'),
  cellFormats: element('cellXfs'),
  cellFormat: element('xf'),
  numberFormat: element('numFmt'),
  value: /<(?:\w+:)?v\b[^>]*>([^<]*)</,
  filled: /<(?:\w+:)?[vt]\b[^>/]*>[^<]/,
  date1904: /<(?:\w+:)?workbookPr\b[^>]*\bdate1904=["'](?:1|true)["']/,
}
const attributes = {
  id: attribute('Id'),
  type: attribute('Type'),
  target: attribute('Target'),
  name: attribute('name'),
  state: attribute('state'),
  relation: attribute('\\w+:id'),
  reference: attribute('r'),
  style: attribute('s'),
  kind: attribute('t'),
  formatId: attribute('numFmtId'),
  formatCode: attribute('formatCode'),
}
const read = (source: string, pattern: RegExp) => pattern.exec(source)?.[1]

const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
function decode(text: string) {
  const plain = text.includes('&')
    ? text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) =>
        name
          ? (entities[name] ?? whole)
          : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(decimal)),
      )
    : text
  // Excel, XML'de yazılamayan karakterleri böyle saklar: `_x000D_`.
  return plain.includes('_x')
    ? plain.replace(/_x([\da-f]{4})_/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    : plain
}

/** Biçimli metin parça parça yazılır. Japonca okunuşlar metnin parçası değildir. */
function readText(source: string) {
  let text = ''
  for (const [, , part] of source.replace(patterns.phonetic, '').matchAll(patterns.text))
    text += part ?? ''
  return decode(text)
}

type NumberKind = 'number' | 'date' | 'time' | 'duration'

function builtInKind(id: number): NumberKind {
  if (id === 46) return 'duration'
  if ([18, 19, 20, 21, 32, 33, 34, 35, 45, 47, 55, 56].includes(id)) return 'time'
  if ((id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 50 && id <= 58)) return 'date'
  return 'number'
}

/** Excel tarihi sayı olarak saklar. Tarih olduğunu yalnızca hücrenin biçimi söyler. */
function customKind(code: string): NumberKind {
  const [first] = code.replace(/"[^"]*"|\\.|[_*]./g, '').split(';')
  if (/\[(?:h+|m+|s+)\]/i.test(first)) return 'duration'
  const letters = first.replace(/\[[^\]]*\]/g, '').replace(/general|AM\/PM|A\/P/gi, '')
  if (/[yd]/i.test(letters)) return 'date'
  if (/[hs]/i.test(letters)) return 'time'
  return /m/i.test(letters) ? 'date' : 'number'
}

function readStyles(source: string): NumberKind[] {
  const custom = new Map<string, NumberKind>()
  for (const [, tag] of source.matchAll(patterns.numberFormat)) {
    const id = read(tag, attributes.formatId)
    if (id) custom.set(id, customKind(decode(read(tag, attributes.formatCode) ?? '')))
  }
  const [formats] = source.matchAll(patterns.cellFormats)
  return Array.from((formats?.[2] ?? '').matchAll(patterns.cellFormat), ([, tag]) => {
    const id = read(tag, attributes.formatId) ?? '0'
    return custom.get(id) ?? builtInKind(Number(id))
  })
}

const pad = (value: number) => String(value).padStart(2, '0')
const daySeconds = 86400
const lastDay = 2958465

function writeTime(seconds: number) {
  const rest = seconds % 60
  const clock = `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}`
  return rest ? `${clock}:${pad(rest)}` : clock
}

/** Sayıyı Excel'in gösterdiği 15 basamakla yazar: 0,1 + 0,2 toplamı 0.3 kalır. */
function writeNumber(value: number) {
  const text = String(Number(value.toPrecision(15)))
  return text.includes('e')
    ? value.toLocaleString('en-US', { useGrouping: false, maximumSignificantDigits: 15 })
    : text
}

function writeValue(raw: string, kind: NumberKind, date1904: boolean) {
  const value = Number(raw)
  if (!raw.trim() || !Number.isFinite(value)) return raw
  if (kind === 'number' || value < 0) return writeNumber(value)
  const seconds = Math.round(value * daySeconds)
  if (kind === 'duration') return writeTime(seconds)
  if (kind === 'time' || seconds < daySeconds) return writeTime(seconds % daySeconds)
  const day = Math.floor(seconds / daySeconds) + (date1904 ? 1462 : 0)
  if (day > lastDay) return writeNumber(value)
  // Excel 1900'ü artık yıl sayar, 1 Mart 1900'den önceki günler bir kayar.
  const date = new Date(Date.UTC(1899, 11, day < 60 ? 31 : 30) + day * daySeconds * 1000)
  const written = date.toISOString().slice(0, 10)
  const time = seconds % daySeconds
  return time ? `${written} ${writeTime(time)}` : written
}

/** `BC12` → 54 (sıfırdan başlar). */
function columnOf(reference: string) {
  let column = 0
  for (const letter of reference) {
    const code = letter.charCodeAt(0) - 64
    if (code < 1 || code > 26) break
    column = column * 26 + code
  }
  return column - 1
}

interface Context {
  strings: string[]
  kinds: NumberKind[]
  date1904: boolean
}

function readCell(tag: string, content: string, { strings, kinds, date1904 }: Context) {
  const type = read(tag, attributes.kind)
  if (type === 'inlineStr') return readText(content)
  const raw = read(content, patterns.value) ?? ''
  if (type === 's') return strings[Number(raw)] ?? ''
  if (type === 'b') return raw === '1' ? 'TRUE' : 'FALSE'
  // ISO tarihindeki gece yarısı, saat yazılmamış demektir.
  if (type === 'd') return raw.replace(/T00:00(?::00(?:\.0+)?)?Z?$/, '').replace('T', ' ')
  if (type === 'str' || type === 'e') return decode(raw)
  return writeValue(raw, kinds[Number(read(tag, attributes.style) ?? 0)] ?? 'number', date1904)
}

/** Boş satırlar ile baştaki ve sondaki boş sütunlar atılır, bütün satırlar aynı uzunluktadır. */
function readRows(source: string, context: Context) {
  const rows: string[][] = []
  let first = Infinity
  let last = -1
  for (const [, , content] of source.matchAll(patterns.row)) {
    if (!content) continue
    const row: string[] = []
    let next = 0
    for (const [, tag, cell] of content.matchAll(patterns.cell)) {
      const reference = read(tag, attributes.reference)
      const column = reference ? columnOf(reference) : next
      next = column + 1
      const value = cell ? readCell(tag, cell, context) : ''
      if (!value) continue
      row[column] = value
      first = Math.min(first, column)
      last = Math.max(last, column)
    }
    if (row.length) rows.push(row)
  }
  return rows.map((row) => Array.from({ length: last - first + 1 }, (_, i) => row[first + i] ?? ''))
}

function openArchive(bytes: Uint8Array) {
  let unpacked = 0
  return (wanted: (name: string) => boolean) => {
    const files = unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        if (!wanted(name)) return false
        unpacked += originalSize
        if (unpacked > maxUnpackedBytes) throw new ExcelError({ code: 'too-much' })
        return true
      },
    })
    return (name: string) => (name in files ? strFromU8(files[name]) : '')
  }
}

/** `xl/workbook.xml` dosyasının bağlantıları. Yollar o dosyaya göredir. */
function readRelations(source: string, folder: string) {
  return Array.from(source.matchAll(patterns.relationship), ([, tag]) => {
    const target = decode(read(tag, attributes.target) ?? '')
    const path = target.startsWith('/') ? target.slice(1) : folder + target
    return {
      id: read(tag, attributes.id),
      type: read(tag, attributes.type)?.split('/').pop(),
      path: path.replace(/[^/]+\/\.\.\//g, '').replace(/(^|\/)\.\//g, '$1'),
    }
  })
}

export type Workbook = { rows: string[][] } | { sheets: string[] }

/**
 * Excel dosyasını okur. Dolu ve görünen birden çok sayfa varsa önce adlarını döndürür,
 * hangisinin açılacağını kullanıcı seçer.
 */
export function readExcel(bytes: Uint8Array, sheet?: string): Workbook {
  try {
    const unpack = openArchive(bytes)
    const relationsFile = (name: string) => name.endsWith('.rels')
    const links = unpack(relationsFile)
    const root = readRelations(links('_rels/.rels'), '')
    const workbook = root.find(({ type }) => type === 'officeDocument')?.path ?? 'xl/workbook.xml'
    const folder = workbook.slice(0, workbook.lastIndexOf('/') + 1)
    const relations = readRelations(
      links(`${folder}_rels/${workbook.slice(folder.length)}.rels`),
      folder,
    )
    const pathOf = (type: string) => relations.find((relation) => relation.type === type)?.path
    const shared = pathOf('sharedStrings')
    const styles = pathOf('styles')
    const parts = unpack((name) => [workbook, shared, styles].includes(name))
    const book = parts(workbook)

    const sheets = Array.from(book.matchAll(patterns.sheet), ([, tag]) => {
      const relation = relations.find(({ id }) => id === read(tag, attributes.relation))
      return {
        name: decode(read(tag, attributes.name) ?? ''),
        path: relation?.type === 'worksheet' ? relation.path : null,
        visible: !read(tag, attributes.state)?.toLowerCase().includes('hidden'),
      }
    }).filter(({ path, visible, name }) => path && visible && (sheet ?? name) === name)
    if (!sheets.length) throw new ExcelError({ code: 'excel-unreadable' })

    const content = unpack((name) => sheets.some(({ path }) => path === name))
    const filled = sheets.filter(({ path }) => patterns.filled.test(content(path!)))
    if (filled.length > 1) return { sheets: filled.map(({ name }) => name) }
    if (!filled.length) return { rows: [] }
    const strings = shared
      ? Array.from(parts(shared).matchAll(patterns.item), ([, , item]) => readText(item ?? ''))
      : []
    const kinds = styles ? readStyles(parts(styles)) : []
    const context = { strings, kinds, date1904: patterns.date1904.test(book) }
    return { rows: readRows(content(filled[0].path!), context) }
  } catch (error) {
    // Parolalı ve eski (.xls) dosyalar zip değildir, zip okuyucu hata verir.
    throw error instanceof ExcelError ? error : new ExcelError({ code: 'excel-unreadable' })
  }
}
