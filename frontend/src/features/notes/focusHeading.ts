/** Not ekrandan kalkınca klavye odağı sayfanın başlığına döner. */
export function focusHeading() {
  queueMicrotask(() => {
    if (document.activeElement === document.body)
      document.querySelector<HTMLElement>('.page-heading')?.focus({ preventScroll: true })
  })
}
