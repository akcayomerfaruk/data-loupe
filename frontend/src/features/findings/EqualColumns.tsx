import { Fragment } from 'react'
import { findingKey, type FindingOf } from '../../engine/findings'
import type { Dataset } from '../../engine/types'
import { useI18n } from '../../i18n'
import { advice } from './findingAdvice'
import { FindingCard, type Marking } from './FindingCard'
import { findingDetail, findingTitle } from './findingText'

export function EqualColumns({
  dataset,
  item,
  ...marking
}: Marking & { dataset: Dataset; item: FindingOf<'equal'> }) {
  const i18n = useI18n()
  return (
    <FindingCard
      id={findingKey(item)}
      title={findingTitle(i18n, dataset, item)}
      detail={findingDetail(i18n, dataset, item)}
      advice={advice(i18n, dataset, item)}
      {...marking}
    >
      <p className="finding-value">
        {item.columns.map((column, index) => (
          <Fragment key={column}>
            {index ? <span>=</span> : null}
            <strong className="value-chip" translate="no">
              {dataset.columns[column].name}
            </strong>
          </Fragment>
        ))}
      </p>
    </FindingCard>
  )
}
