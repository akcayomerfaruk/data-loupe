import { startTransition, useEffect, useState } from 'react'

/** Bu anahtarla çizilen ekran görününce `true` olur. Uzun süren kısım ondan sonra hesaplanır. */
export function usePainted(key: string) {
  const [painted, setPainted] = useState('')
  useEffect(() => {
    let timer: number
    const frame = requestAnimationFrame(() => {
      timer = window.setTimeout(() => startTransition(() => setPainted(key)))
    })
    return () => {
      cancelAnimationFrame(frame)
      window.clearTimeout(timer)
    }
  }, [key])
  return painted === key
}
