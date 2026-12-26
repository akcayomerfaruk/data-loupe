const units = ['ı', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u']
const tens = ['', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı']

/** Rakamla yazılmış sayının okunuşuna uyan iyelik eki: 6,47 → ’si, 0,8 → ’i, 40 → ’ı. */
export function possessiveSuffix(written: string) {
  const digits = written.replace(/\D/g, '')
  const last = Number(digits.at(-1))
  const ten = /\d0$/.test(written) ? Number(digits.at(-2)) : 0
  const suffix = last ? units[last] : ten ? tens[ten] : digits.length > 2 ? 'ü' : units[0]
  return `’${suffix}`
}
