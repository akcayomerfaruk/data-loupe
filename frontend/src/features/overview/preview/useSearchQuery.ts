import { useDeferredValue, useEffect, useState } from 'react'
import { prepareSearch } from '../../../engine/search'
import type { Dataset } from '../../../engine/types'

/** Bir karede (16 ms) çizime de yer kalsın diye hazırlığa ayrılan süre. */
const slice = 10

/**
 * Tabloda aranacak metin, yazılandan biraz geriden gelir. İlk harfte bütün satırlar aramaya
 * hazırlanır. Büyük dosyada ekran donmasın diye bu iş küçük parçalarla yapılır.
 */
export function useSearchQuery(dataset: Dataset, search: string) {
  const deferred = useDeferredValue(search)
  const [ready, setReady] = useState<Dataset['rows']>()
  const wanted = search !== '' && ready !== dataset.rows
  useEffect(() => {
    if (!wanted) return
    let timer: number
    const work = () => {
      const end = performance.now() + slice
      if (prepareSearch(dataset, () => performance.now() > end)) setReady(dataset.rows)
      else timer = window.setTimeout(work)
    }
    timer = window.setTimeout(work)
    return () => window.clearTimeout(timer)
  }, [dataset, wanted])
  return ready === dataset.rows ? deferred : ''
}
