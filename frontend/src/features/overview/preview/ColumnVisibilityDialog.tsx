import { useState } from 'react'
import { useI18n } from '../../../i18n'
import type { Dataset } from '../../../engine/types'
import { useColumnFilter } from '../../../components/useColumnFilter'
import './dialogs.css'
import { Dialog } from '../../../components/Dialog'
import { SearchField } from '../../../components/SearchField'
import { SelectBox } from '../../../components/SelectBox'

interface Props {
  dataset: Dataset
  visible: number[]
  onApply: (selected: Set<number>) => void
  onDismiss: () => void
}

export function ColumnVisibilityDialog({ dataset, visible, onApply, onDismiss }: Props) {
  const { t } = useI18n()
  const [draft, setDraft] = useState(() => new Set(visible))
  const { query, setQuery, kind, setKind, options, matches } = useColumnFilter(dataset)
  function toggle(indices: number[], checked: boolean) {
    const next = new Set(draft)
    for (const i of indices) {
      if (checked) next.add(i)
      else next.delete(i)
    }
    setDraft(next)
  }
  const narrowed = matches.length < dataset.columns.length
  const all = dataset.columns.map((_, index) => index)
  const presets = [
    { key: 'all', indices: all },
    { key: 'filled', indices: all.filter((index) => dataset.columns[index].present) },
    { key: 'numeric', indices: all.filter((index) => dataset.columns[index].kind === 'number') },
  ] as const
  const matching = matches.map(({ index }) => index)
  return (
    <Dialog
      title={t('preview.visibleColumns')}
      description={t('preview.selectedColumns', {
        selected: draft.size,
        total: dataset.columns.length,
      })}
      className="columns-dialog"
      onDismiss={onDismiss}
    >
      <div className="dialog-body">
        <div className="preview-tools">
          <SearchField
            aria-label={t('common.searchColumnNames')}
            placeholder={t('common.searchColumns')}
            value={query}
            onValueChange={setQuery}
          />
          <SelectBox
            label={t('common.columnKind')}
            value={kind}
            searchable={false}
            onChange={setKind}
            options={options}
          />
        </div>
        {/* Arama sürerken düğmeler yalnızca bulunan sütunları değiştirir. */}
        <div className="column-presets">
          {narrowed
            ? null
            : presets.map(({ key, indices }) => (
                <button
                  key={key}
                  type="button"
                  className="secondary-button"
                  aria-pressed={
                    draft.size === indices.length && indices.every((index) => draft.has(index))
                  }
                  // Dosyada hiç yoksa veya bütün sütunlar zaten böyleyse bir işe yaramaz.
                  disabled={!indices.length || (key !== 'all' && indices.length === all.length)}
                  onClick={() => setDraft(new Set(indices))}
                >
                  {t(`preview.presets.${key}`)}
                </button>
              ))}
          {narrowed ? (
            <button
              type="button"
              className="secondary-button"
              disabled={!matches.length}
              onClick={() => toggle(matching, true)}
            >
              {t('preview.selectMatching')}
            </button>
          ) : null}
          <button
            type="button"
            className={narrowed ? 'secondary-button' : 'text-button'}
            disabled={!matches.length || !draft.size}
            onClick={() => toggle(matching, false)}
          >
            {t(narrowed ? 'preview.clearMatching' : 'preview.clearSelection')}
          </button>
        </div>
        <div className="visible-column-list">
          {matches.map(({ item, index }) => (
            <label key={index}>
              <input
                type="checkbox"
                checked={draft.has(index)}
                onChange={(e) => toggle([index], e.target.checked)}
              />
              <span translate="no">{item.name}</span>
              <small>{t(`kinds.${item.kind}`)}</small>
            </label>
          ))}
          {!matches.length && (
            <p className="picker-empty" role="status">
              {t('common.noMatchingColumns')}
            </p>
          )}
        </div>
        <div className="dialog-actions">
          {!draft.size && <small role="status">{t('preview.chooseColumn')}</small>}
          <button type="button" className="secondary-button" onClick={onDismiss}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="primary-button"
            disabled={!draft.size}
            onClick={() => onApply(draft)}
          >
            {t('common.apply')}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
