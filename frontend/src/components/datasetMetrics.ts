import type { Check } from '../engine/checks'
import type { Dataset } from '../engine/types'
import type { I18n } from '../i18n'

/** Veri setinin dört özet sayısı. Genel bakış, rapor ve PDF aynı sayıları yazar. */
export function datasetMetrics(
  { t, formatShare }: I18n,
  dataset: Dataset,
): { label: string; value: number; caption: string; check?: Check }[] {
  const rows = dataset.rows.length
  const columns = dataset.columns.length
  return [
    { label: t('overview.rows'), value: rows, caption: t('overview.rowsCaption') },
    { label: t('overview.columns'), value: columns, caption: t('overview.columnsCaption') },
    {
      label: t('overview.missingCells'),
      value: dataset.missingCells,
      caption: t('overview.missingCaption', {
        percent: formatShare(dataset.missingCells, rows * columns),
      }),
      check: 'missing',
    },
    {
      label: t('overview.duplicateRows'),
      value: dataset.duplicateRows,
      caption: t('overview.duplicateCaption', {
        percent: formatShare(dataset.duplicateRows, rows),
      }),
      check: 'repeat',
    },
  ]
}
