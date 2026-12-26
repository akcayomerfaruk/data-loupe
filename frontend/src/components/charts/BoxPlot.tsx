import { useMemo } from 'react'
import type { describeNumericDistribution } from '../../engine/exploration'
import { axisTicks, scalePosition } from '../../engine/scales'
import type { NumericSummary } from '../../engine/types'
import { useI18n } from '../../i18n'
import { shortNumber } from './barLabels'
import { BoxMarks, ScaleTicks } from './BoxMarks'
import { ChartFrame, type ChartHeading } from './ChartFrame'
import { MarkLabels } from './MarkLabels'

export function BoxPlot({
  title,
  action,
  numeric,
  distribution,
  logarithmic,
}: ChartHeading & {
  numeric: NumericSummary
  distribution: NonNullable<ReturnType<typeof describeNumericDistribution>>
  logarithmic: boolean
}) {
  const i18n = useI18n()
  const { t, formatNumber } = i18n
  const { min, max, q1, median, q3 } = numeric
  const box = distribution.boxPlot
  const position = useMemo(() => scalePosition(min, max, logarithmic), [min, max, logarithmic])
  const labels = useMemo(
    () =>
      [
        { name: t('box.minimum'), number: min },
        { name: t('box.quarter'), number: q1 },
        { name: t('statistics.median.label'), number: median },
        { name: t('box.threeQuarters'), number: q3 },
        { name: t('box.maximum'), number: max },
      ].map(({ name, number }) => ({
        name,
        value: shortNumber(i18n, number),
        at: position(number),
      })),
    [i18n, t, min, q1, median, q3, max, position],
  )
  const outliers = useMemo(() => {
    if (!box) return []
    const lowest = box.lowerFence ?? -Infinity
    return distribution.values.filter((value) => value < lowest || value > box.upperFence)
  }, [box, distribution])
  const values = { count: box?.outlierCount ?? 0, upper: box?.upperFence ?? 0 }
  return (
    <ChartFrame
      title={title}
      action={action}
      summary={t('box.halfInside')}
      note={logarithmic ? t('charts.logarithmicScale') : undefined}
    >
      <div className="box-plot">
        <MarkLabels labels={labels} />
        <div
          className="box-marks"
          role="img"
          aria-label={t('box.label', { median: formatNumber(median) })}
        >
          <BoxMarks
            box={{
              q1,
              median,
              q3,
              lowerWhisker: box?.lowerWhisker ?? min,
              upperWhisker: box?.upperWhisker ?? max,
            }}
            outliers={outliers}
            position={position}
          />
        </div>
        <ScaleTicks ticks={axisTicks(min, max, logarithmic)} position={position} />
        <p className="box-candidates" data-found={values.count > 0}>
          {!box
            ? t('box.unavailable')
            : !box.outlierCount
              ? t('box.noCandidates')
              : box.lowerFence === null
                ? t('box.aboveLimit', values)
                : t('box.outsideLimits', { ...values, lower: box.lowerFence })}
        </p>
      </div>
    </ChartFrame>
  )
}
