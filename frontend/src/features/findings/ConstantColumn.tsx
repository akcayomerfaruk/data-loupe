import { findingKey, type FindingOf } from '../../engine/findings'
import type { Dataset } from '../../engine/types'
import { useI18n } from '../../i18n'
import { advice } from './findingAdvice'
import { FindingCard, type Marking } from './FindingCard'
import { findingDetail, findingTitle } from './findingText'

export function ConstantColumn({
  dataset,
  item,
  ...marking
}: Marking & { dataset: Dataset; item: FindingOf<'constant'> }) {
  const i18n = useI18n()
  const { t, formatNumber } = i18n
  return (
    <FindingCard
      id={findingKey(item)}
      title={findingTitle(i18n, dataset, item)}
      detail={findingDetail(i18n, dataset, item)}
      advice={advice(i18n, dataset, item)}
      {...marking}
    >
      {item.value === null ? null : (
        <p className="finding-value">
          <strong className="value-chip" translate="no">
            {item.value}
          </strong>
          {t('findings.countOf', {
            number: formatNumber(item.count),
            count: dataset.rows.length,
          })}
        </p>
      )}
    </FindingCard>
  )
}
