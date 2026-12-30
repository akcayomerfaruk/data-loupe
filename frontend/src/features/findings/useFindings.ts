import { useEffect, useState } from 'react'
import type { Dataset } from '../../engine/types'
import { updateFindings, type FindingsReport } from '../../engine/findings'

/** Türü elle değiştirilen veri seti yeni bir nesnedir ama satırları aynıdır. */
const cache = new WeakMap<Dataset['rows'], { dataset: Dataset; report: FindingsReport }>()

/** Dosya açılırken bulunanları saklar, ekran aynı hesabı yeniden yapmaz. */
export function rememberFindings(dataset: Dataset, report: FindingsReport) {
  cache.set(dataset.rows, { dataset, report })
}

function knownFindings(dataset: Dataset) {
  const known = cache.get(dataset.rows)
  if (!known) return undefined
  if (known.dataset !== dataset)
    rememberFindings(dataset, updateFindings(known.report, known.dataset, dataset))
  return cache.get(dataset.rows)?.report
}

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
    if (cache.has(dataset.rows)) return
    const worker = new Worker(new URL('../../engine/findings.worker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = ({ data }: MessageEvent<FindingsReport>) => {
      rememberFindings(dataset, data)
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
    report: knownFindings(dataset),
    failed: failed === dataset,
    retry: () => {
      setFailed(undefined)
      retry((value) => value + 1)
    },
  }
}
