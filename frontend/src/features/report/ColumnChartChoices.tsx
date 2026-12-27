import { useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { SelectBox } from '../../components/SelectBox'
import { ShortList } from '../../components/ShortList'
import { groupColumns } from '../../engine/groupedBoxes'
import type { Dataset, ReportChartReference } from '../../engine/types'
import { useI18n } from '../../i18n'
import { columnCharts, type ReportChart } from './reportCharts'

const shortCount = 10

interface Props {
  dataset: Dataset
  /** Rapora giren grafikler. */
  selected: ReportChart[]
  onToggle: (chart: ReportChartReference, selected: boolean) => void
}

/** Her sütun açılır bir satırdır, içinde o sütunun türüne uyan bütün grafikler durur. */
export function ColumnChartChoices({ dataset, selected, onToggle }: Props) {
  const { t } = useI18n()
  const columns = dataset.columns.flatMap(({ present }, index) => (present ? [index] : []))
  const chosenOf = (column: number) => selected.filter((chart) => chart.reference.column === column)
  return (
    <ShortList count={columns.length} short={shortCount} label={t('report.charts')}>
      {(limit) =>
        columns.map((column, position) => {
          const chosen = chosenOf(column)
          // Grafiği seçili sütun, liste kısayken de görünür.
          return position < limit || chosen.length ? (
            <ColumnRow
              key={column}
              dataset={dataset}
              column={column}
              selected={chosen}
              onToggle={onToggle}
            />
          ) : null
        })
      }
    </ShortList>
  )
}

function ColumnRow({ column, ...props }: Props & { column: number }) {
  const { formatNumber } = useI18n()
  // Büyük dosyada bütün sütunları baştan hesaplamak yavaştır, yalnızca açılan hesaplanır.
  const [opened, setOpened] = useState(false)
  const { name } = props.dataset.columns[column]
  return (
    <details
      className="report-column"
      onToggle={(event) => event.currentTarget.open && setOpened(true)}
    >
      {/* İçerik bölüm açılmadan hazır olur, açılma animasyonu gerçek boya göre çalışır. */}
      <summary onClick={() => setOpened(true)}>
        <strong translate="no">{name}</strong>
        {props.selected.length ? <span>{formatNumber(props.selected.length)}</span> : null}
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      {opened ? <ColumnChartList column={column} {...props} /> : null}
    </details>
  )
}

function ColumnChartList({ dataset, column, selected, onToggle }: Props & { column: number }) {
  const i18n = useI18n()
  const { t } = i18n
  const group = selected.find(({ reference }) => reference.group !== undefined)?.reference.group
  const charts = useMemo(
    () => columnCharts(i18n, dataset, column, { group }),
    [i18n, dataset, column, group],
  )
  const groups = useMemo(() => groupColumns(dataset, column), [dataset, column])
  const isSelected = (key: string) => selected.some((chart) => chart.key === key)
  return (
    <div role="group" aria-label={dataset.columns[column].name}>
      {charts.map(({ key, name, reference }) => (
        <div key={reference.id}>
          <label className="report-option">
            <input
              type="checkbox"
              checked={isSelected(key)}
              onChange={() => onToggle(reference, !isSelected(key))}
            />
            <span>{name}</span>
          </label>
          {reference.group !== undefined && groups && isSelected(key) ? (
            <div className="report-chart-group">
              <SelectBox
                label={t('groups.column')}
                value={reference.group}
                searchPlaceholder={t('common.searchColumns')}
                options={groups.options.map((value) => ({
                  value,
                  label: dataset.columns[value].name,
                }))}
                onChange={(value) => onToggle({ ...reference, group: value }, true)}
              />
            </div>
          ) : null}
        </div>
      ))}
    </div>
  )
}
