import { useEffect } from 'react'

/** Kaydedilmemiş değişiklik varken sekme kapatılırsa tarayıcının sorusunu açar. */
export function useLeaveWarning(unsaved: boolean) {
  useEffect(() => {
    if (!unsaved) return
    function confirmLeaving(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', confirmLeaving)
    return () => window.removeEventListener('beforeunload', confirmLeaving)
  }, [unsaved])
}
