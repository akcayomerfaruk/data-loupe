import { ArrowRight, Pencil } from 'lucide-react'
import { ShortList } from '../../components/ShortList'
import { ChartFrame } from '../../components/charts/ChartFrame'
import { CopyButton } from '../../components/CopyButton'
import type { ColumnStatistics } from '../../engine/columnStatistics'
import type { ChartBar } from '../../engine/types'
import { useI18n } from '../../i18n'
import { copyText } from '../../platform/share'

/** Bir kimliğin hücresinde yazılan en çok satır numarası. Hepsi kopyalanan listededir. */
const shownRows = 6
const shortList = 5

/** Birden çok kez geçen kimlikler ve dosyadaki satırları. Önce beşi görünür, kalanı istenince açılır. */
export function RepeatedIds({ stats }: { stats: Extract<ColumnStatistics, { type: 'id' }> }) {
  const { t, formatNumber } = useI18n()
  const { repeated } = stats
  if (!repeated.length)
    return <ChartFrame title={t('columns.repeatedIds')} summary={t('columns.allUnique')} />
  const header = [t('columns.id'), t('columns.times'), t('columns.rows')]
  const list = () =>
    [
      header.join('\t'),
      ...repeated.map(({ label, count, rows }) =>
        [label.replace(/\s+/g, ' '), count, rows.map((row) => row + 1).join(', ')].join('\t'),
      ),
    ].join('\n')
  return (
    <ChartFrame
      title={t('columns.repeatedIds')}
      summary={t('columns.repeatedSummary', { count: repeated.length })}
      action={<CopyButton label={t('common.copyList')} onCopy={() => copyText(list())} />}
      note={t('common.excelNote')}
    >
      <ShortList
        className="repeated-ids"
        count={repeated.length}
        short={shortList}
        label={t('columns.repeatedIds')}
        rest={(count) => t('common.restCopied', { count })}
      >
        {(limit) => (
          <table>
            <thead>
              <tr>
                {header.map((name) => (
                  <th scope="col" key={name}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {repeated.slice(0, limit).map(({ label, count, rows }) => (
                <tr key={label}>
                  <th scope="row" translate="no">
                    {label}
                  </th>
                  <td className="numeric">{formatNumber(count)}</td>
                  <td className="numeric">
                    {rows
                      .slice(0, shownRows)
                      .map((row) => formatNumber(row + 1))
                      .join(', ') + (rows.length > shownRows ? '…' : '')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ShortList>
    </ChartFrame>
  )
}

/** En sık geçen metinler, kaç kez geçtikleriyle. */
export function TextExamples({ examples }: { examples: ChartBar[] }) {
  const { t } = useI18n()
  return (
    <div data-wide="true">
      <ChartFrame title={t('columns.examples')} summary={t('columns.examplesText')}>
        <ul className="text-examples">
          {examples.map(({ label, count }) => (
            <li key={label}>
              <span translate="no">{label}</span>
              <strong>{t('columns.timesCount', { count })}</strong>
            </li>
          ))}
        </ul>
      </ChartFrame>
    </div>
  )
}

/** Boş sütunda ölçülerin yerinde: ne olduğu ve sonraki adım. */
export function EmptyColumn({
  rows,
  onNote,
  onNext,
}: {
  rows: number
  onNote: () => void
  /** Son sütunda yoktur. */
  onNext?: () => void
}) {
  const { t } = useI18n()
  return (
    <div className="empty-column">
      <p>
        <strong>{t('columns.empty')}</strong> {t('columns.emptyText', { count: rows })}{' '}
        {t('columns.emptyAdvice')}
      </p>
      <div>
        <button type="button" className="secondary-button" onClick={onNote}>
          <Pencil size={17} aria-hidden="true" /> {t('app.takeNote')}
        </button>
        {onNext ? (
          <button type="button" className="secondary-button" onClick={onNext}>
            {t('columns.next')} <ArrowRight size={17} aria-hidden="true" />
          </button>
        ) : null}
      </div>
    </div>
  )
}
