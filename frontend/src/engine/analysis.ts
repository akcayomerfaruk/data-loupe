import { CsvError, parseCsv, type CsvFailure } from './csv'
import { inspectAll, type FindingsReport } from './findings'
import { currentProfileVersion, profileData, type ProfileProgress } from './profile'
import type { Dataset } from './types'

export type { FindingsReport }

/** Dosya açılırken gerçekten yapılan işler, sırasıyla. */
export const analysisSteps = ['read', 'types', 'statistics', 'findings'] as const
export type AnalysisStep = (typeof analysisSteps)[number]

/** Süren adım. Satır ve sütun sayıları dosya okununca belli olur. */
export type AnalysisProgress = { step: AnalysisStep } & Partial<Omit<ProfileProgress, 'step'>>

export type AnalysisFailure = CsvFailure | { code: 'unreadable' }
export type AnalysisRequest = { type: 'upload'; file: File } | { type: 'refresh'; dataset: Dataset }
export type AnalysisMessage =
  AnalysisProgress | { dataset: Dataset; report?: FindingsReport } | { error: AnalysisFailure }

function decode(bytes: ArrayBuffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1254').decode(bytes)
  }
}

export async function analyzeUpload(file: File, onProgress: (progress: AnalysisProgress) => void) {
  onProgress({ step: 'read' })
  const bytes = await file.arrayBuffer()
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  const id = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  )
  const dataset = parseCsv(decode(bytes), id, file.name, { onProgress })
  onProgress({ step: 'findings', rows: dataset.rows.length, columns: dataset.columns.length })
  return { dataset, report: inspectAll(dataset) }
}

export function refreshProfile(dataset: Dataset): Dataset {
  const names = dataset.columns.map(({ name }) => name)
  const profile = profileData(names, dataset.rows, dataset.delimiter !== ',')
  return { ...dataset, ...profile, profileVersion: currentProfileVersion }
}

export const describeError = (error: unknown): AnalysisFailure =>
  error instanceof CsvError ? error.failure : { code: 'unreadable' }
