import { useId, useState, type ReactNode } from 'react'
import { ChevronDown, Lightbulb, Share, TriangleAlert } from 'lucide-react'
import { CopyButton } from '../../components/CopyButton'
import type { FindingMark } from '../../engine/types'
import { ShortList } from '../../components/ShortList'
import { useI18n } from '../../i18n'
import { canShare, copyText, shareText } from '../../platform/share'
import type { Advice } from './findingAdvice'

export interface Marking {
  marks: Record<string, FindingMark>
  onMark: (key: string, mark: FindingMark | null) => void
}

/** Kartın sağ üstündeki durum. */
function MarkBadge({ mark }: { mark?: FindingMark }) {
  const { t } = useI18n()
  return (
    <span className="mark-badge" data-mark={mark ?? 'open'}>
      {t(`marks.${mark ?? 'open'}`)}
    </span>
  )
}

/** Öneri. Uzunsa gerekçesi istenince açılır. */
function FindingAdvice({ text, more }: Advice) {
  const { t } = useI18n()
  return (
    <div className="finding-advice">
      <Lightbulb size={20} aria-hidden="true" />
      <div>
        <p>{text}</p>
        {more ? (
          <details>
            <summary>
              {t('findings.moreAdvice')}
              <ChevronDown size={17} aria-hidden="true" />
            </summary>
            <p>{more}</p>
          </details>
        ) : null}
      </div>
    </div>
  )
}

export function ExcelNote() {
  const { t } = useI18n()
  return <p className="excel-note">{t('common.excelNote')}</p>
}

/** Satır numaraları. `rows`, satırların dizideki yerleridir. */
export function RowList({ title, rows, short }: { title: string; rows: number[]; short: number }) {
  const { t, formatNumber } = useI18n()
  return (
    <div>
      <h3>{title}</h3>
      <ShortList
        className="row-numbers"
        count={rows.length}
        short={short}
        label={title}
        rest={(count) => t('common.restCopied', { count })}
      >
        {(limit) =>
          rows
            .slice(0, limit)
            .map((row) => formatNumber(row + 1))
            .join(', ') + (limit < rows.length ? '…' : '')
        }
      </ShortList>
    </div>
  )
}

export function EvidenceTable<Item>({
  label,
  header,
  items,
  cells,
  short = 5,
}: {
  label: string
  header: string[]
  items: Item[]
  /** Satırın hücreleri. On binlerce kanıt olabilir, yalnızca görünen satırlar için çağrılır. */
  cells: (item: Item) => ReactNode[]
  short?: number
}) {
  const { t } = useI18n()
  return (
    <div>
      <ShortList
        className="evidence-frame"
        count={items.length}
        short={short}
        label={label}
        rest={(count) => t('common.restCopied', { count })}
      >
        {(limit) => (
          <table className="evidence-table" aria-label={label}>
            <thead>
              <tr>
                {header.map((name, index) => (
                  <th scope="col" key={index}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.slice(0, limit).map((item, row) => (
                <tr key={row}>
                  {cells(item).map((cell, index) => (
                    <td key={index}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </ShortList>
    </div>
  )
}

/**
 * Bütün kontrollerin ortak kartı. Sıra hiç değişmez: ad ve durum, etkisi, kanıt, öneri ve tek
 * düğme satırı.
 */
export function FindingCard({
  id,
  title,
  detail,
  effect,
  advice,
  list,
  children,
  marks,
  onMark,
}: Marking & {
  id: string
  title: string
  detail: string
  /** Sonuçları doğrudan bozuyorsa, ne kadar bozduğu. */
  effect?: string
  advice: Advice
  /** Kopyalanıp paylaşılabilen satır listesi. */
  list?: () => string
  /** Kanıt. Başlık her şeyi anlatıyorsa yoktur. */
  children?: ReactNode
}) {
  const { t } = useI18n()
  const titleId = useId()
  const [shareFailed, setShareFailed] = useState(false)
  return (
    <section className="panel finding-card" aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>{title}</h2>
        <MarkBadge mark={marks[id]} />
      </header>
      <p className="finding-detail">{detail}</p>
      {effect ? (
        <p className="finding-effect">
          <TriangleAlert size={19} aria-hidden="true" />
          <span>{effect}</span>
        </p>
      ) : null}
      {children ? <div className="finding-body">{children}</div> : null}
      <FindingAdvice {...advice} />
      <div className="finding-actions">
        {(['reviewed', 'fine'] as const).map((mark) => (
          <button
            key={mark}
            type="button"
            className="secondary-button"
            aria-pressed={marks[id] === mark}
            // Seçili olana yeniden basmak kararı kaldırır.
            onClick={() => onMark(id, marks[id] === mark ? null : mark)}
          >
            {t(`marks.${mark}`)}
          </button>
        ))}
        {list ? (
          <div className="list-actions">
            <CopyButton label={t('common.copyList')} onCopy={() => copyText(list())} />
            {canShare() ? (
              <button
                type="button"
                className="secondary-button"
                onClick={() => void shareText(title, list()).then((done) => setShareFailed(!done))}
              >
                <Share size={17} aria-hidden="true" />
                {t('findings.share')}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
      {shareFailed ? (
        <p className="copy-failure" role="alert">
          {t('findings.shareFailed')}
        </p>
      ) : null}
    </section>
  )
}
