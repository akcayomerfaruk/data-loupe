import { useId, useState, type ReactNode } from 'react'
import { ChevronDown, Lightbulb, Share, TriangleAlert } from 'lucide-react'
import { CopyButton } from '../../components/CopyButton'
import type { FindingMark } from '../../engine/types'
import { useSmoothHeight } from '../../components/useSmoothHeight'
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

/** Uzun listenin önce başını gösterir. Çok uzun listenin kalanı yalnızca kopyada bulunur. */
const maximumShown = 1000

function useShortList<Item, Element extends HTMLElement>(items: Item[], short: number) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const element = useSmoothHeight<Element>(open)
  const shown = items.slice(0, open ? maximumShown : short)
  const rest = items.length - maximumShown
  return {
    element,
    open,
    shown,
    toggle:
      items.length > short ? (
        <button
          type="button"
          className="text-button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? t('findings.showLess') : t('findings.showAllRows', { count: items.length })}
        </button>
      ) : null,
    rest: open && rest > 0 ? <p>{t('findings.restCopied', { count: rest })}</p> : null,
  }
}

/** Satır numaraları. */
export function RowList({
  title,
  items,
  short,
}: {
  title: string
  items: string[]
  short: number
}) {
  const { element, shown, toggle, rest, open } = useShortList<string, HTMLParagraphElement>(
    items,
    short,
  )
  return (
    <div className="row-list">
      <h3>{title}</h3>
      <p
        ref={element}
        className="row-numbers"
        tabIndex={open ? 0 : undefined}
        role={open ? 'group' : undefined}
        aria-label={open ? title : undefined}
      >
        {shown.join(', ')}
        {shown.length < items.length ? '…' : null}
      </p>
      {rest}
      {toggle}
    </div>
  )
}

export function EvidenceTable({
  label,
  header,
  rows,
  short = 5,
}: {
  label: string
  header: string[]
  rows: ReactNode[][]
  short?: number
}) {
  const { element, shown, toggle, rest } = useShortList<ReactNode[], HTMLDivElement>(rows, short)
  return (
    <div className="evidence">
      <div className="evidence-frame" ref={element}>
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
            {shown.map((cells, row) => (
              <tr key={row}>
                {cells.map((cell, index) => (
                  <td key={index}>{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rest}
      {toggle}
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
