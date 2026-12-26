export interface TextPart {
  text: string
  different: boolean
}

/** Değerin, yaygın yazımdan ayrılan harfleri. Boşluk farkı için aradaki kısım işaretlenir. */
export function markDifference(value: string, usual: string): TextPart[] {
  const letters = Array.from(value)
  const others = Array.from(usual)
  let different: boolean[]
  if (letters.length === others.length)
    different = letters.map((letter, index) => letter !== others[index])
  else {
    const shorter = Math.min(letters.length, others.length)
    let start = 0
    while (start < shorter && letters[start] === others[start]) start++
    let end = 0
    while (end < shorter - start && letters.at(-1 - end) === others.at(-1 - end)) end++
    different = letters.map((_, index) => index >= start && index < letters.length - end)
  }
  const parts: TextPart[] = []
  letters.forEach((letter, index) => {
    const last = parts.at(-1)
    if (last && last.different === different[index]) last.text += letter
    else parts.push({ text: letter, different: different[index] })
  })
  return parts
}
