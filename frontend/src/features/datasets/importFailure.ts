import { isExcelName, type AnalysisFailure } from '../../engine/analysis'
import type { RowPosition } from '../../engine/csv'
import type { Message } from '../../i18n'

export const maxFileSizeMb = 15
const megabyte = 1024 * 1024

export type ImportFailure =
  | AnalysisFailure
  | { code: 'not-started' | 'several' | 'not-supported' }
  | { code: 'too-large'; bytes: number }

/** Dosya okunmadan anlaşılan sorunlar. */
export function checkFiles(files: File[]): ImportFailure | null {
  if (files.length > 1) return { code: 'several' }
  const [file] = files
  if (!/\.csv$/i.test(file.name) && !isExcelName(file.name)) return { code: 'not-supported' }
  if (file.size > maxFileSizeMb * megabyte) return { code: 'too-large', bytes: file.size }
  return null
}

interface Explanation {
  title: Message
  text: Message
  tips: Message[]
}

const sheetRowTip = ({ row, sheetRow }: RowPosition): Message => ({
  key: sheetRow === row + 1 ? 'importFailure.tips.sheetRow' : 'importFailure.tips.sheetRowBlank',
  values: { row: sheetRow },
})

/** Sorunu, yerini ve ne yapılabileceğini anlatan metinler. */
export function explainFailure(failure: ImportFailure): Explanation {
  switch (failure.code) {
    case 'extra-fields': {
      const { row, expected, found, delimiter } = failure
      const separator = delimiter === ';' ? 'semicolon' : delimiter === '\t' ? 'tab' : 'comma'
      return {
        title: { key: 'importFailure.extraFields', values: { row } },
        text: { key: 'importFailure.extraFieldsText', values: { expected, found } },
        tips: [sheetRowTip(failure), { key: `importFailure.tips.${separator}` }],
      }
    }
    case 'malformed':
      return {
        title: failure.row
          ? { key: 'importFailure.quotes', values: { row: failure.row } }
          : { key: 'importFailure.headerQuotes' },
        text: { key: 'importFailure.quotesText' },
        tips: [
          ...(failure.row ? [sheetRowTip(failure)] : []),
          { key: 'importFailure.tips.doubleQuotes' },
        ],
      }
    case 'too-large':
      return {
        title: { key: 'importFailure.tooLarge', values: { limit: maxFileSizeMb } },
        text: {
          key: 'importFailure.tooLargeText',
          // Sınırı az aşan dosya "15 MB" görünmesin diye yukarı yuvarlanır.
          values: { size: Math.ceil((failure.bytes / megabyte) * 10) / 10 },
        },
        tips: [{ key: 'importFailure.tips.split' }],
      }
    case 'no-data':
      return {
        title: { key: 'importFailure.noData' },
        text: { key: 'importFailure.noDataText' },
        tips: [{ key: 'importFailure.tips.header' }],
      }
    case 'unreadable':
      return {
        title: { key: 'importFailure.unreadable' },
        text: { key: 'importFailure.unreadableText' },
        tips: [{ key: 'importFailure.tips.chooseAgain' }],
      }
    case 'excel-unreadable':
      return {
        title: { key: 'importFailure.excel' },
        text: { key: 'importFailure.excelText' },
        tips: [{ key: 'importFailure.tips.saveAgain' }],
      }
    case 'too-much':
      return {
        title: { key: 'importFailure.tooMuch' },
        text: { key: 'importFailure.tooMuchText' },
        tips: [{ key: 'importFailure.tips.split' }],
      }
    case 'not-started':
      return {
        title: { key: 'importFailure.notStarted' },
        text: { key: 'importFailure.notStartedText' },
        tips: [{ key: 'importFailure.tips.reload' }],
      }
    case 'several':
      return {
        title: { key: 'importFailure.several' },
        text: { key: 'importFailure.severalText' },
        tips: [{ key: 'importFailure.tips.chooseOne' }],
      }
    case 'not-supported':
      return {
        title: { key: 'importFailure.notSupported' },
        text: { key: 'importFailure.notSupportedText' },
        tips: [{ key: 'importFailure.tips.saveAsXlsx' }],
      }
  }
}
