import { buildDataset, CsvError, parseCsv, type CsvFailure } from './csv'
import { ExcelError, readExcel } from './excel'
import { inspectAll, type FindingsReport } from './findings'
import {
  currentProfileVersion,
  profileData,
  type ProfileProgress,
  usesDecimalComma,
} from './profile'
import type { Dataset } from './types'

export type { FindingsReport }

/** Dosya açılırken gerçekten yapılan işler, sırasıyla. */
export const analysisSteps = ['read', 'types', 'statistics', 'findings'] as const
type AnalysisStep = (typeof analysisSteps)[number]

/** Süren adım. Satır ve sütun sayıları dosya okununca belli olur. */
export type AnalysisProgress = { step: AnalysisStep } & Partial<Omit<ProfileProgress, 'step'>>

export type AnalysisFailure = CsvFailure | ExcelError['failure'] | { code: 'unreadable' }
export type AnalysisRequest =
  { type: 'upload'; file: File; sheet?: string } | { type: 'refresh'; dataset: Dataset }
/** Excel dosyasında birden çok sayfa varsa sonuç yerine adları gelir. */
export type AnalysisResult = { dataset: Dataset; report?: FindingsReport } | { sheets: string[] }
export type AnalysisMessage = AnalysisProgress | AnalysisResult | { error: AnalysisFailure }

function decode(bytes: ArrayBuffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1254').decode(bytes)
  }
}

async function digest(bytes: BufferSource) {
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

export const isExcelName = (name: string) => /\.xls[xm]$/i.test(name)

/** Aynı dosyanın sayfaları ayrı veri setleridir: `satislar.xlsx` → `satislar - Ocak.xlsx`. */
const sheetFileName = (name: string, sheet: string) =>
  name.replace(/(\.\w+)$/, (extension) => ` - ${sheet}${extension}`)

async function readUpload(
  file: File,
  sheet: string | undefined,
  onProgress: (progress: AnalysisProgress) => void,
) {
  const bytes = await file.arrayBuffer()
  if (!isExcelName(file.name))
    return parseCsv(decode(bytes), await digest(bytes), file.name, { onProgress })
  const workbook = readExcel(new Uint8Array(bytes), sheet)
  if ('sheets' in workbook) return workbook
  const [header, ...rows] = workbook.rows
  const id =
    sheet === undefined
      ? await digest(bytes)
      : await digest(new TextEncoder().encode(`${await digest(bytes)}/${sheet}`))
  const name = sheet === undefined ? file.name : sheetFileName(file.name, sheet)
  // Excel'deki sayılar ondalık noktayla okunur, ayırıcı buna göre yazılır.
  return buildDataset({ id, name, delimiter: ',', header, rows }, { onProgress })
}

export async function analyzeUpload(
  file: File,
  onProgress: (progress: AnalysisProgress) => void,
  sheet?: string,
): Promise<AnalysisResult> {
  onProgress({ step: 'read' })
  const dataset = await readUpload(file, sheet, onProgress)
  if ('sheets' in dataset) return dataset
  onProgress({ step: 'findings', rows: dataset.rows.length, columns: dataset.columns.length })
  return { dataset, report: inspectAll(dataset) }
}

export function refreshProfile(dataset: Dataset): Dataset {
  const names = dataset.columns.map(({ name }) => name)
  const profile = profileData(names, dataset.rows, usesDecimalComma(dataset))
  return { ...dataset, ...profile, profileVersion: currentProfileVersion }
}

export const describeError = (error: unknown): AnalysisFailure =>
  error instanceof CsvError || error instanceof ExcelError ? error.failure : { code: 'unreadable' }
