import { ChevronDown } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'
import { useI18n } from '../i18n'
import { useHeadHeight } from './useHeadHeight'
import { useSmoothHeight } from './useSmoothHeight'

/** Aynı anda çizilen en çok satır. Daha fazlası sayfayı yavaşlatır. */
const maximumShown = 1000

/** Yeni satırlar sütunları genişletmesin diye tablonun o anki oranlarını sabitler. */
function keepColumnWidths(table: HTMLTableElement | null | undefined) {
  if (!table || table.dataset.fixed) return
  const heads = [...table.querySelectorAll<HTMLElement>('thead th')]
  const widths = heads.map((head) => (100 * head.offsetWidth) / table.offsetWidth)
  heads.forEach((head, index) => (head.style.width = `${widths[index]}%`))
  table.dataset.fixed = 'true'
}

/**
 * Uygulamadaki bütün uzun listelerin ortak davranışı: önce başı görünür, "Tümünü göster" deyince
 * liste kendi içinde kayar ve sayfa uzamaz.
 */
export function ShortList({
  count,
  short,
  label,
  className = '',
  rest,
  after,
  children,
}: {
  count: number
  /** Kapalıyken görünen satır sayısı. */
  short: number
  /** Kayan listenin ekran okuyucudaki adı. */
  label: string
  className?: string
  /** Açıkken de sığmayan satırların nerede bulunacağını söyler. */
  rest?: (count: number) => string
  /** Listeyle birlikte kaymayan, hemen altında duran parça. */
  after?: ReactNode
  /** İlk `limit` satırı çizer. */
  children: (limit: number) => ReactNode
}) {
  const { t } = useI18n()
  const id = useId()
  const [open, setOpen] = useState(false)
  const frame = useSmoothHeight<HTMLDivElement>(open)
  useHeadHeight(frame)
  return (
    <>
      <div
        ref={frame}
        id={id}
        className={`short-list ${className}`}
        data-open={open}
        data-expandable={count > short}
        // Açık liste klavyeyle de kaydırılabilir.
        tabIndex={open ? 0 : undefined}
        role={open ? 'group' : undefined}
        aria-label={open ? label : undefined}
      >
        {children(open ? maximumShown : short)}
      </div>
      {after}
      {open && rest && count > maximumShown ? (
        <p className="short-list-rest">{rest(count - maximumShown)}</p>
      ) : null}
      {count > short ? (
        <button
          type="button"
          className="show-all"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            keepColumnWidths(frame.current?.querySelector('table'))
            setOpen(!open)
          }}
        >
          {open ? t('common.showLess') : t('common.showAll', { count })}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      ) : null}
    </>
  )
}
