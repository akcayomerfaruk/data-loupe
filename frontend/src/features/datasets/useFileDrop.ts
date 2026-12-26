import { useEffect, useEffectEvent, useState } from 'react'

/**
 * Sayfanın herhangi bir yerine bırakılan dosyayı alır. `null` verilirse dosya alınmaz,
 * ama tarayıcının bırakılan dosyayı sayfanın yerine açması yine engellenir.
 * `active` kapalıysa dosyayı önde açılan pencere bekliyordur.
 * @returns Şu anda sayfanın üstünde dosya sürükleniyor mu?
 */
export function useFileDrop(onFiles: ((files: File[]) => void) | null, active = true) {
  const [dragging, setDragging] = useState(false)
  const accepts = onFiles !== null
  const receive = useEffectEvent((files: File[]) => onFiles?.(files))

  useEffect(() => {
    if (!active) return
    const hasFiles = (event: DragEvent) => Boolean(event.dataTransfer?.types.includes('Files'))
    function over(event: DragEvent) {
      if (!hasFiles(event) || !event.dataTransfer) return
      event.preventDefault()
      event.dataTransfer.dropEffect = accepts ? 'copy' : 'none'
      setDragging(accepts)
    }
    function leave(event: DragEvent) {
      if (!event.relatedTarget) setDragging(false)
    }
    function drop(event: DragEvent) {
      if (!hasFiles(event)) return
      event.preventDefault()
      setDragging(false)
      const files = Array.from(event.dataTransfer?.files ?? [])
      if (files.length) receive(files)
    }
    window.addEventListener('dragover', over)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', over)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [accepts, active])

  return dragging && accepts && active
}
