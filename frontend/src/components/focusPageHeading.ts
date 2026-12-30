/** Odaklanacak öğe kalmayınca klavye ve ekran okuyucu sayfanın başlığından sürer. */
export const focusPageHeading = () =>
  document.querySelector<HTMLElement>('.page-heading')?.focus({ preventScroll: true })
