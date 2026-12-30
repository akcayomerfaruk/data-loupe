export const reducesMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Betikle yapılan geçişler de stildekilerle aynı hızlanmayı kullanır. */
export const easeOut = () =>
  getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim()
