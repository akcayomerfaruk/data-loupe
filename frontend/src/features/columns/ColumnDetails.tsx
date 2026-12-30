import { useDeferredValue, useMemo, useState } from 'react'
import { ColumnCharts } from '../../components/charts/ColumnCharts'
import { SelectBox } from '../../components/SelectBox'
import { columnStatistics } from '../../engine/columnStatistics'
import { availableKinds } from '../../engine/columnTypes'
import { describeNumericDistribution } from '../../engine/exploration'
import type { FindingsReport } from '../../engine/findings'
import { checksByColumn } from '../../engine/priority'
import type { ColumnKind, Dataset, FindingMark, Workspace } from '../../engine/types'
import { useI18n } from '../../i18n'
import { ColumnBrowser } from './ColumnBrowser'
import { columnFields } from './columnFields'
import { ColumnFigures } from './ColumnFigures'
import { EmptyColumn, RepeatedIds, TextExamples } from './ColumnPanels'
import './columns.css'
import { GroupedBoxes } from './GroupedBoxes'
import { usePainted } from './usePainted'

export function ColumnDetails({
  dataset: current,
  report,
  marks,
  selected,
  onSelect,
  overrides,
  onKind,
  notes,
  onNote,
  onNotes,
}: {
  dataset: Dataset
  /** Bulgular hesaplanana kadar yoktur. */
  report?: FindingsReport
  marks: Record<string, FindingMark>
  selected: number
  onSelect: (index: number) => void
  overrides: Workspace['overrides']
  onKind: (index: number, kind: ColumnKind | 'auto') => void
  notes: Workspace['notes']
  /** Bu sütuna yeni not yazar. */
  onNote: () => void
  onNotes: () => void
}) {
  const i18n = useI18n()
  const { t } = i18n
  // Büyük dosyada hesap sürerken liste donmaz: seçilen sütun ve tür hemen değişir, ayrıntılar
  // arkasından gelir.
  const dataset = useDeferredValue(current)
  const shown = useDeferredValue(selected)
  const column = dataset.columns[shown]
  const viewKey = shown + '-' + column.kind
  // Gruplu kutu grafiği en uzun süren hesaptır, sütunun öbür ayrıntılarını bekletmez.
  const painted = usePainted(viewKey)
  const distribution = useMemo(() => describeNumericDistribution(dataset, shown), [dataset, shown])
  const stats = useMemo(() => columnStatistics(dataset, shown), [dataset, shown])
  const flagged = useMemo(
    () => new Set(report ? checksByColumn(report, marks).keys() : []),
    [report, marks],
  )
  // Sütun değişince açık bölüm açık kalır.
  const [figuresOpen, setFiguresOpen] = useState(false)
  const kinds = availableKinds(column)
  const override = overrides?.[shown]
  const selectedKind = override && kinds.includes(override) ? override : column.inferred
  const next = shown + 1 < dataset.columns.length ? shown + 1 : null

  return (
    <div className="detail-layout">
      <ColumnBrowser dataset={current} flagged={flagged} selected={selected} onSelect={onSelect} />
      <section className="column-inspector" aria-labelledby="column-detail-title">
        <div className="panel column-profile">
          <header className="column-profile-heading">
            <h2 key={viewKey} id="column-detail-title" translate="no">
              {column.name}
            </h2>
            {column.present ? (
              <SelectBox<ColumnKind>
                label={t('common.columnKind')}
                searchable={false}
                value={selectedKind}
                onChange={(value) => {
                  if (value !== selectedKind)
                    onKind(shown, value === column.inferred ? 'auto' : value)
                }}
                options={kinds.map((value) => ({
                  value,
                  label: t(`kinds.${value}`),
                  detail: value === column.inferred ? t('kinds.automatic') : undefined,
                }))}
              />
            ) : (
              <span className="column-kind">{t('kinds.empty')}</span>
            )}
          </header>
          {stats.type === 'empty' ? (
            <EmptyColumn
              rows={dataset.rows.length}
              onNote={onNote}
              onNext={next === null ? undefined : () => onSelect(next)}
            />
          ) : (
            <ColumnFigures
              {...columnFields(i18n, column, stats)}
              name={column.name}
              open={figuresOpen}
              onOpen={setFiguresOpen}
              noteCount={notes.filter(({ columnIndex }) => columnIndex === shown).length}
              onNote={onNote}
              onNotes={onNotes}
            />
          )}
        </div>
        {stats.type === 'empty' ? null : (
          <ColumnCharts
            key={viewKey}
            dataset={dataset}
            index={shown}
            distribution={distribution}
            prepared={stats}
          >
            {stats.type === 'id' ? <RepeatedIds stats={stats} /> : null}
            {stats.type === 'text' ? <TextExamples examples={stats.examples} /> : null}
            {painted && column.numeric && column.numeric.min < column.numeric.max ? (
              <GroupedBoxes
                dataset={dataset}
                index={shown}
                numeric={column.numeric}
                candidates={distribution?.boxPlot?.outlierCount ?? null}
              />
            ) : null}
          </ColumnCharts>
        )}
      </section>
    </div>
  )
}
