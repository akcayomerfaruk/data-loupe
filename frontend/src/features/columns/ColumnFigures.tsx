import { ChevronDown, NotebookPen } from 'lucide-react'
import { StatisticHint } from '../../components/StatisticHint'
import { useI18n } from '../../i18n'
import type { Field, FieldGroup } from './columnFields'

/** Sütunun ana ölçüleri ve kapalı duran "Diğer ölçüler" satırı. */
export function ColumnFigures({
  name,
  main,
  more,
  open,
  onOpen,
  noteCount,
  onNote,
  onNotes,
}: {
  name: string
  main: Field[]
  more: FieldGroup[]
  open: boolean
  onOpen: (open: boolean) => void
  noteCount: number
  /** Sütunun hiç notu yokken doğrudan not yazdırır. */
  onNote: () => void
  onNotes: () => void
}) {
  const { t, formatNumber } = useI18n()
  return (
    <>
      <dl className="column-figures">
        {main.map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <details
        className="more-figures"
        open={open}
        onToggle={(event) => onOpen(event.currentTarget.open)}
      >
        <summary>
          {t('columns.moreFigures')}
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        <div className="figure-groups">
          {more.map(({ id, fields }) => (
            <section key={id} aria-labelledby={`figures-${id}`}>
              <h3 id={`figures-${id}`}>{t(`columns.groups.${id}`)}</h3>
              <dl>
                {fields.map(({ label, value, hint, meaning }) => (
                  <div key={label}>
                    <dt>
                      {label}
                      {hint ? <StatisticHint id={hint} meaning={meaning} /> : null}
                    </dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <button
          type="button"
          className="secondary-button"
          onClick={noteCount ? onNotes : onNote}
          aria-label={
            noteCount
              ? t('columns.notesLabel', { name, count: noteCount })
              : t('columns.addNoteLabel', { name })
          }
        >
          <NotebookPen size={16} aria-hidden="true" />{' '}
          {noteCount ? `${t('columns.notes')} (${formatNumber(noteCount)})` : t('columns.addNote')}
        </button>
      </details>
    </>
  )
}
