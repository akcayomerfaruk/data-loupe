import { useEffect, useState } from 'react'
import type { Dataset } from '../../engine/types'
import type { FindingsReport } from '../../engine/findings'

const cache = new WeakMap<Dataset, FindingsReport>()

/** Dosya açılırken bulunanları saklar, ekran aynı hesabı yeniden yapmaz. */
export function rememberFindings(dataset: Dataset, report: FindingsReport) {
  cache.set(dataset, report)
}

/** Bulgular daha önce hesaplandıysa verir, hesabı başlatmaz. */
export const knownFindings = (dataset: Dataset) => cache.get(dataset)

export interface Findings {
  /** Hesap sürerken ve yapılamadığında yoktur. */
  report?: FindingsReport
  failed: boolean
  retry: () => void
}

export function useFindings(dataset: Dataset): Findings {
  const [attempt, retry] = useState(0)
  const [failed, setFailed] = useState<Dataset>()
  const [, refresh] = useState(0)
  useEffect(() => {
    if (cache.has(dataset)) return
    const worker = new Worker(new URL('../../engine/findings.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = ({ data }: MessageEvent<FindingsReport>) => {
      cache.set(dataset, data)
      worker.terminate()
      refresh((value) => value + 1)
    }
    worker.onerror = () => {
      worker.terminate()
      setFailed(dataset)
    }
    worker.postMessage(dataset)
    return () => worker.terminate()
  }, [dataset, attempt])
  return {
    report: cache.get(dataset),
    failed: failed === dataset,
    retry: () => {
      setFailed(undefined)
      retry((value) => value + 1)
    },
  }
}
