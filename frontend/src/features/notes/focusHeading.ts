import { focusPageHeading } from '../../components/focusPageHeading'

/** Not ekrandan kalkınca klavye odağı sayfanın başlığına döner. */
export function focusHeading() {
  queueMicrotask(() => {
    if (document.activeElement === document.body) focusPageHeading()
  })
}
