import AnalyzeWorker from '../../engine/analysis.worker?worker'
import type {
  AnalysisFailure,
  AnalysisMessage,
  AnalysisProgress,
  AnalysisRequest,
  FindingsReport,
} from '../../engine/analysis'
import { currentProfileVersion } from '../../engine/profile'
import type { Dataset } from '../../engine/types'
import { hasValidDatasetProfile, storage } from '../../storage'

export class AnalysisError extends Error {
  constructor(readonly failure: AnalysisFailure | { code: 'not-started' }) {
    super(failure.code)
    this.name = 'AnalysisError'
  }
}

interface Options {
  signal?: AbortSignal
  onProgress?: (progress: AnalysisProgress) => void
}

function analyze(request: AnalysisRequest, { signal, onProgress }: Options = {}) {
  return new Promise<{ dataset: Dataset; report?: FindingsReport }>((resolve, reject) => {
    signal?.throwIfAborted()
    const worker = new AnalyzeWorker()
    const cancel = () => {
      worker.terminate()
      reject(signal?.reason)
    }
    const stop = () => {
      worker.terminate()
      signal?.removeEventListener('abort', cancel)
    }
    const fail = () => {
      stop()
      reject(new AnalysisError({ code: 'not-started' }))
    }
    signal?.addEventListener('abort', cancel, { once: true })
    worker.onmessage = ({ data }: MessageEvent<AnalysisMessage>) => {
      if ('step' in data) {
        onProgress?.(data)
        return
      }
      stop()
      if ('dataset' in data) resolve(data)
      else reject(new AnalysisError(data.error))
    }
    worker.onerror = fail
    worker.onmessageerror = fail
    worker.postMessage(request)
  })
}

export const analyzeFile = (file: File, options: Options) =>
  analyze({ type: 'upload', file }, options)

export async function loadAnalyzedDataset(id: string) {
  const stored = await storage.readDataset(id)
  if (!stored) return undefined
  if ((stored.profileVersion ?? 0) >= currentProfileVersion && hasValidDatasetProfile(stored))
    return stored
  const { dataset: refreshed } = await analyze({ type: 'refresh', dataset: stored })
  await storage.saveDatasetProfile(refreshed).catch(() => {
    // Keep the corrected in-memory profile available if the browser cannot cache it yet.
  })
  return refreshed
}
