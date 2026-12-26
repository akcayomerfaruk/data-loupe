import { usePreviewMotion } from './usePreviewMotion'
import { Fragment, useDeferredValue, useMemo, useState } from 'react'
import { DateField } from './DateField'
import { dateKey } from '../../../engine/dates'
import { Plus, X } from 'lucide-react'
import { useI18n } from '../../../i18n'
import { operatorLabel } from './filterText'
import {
  getMatches,
  newRule,
  operators,
  validate,
  type Filters,
  type Rule,
  type RuleError,
} from '../../../engine/filters'
import type { Dataset } from '../../../engine/types'
import './dialogs.css'
import { Dialog } from '../../../components/Dialog'
import { FieldWarning, type Warning } from '../../../components/FieldWarning'
import { Segmented } from '../../../components/Segmented'
import { SelectBox } from '../../../components/SelectBox'

/** Bitiş ve üst sınır kutusunun hataları. Kalanlar ilk kutunundur. */
const endErrors: RuleError[] = ['endDate', 'upperLimit', 'datesReversed', 'limitsReversed']

/** Bir sütunun günleri ve o günlerdeki kayıt sayıları. */
function countDays(dataset: Dataset, column: number) {
  const days = new Map<string, number>()
  for (const row of dataset.rows) {
    const day = dateKey(row[column].trim())
    if (day) days.set(day, (days.get(day) ?? 0) + 1)
  }
  return days
}

function Condition({
  dataset,
  rule,
  change,
  removeLabel,
  onRemove,
}: {
  dataset: Dataset
  rule: Rule
  change: (rule: Rule) => void
  removeLabel: string
  onRemove: () => void
}) {
  const i18n = useI18n()
  const { t, locale } = i18n
  const { column, operator, value, end, values } = rule
  const kind = dataset.columns[column].kind
  const multiple = operator === 'oneOf' || operator === 'noneOf'
  const list =
    multiple || (kind !== 'number' && kind !== 'date' && ['equal', 'different'].includes(operator))
  const choices = useMemo(() => {
    if (!list) return []
    const distinct = new Set<string>()
    for (const row of dataset.rows) {
      const item = row[column].trim()
      if (item) distinct.add(item)
    }
    const order = new Intl.Collator(locale, { numeric: true })
    return [...distinct].sort(order.compare).map((item) => ({ value: item, label: item }))
  }, [column, dataset, list, locale])
  const initialDate = useMemo(() => {
    if (kind === 'date') {
      for (const row of dataset.rows) {
        const date = dateKey(row[column].trim())
        if (date) return date
      }
    }
    return ''
  }, [dataset, column, kind])
  const range = operator === 'between'
  function input(last: boolean) {
    const label =
      kind === 'date'
        ? range
          ? last
            ? t('filter.endDate')
            : t('filter.startDate')
          : t('filter.date')
        : range
          ? last
            ? t('filter.upperLimit')
            : t('filter.lowerLimit')
          : t('filter.value')
    const update = (next: string) => change({ ...rule, [last ? 'end' : 'value']: next })
    return (
      <div className="condition-value">
        {range && <span className="required">{label}</span>}
        {kind === 'date' ? (
          <DateField
            label={label}
            value={last ? end : value}
            minimum={last ? dateKey(value) || undefined : undefined}
            maximum={range && !last ? dateKey(end) || undefined : undefined}
            initial={last && value ? value : initialDate}
            days={() => countDays(dataset, column)}
            starred={!range}
            onChange={update}
          />
        ) : (
          <input
            aria-label={label}
            type="text"
            inputMode={kind === 'number' ? 'decimal' : undefined}
            placeholder={
              t(kind === 'number' ? 'filter.enterNumber' : 'filter.enterText') + (range ? '' : ' *')
            }
            required
            value={last ? end : value}
            onChange={(e) => update(e.target.value)}
          />
        )}
      </div>
    )
  }
  return (
    <>
      <div className="condition-grid" data-range={range}>
        <SelectBox
          label={t('filter.column')}
          value={column}
          searchPlaceholder={t('common.searchColumns')}
          options={dataset.columns.map((c, i) => ({
            value: i,
            label: c.name,
            detail: t(`kinds.${c.kind}`),
          }))}
          onChange={(i) => change(newRule(dataset, i))}
        />
        <SelectBox
          label={t('filter.operator')}
          searchable={false}
          value={operator}
          options={operators(kind).map((op) => ({
            value: op,
            label: operatorLabel(i18n, kind, op),
          }))}
          onChange={(op) => change({ ...newRule(dataset, column), operator: op })}
        />
        {operator !== 'missing' &&
          operator !== 'present' &&
          (list ? (
            <SelectBox
              label={t('filter.values')}
              value={multiple ? '' : value}
              searchPlaceholder={t('filter.searchValues')}
              placeholder={t(multiple ? 'filter.addValue' : 'filter.chooseValue')}
              required={!values.length}
              options={multiple ? choices.filter((item) => !values.includes(item.value)) : choices}
              onChange={(item) =>
                change(multiple ? { ...rule, values: [...values, item] } : { ...rule, value: item })
              }
            />
          ) : (
            <div key={operator} className="condition-inputs">
              {input(false)}
              {operator === 'between' && input(true)}
            </div>
          ))}
        <button
          type="button"
          className="icon-button condition-remove"
          aria-label={removeLabel}
          onClick={onRemove}
        >
          <X size={17} aria-hidden="true" />
        </button>
      </div>
      {multiple && (
        <div className="chosen-values">
          {values.map((item) => (
            <button
              key={item}
              type="button"
              className="filter-pill"
              onClick={() => change({ ...rule, values: values.filter((v) => v !== item) })}
            >
              {item}
              <X size={14} aria-hidden="true" />
            </button>
          ))}
        </div>
      )}
    </>
  )
}

interface Props {
  dataset: Dataset
  initial: Filters | null
  onApply: (filter: Filters | null) => void
  onDismiss: () => void
}

export function FilterDialog({ dataset, initial, onApply, onDismiss }: Props) {
  const { t, decimalComma } = useI18n()
  const [draft, setDraft] = useState<Filters>(
    () => initial ?? { mode: 'all', rules: [newRule(dataset)] },
  )
  const { ref: motionRef, capture } = usePreviewMotion()
  const [ids, setIds] = useState(() => draft.rules.map((_, i) => i))
  const [warning, setWarning] = useState<Warning | null>(null)
  const errors = draft.rules.map((rule) => validate(dataset, rule, decimalComma))
  const deferred = useDeferredValue(draft)
  const count = useMemo(
    () =>
      deferred.rules.some((rule) => validate(dataset, rule, decimalComma))
        ? null
        : (getMatches(dataset, deferred, decimalComma)?.length ?? dataset.rows.length),
    [deferred, dataset, decimalComma],
  )
  function update(rules: Rule[], removed?: number) {
    capture()
    if (!rules.length) setIds([])
    else if (removed !== undefined) setIds(ids.filter((_, i) => i !== removed))
    else if (rules.length > ids.length) setIds([...ids, (ids.at(-1) ?? -1) + 1])
    setDraft({ ...draft, rules })
  }
  return (
    <Dialog
      title={t('filter.title')}
      description={t('filter.description')}
      className="filter-dialog"
      onDismiss={onDismiss}
    >
      <form
        className="dialog-body"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          const index = errors.findIndex(Boolean)
          const error = errors[index]
          if (error) {
            // Yalnızca ilk eksik alan uyarır.
            const condition = e.currentTarget.querySelectorAll('.condition')[index]
            const inputs = condition.querySelectorAll<HTMLElement>(
              '.condition-value > input, .date-field > input',
            )
            const field = inputs.length
              ? inputs[endErrors.includes(error) ? inputs.length - 1 : 0]
              : [...condition.querySelectorAll<HTMLElement>('.picker-button')].at(-1)
            if (field) setWarning({ field, text: t(`ruleErrors.${error}`) })
          } else onApply(draft.rules.length ? draft : null)
        }}
      >
        {draft.rules.length > 1 ? (
          <Segmented<Filters['mode']>
            label={t('filter.match')}
            showLabel
            name="filter-mode"
            value={draft.mode}
            options={[
              { value: 'all', label: t('filter.matchAll') },
              { value: 'any', label: t('filter.matchAny') },
            ]}
            onChange={(mode) => setDraft({ ...draft, mode })}
          />
        ) : null}
        <div className="condition-list" ref={motionRef}>
          {draft.rules.map((rule, i) => (
            <Fragment key={ids[i]}>
              {i ? (
                <p className="condition-joint">
                  {t(draft.mode === 'all' ? 'filter.and' : 'filter.or')}
                </p>
              ) : null}
              <div
                className="condition"
                role="group"
                aria-label={t('filter.condition', { position: i + 1 })}
              >
                <Condition
                  dataset={dataset}
                  rule={rule}
                  change={(next) => update(draft.rules.map((r, index) => (index === i ? next : r)))}
                  removeLabel={t('filter.removeCondition', { position: i + 1 })}
                  onRemove={() =>
                    update(
                      draft.rules.filter((_, index) => index !== i),
                      i,
                    )
                  }
                />
              </div>
            </Fragment>
          ))}
          <div className="condition-tools">
            <button
              type="button"
              className="text-button"
              onClick={(event) => {
                const button = event.currentTarget
                update([...draft.rules, newRule(dataset)])
                requestAnimationFrame(() => button.scrollIntoView({ block: 'nearest' }))
              }}
            >
              <Plus size={16} aria-hidden="true" /> {t('filter.addCondition')}
            </button>
            {draft.rules.length ? (
              <button type="button" className="text-button" onClick={() => update([])}>
                {t('common.clearFilters')}
              </button>
            ) : null}
          </div>
        </div>
        <FieldWarning warning={warning} setWarning={setWarning} />
        <div className="dialog-actions">
          <span className="filter-count" role="status">
            {draft !== deferred || count == null
              ? null
              : count === 0
                ? t('filter.noMatches')
                : t('filter.matches', { count })}
          </span>
          <button type="button" className="secondary-button" onClick={onDismiss}>
            {t('common.cancel')}
          </button>
          <button className="primary-button" type="submit">
            {t('filter.submit')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
