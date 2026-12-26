import { Info } from 'lucide-react'
import { useI18n } from '../i18n'
import { HintButton } from './Tooltip'

export type StatisticId =
  | 'mean'
  | 'median'
  | 'standardDeviation'
  | 'skewness'
  | 'range'
  | 'interquartileRange'
  | 'lowerQuartile'
  | 'upperQuartile'
  | 'candidateLimits'
  | 'extraRepeats'
  | 'involvedRecords'
  | 'repeatedIds'
  | 'recordDays'

/** `meaning`, ölçünün bu verideki karşılığıdır ve tanımdan önce okunur. */
export function StatisticHint({ id, meaning }: { id: StatisticId; meaning?: string }) {
  const { t } = useI18n()
  return (
    <HintButton
      className="statistic-hint"
      label={t('hint.about', { label: t(`statistics.${id}.label`) })}
      text={[meaning, t(`statistics.${id}.hint`)].filter(Boolean).join('\n\n')}
    >
      <Info size={14} aria-hidden="true" />
    </HintButton>
  )
}
