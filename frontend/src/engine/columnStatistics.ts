import { calendar, compareFrequency, frequencies, lengthBars, valueCounts } from './chartData'
import type { ChartBar, Dataset, RangeBar } from './types'

/** Uzunluk aralığı ve içindeki en sık metin. */
export interface LengthBar extends RangeBar {
  example: string
}

/** `examples`, her uzunluğun en sık metnidir. */
function withExamples(bars: RangeBar[], examples: Map<number, ChartBar>): LengthBar[] {
  return bars.map((bar) => {
    let best: ChartBar | undefined
    for (const [length, item] of examples)
      if (length >= bar.from && length <= bar.to && (!best || compareFrequency(item, best) < 0))
        best = item
    return { ...bar, example: best?.label ?? '' }
  })
}

/** Birden çok kez geçen kimlikler ve satırlarının dizideki yerleri, en sık olandan başlar. */
function repeatedIds(dataset: Dataset, index: number) {
  const repeated = frequencies(dataset, index, 2).map((item) => ({ ...item, rows: [] as number[] }))
  const byLabel = new Map(repeated.map((item) => [item.label, item]))
  dataset.rows.forEach((row, position) => byLabel.get(row[index].trim())?.rows.push(position))
  return repeated
}

function textStatistics(counts: Map<string, number>, present: number) {
  const byCharacters = new Map<number, number>()
  const byWords = new Map<number, number>()
  const characterExamples = new Map<number, ChartBar>()
  const wordExamples = new Map<number, ChartBar>()
  const keepExample = (known: Map<number, ChartBar>, length: number, item: ChartBar) => {
    const current = known.get(length)
    if (!current || compareFrequency(item, current) < 0) known.set(length, item)
  }
  const examples: ChartBar[] = []
  let characters = 0,
    words = 0,
    longest = 0
  for (const [label, count] of counts) {
    const length = Array.from(label).length
    const wordCount = label.split(/\s+/).length
    characters += length * count
    words += wordCount * count
    longest = Math.max(longest, length)
    byCharacters.set(length, (byCharacters.get(length) ?? 0) + count)
    byWords.set(wordCount, (byWords.get(wordCount) ?? 0) + count)

    // Keep the three most frequent examples in Turkish alphabetical tie order.
    const item = { label, count }
    keepExample(characterExamples, length, item)
    keepExample(wordExamples, wordCount, item)
    if (examples.length < 3 || compareFrequency(item, examples[2]) < 0) {
      examples.push(item)
      examples.sort(compareFrequency)
      if (examples.length > 3) examples.pop()
    }
  }
  return {
    characters: characters / present,
    words: words / present,
    longest,
    examples,
    characterBars: withExamples(lengthBars(byCharacters), characterExamples),
    wordBars: withExamples(lengthBars(byWords), wordExamples),
  }
}

export function columnStatistics(dataset: Dataset, index: number) {
  const { kind, numeric, present } = dataset.columns[index]
  if (!present) return { type: 'empty' } as const
  if (numeric) return { type: 'number', numeric } as const
  if (kind === 'id') {
    const extra = present - dataset.columns[index].unique
    const repeated = extra ? repeatedIds(dataset, index) : []
    return { type: 'id', repeated, extra, involved: extra + repeated.length } as const
  }
  if (kind === 'text')
    return { type: 'text', ...textStatistics(valueCounts(dataset, index), present) } as const
  const items = frequencies(dataset, index)
  if (kind === 'date') return { type: 'date', items, dates: calendar(items) } as const
  const peak = items[0].count
  const modes = items.filter((item) => item.count === peak)
  return { type: 'category', items, peak, modes } as const
}

export type ColumnStatistics = ReturnType<typeof columnStatistics>
