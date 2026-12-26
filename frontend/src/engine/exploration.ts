import { outlierBounds, parseNumericValue, shownLowerFence } from './profile'
import type { Dataset, RangeBar } from './types'

const discreteLimit = 12
const outlierSampleLimit = 8

export interface BoxPlotSummary {
  /** Bütün değerler 0 veya üstündeyse ve sınır negatifse `null` olur. */
  lowerFence: number | null
  upperFence: number
  lowerWhisker: number
  upperWhisker: number
  outlierCount: number
  outlierSample: number[]
  sampleTruncated: boolean
}

export function describeNumericDistribution(dataset: Dataset, index: number) {
  const column = dataset.columns[index]
  const numeric = column.numeric
  if (!numeric) return null

  const decimalComma = dataset.delimiter !== ','
  const values: number[] = []
  for (const cells of dataset.rows) {
    const value = parseNumericValue(cells[index].trim(), decimalComma)
    if (value !== null) values.push(value)
  }

  const bounds = outlierBounds(numeric, values.length)
  const canMarkOutliers = bounds !== null
  const { lowerFence, upperFence } = bounds ?? { lowerFence: -Infinity, upperFence: Infinity }
  let lowerWhisker = canMarkOutliers ? Number.POSITIVE_INFINITY : numeric.min
  let upperWhisker = canMarkOutliers ? Number.NEGATIVE_INFINITY : numeric.max
  let lowestOutlier = Number.POSITIVE_INFINITY
  let highestOutlier = Number.NEGATIVE_INFINITY
  let outlierCount = 0
  const outliers = new Set<number>()
  const frequencies = new Map<number, number>()

  for (const value of values) {
    if (frequencies.size <= discreteLimit) frequencies.set(value, (frequencies.get(value) ?? 0) + 1)

    if (canMarkOutliers && (value < lowerFence || value > upperFence)) {
      outlierCount++
      lowestOutlier = Math.min(lowestOutlier, value)
      highestOutlier = Math.max(highestOutlier, value)
      if (outliers.size <= outlierSampleLimit) outliers.add(value)
    } else if (canMarkOutliers) {
      lowerWhisker = Math.min(lowerWhisker, value)
      upperWhisker = Math.max(upperWhisker, value)
    }
  }

  const discrete = frequencies.size <= discreteLimit
  const bars: RangeBar[] = discrete
    ? [...frequencies]
        .sort(([a], [b]) => a - b)
        .map(([value, count]) => ({ from: value, to: value, count }))
    : column.bars
  const outlierSample =
    outliers.size > outlierSampleLimit
      ? [lowestOutlier, highestOutlier]
      : [...outliers].sort((a, b) => a - b)
  const boxPlot: BoxPlotSummary | null = canMarkOutliers
    ? {
        lowerFence: shownLowerFence(numeric, lowerFence),
        upperFence,
        lowerWhisker,
        upperWhisker,
        outlierCount,
        outlierSample,
        sampleTruncated: outliers.size > outlierSampleLimit,
      }
    : null

  return { discrete, bars, boxPlot, values: values.sort((a, b) => a - b) }
}
