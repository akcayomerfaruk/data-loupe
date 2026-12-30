import Papa from 'papaparse'
import {
  currentProfileVersion,
  profileData,
  type ProfileProgress,
  usesDecimalComma,
} from './profile'
import type { Dataset } from './types'

/** Hatalı satırın yeri. Boş satırlar okunurken atlandığı için iki numara ayrıdır. */
export interface RowPosition {
  /** Başlıktan sonraki kaçıncı dolu satır (1'den başlar). Başlığın kendisinde 0. */
  row: number
  /** Tablo programında görünen satır numarası: başlık ve boş satırlar da sayılır. */
  sheetRow: number
}
export type CsvFailure =
  | { code: 'no-data' }
  /** `line`, tırnağın açıldığı satırın başıdır. `mark`, tırnağın bu metindeki yeridir. */
  | ({ code: 'malformed'; line: string; mark: number } & RowPosition)
  /** `cells`, hatalı satırın alanlarıdır. Çok uzun satırda sondakiler kalır. */
  | ({
      code: 'extra-fields'
      expected: number
      found: number
      delimiter: string
      cells: string[]
    } & RowPosition)

export class CsvError extends Error {
  constructor(readonly failure: CsvFailure) {
    super(failure.code)
    this.name = 'CsvError'
  }
}

/** Atlanan boş satırları da sayarak, `index` sıradaki dolu satırın dosyadaki yerini bulur. */
function sheetRowOf(text: string, delimiter: string, index: number) {
  let sheetRow = 0
  let filled = -1
  Papa.parse<string[]>(text, {
    delimiter,
    step: ({ data }, parser) => {
      sheetRow++
      if (data.length > 1 || data[0] !== '') filled++
      if (filled === index) parser.abort()
    },
  })
  return sheetRow
}

const excerptLength = 160
const shownCells = 6

/** Tırnağın açıldığı satır. Tırnaktan önceki uzun metin baştan kısaltılır. */
function excerpt(text: string, index: number) {
  const start = Math.max(
    text.lastIndexOf('\n', index - 1) + 1,
    index - Math.round((2 * excerptLength) / 3),
  )
  const end = text.slice(start, start + excerptLength).search(/[\r\n]/)
  const line = text.slice(start, end < 0 ? start + excerptLength : start + end)
  return { line, mark: index - start }
}

interface ParseOptions {
  isDemo?: boolean
  onProgress?: (progress: ProfileProgress) => void
}

export function parseCsv(
  text: string,
  id: string,
  name: string,
  options: ParseOptions = {},
): Dataset {
  const parsed = Papa.parse<string[]>(text, {
    skipEmptyLines: true,
    delimitersToGuess: [',', ';', '\t'],
  })
  let { data, errors } = parsed
  let delimiter = parsed.meta.delimiter
  if (
    !errors.some(({ code }) => code !== 'UndetectableDelimiter') &&
    errors.some(({ code }) => code === 'UndetectableDelimiter')
  ) {
    const fallbackDelimiter = text.includes('\x1f') ? '\x00' : '\x1f'
    const single = Papa.parse<string[]>(text, {
      skipEmptyLines: true,
      delimiter: fallbackDelimiter,
    })
    data = single.data
    errors = single.errors
    delimiter = ''
  }
  const error = errors.find(({ code }) => code !== 'UndetectableDelimiter')
  if (error) {
    // Papa boş satırları da sayar. Hatadan öncesi yeniden okunarak dolu satır sırası bulunur.
    const index = error.row ?? 0
    const row = index
      ? Papa.parse(text, {
          skipEmptyLines: true,
          delimiter: parsed.meta.delimiter,
          preview: index,
        }).data.length
      : 0
    // Papa tırnağın içindeki ilk harfin yerini verir.
    const quote = Math.max(0, (error.index ?? 1) - 1)
    throw new CsvError({ code: 'malformed', row, sheetRow: index + 1, ...excerpt(text, quote) })
  }

  const [header, ...sourceRows] = data
  const rows = sourceRows.map((row, index) => {
    if (row.length > header.length) {
      throw new CsvError({
        code: 'extra-fields',
        row: index + 1,
        sheetRow: sheetRowOf(text, parsed.meta.delimiter, index + 1),
        expected: header.length,
        found: row.length,
        delimiter,
        cells: row.slice(-shownCells).map((cell) => cell.slice(0, excerptLength)),
      })
    }
    return header.map((_, column) => row[column] ?? '')
  })
  return buildDataset({ id, name, delimiter, header, rows }, options)
}

/** Okunan tabloyu veri setine çevirir. CSV ve Excel aynı yoldan geçer. */
export function buildDataset(
  table: Pick<Dataset, 'id' | 'name' | 'delimiter' | 'rows'> & { header: string[] | undefined },
  { isDemo = false, onProgress }: ParseOptions = {},
): Dataset {
  const { id, name, delimiter, header, rows } = table
  if (!header?.some((value) => value.trim()) || !rows.length) {
    throw new CsvError({ code: 'no-data' })
  }
  const usedNames = new Set<string>()
  const names = header.map((value) => {
    const baseName = value.trim()
    if (!baseName) return ''
    let name = baseName
    let suffix = 2
    while (usedNames.has(name)) name = `${baseName} (${suffix++})`
    usedNames.add(name)
    return name
  })
  return {
    profileVersion: currentProfileVersion,
    id,
    name,
    isDemo,
    delimiter,
    rows,
    ...profileData(names, rows, usesDecimalComma({ delimiter }), onProgress),
  }
}
