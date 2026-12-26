/** Liste başlığının yanındaki sayı. Süzülünce "2 / 7" olur, ekran okuyucu tam metni söyler. */
import { useI18n } from '../i18n'

export function CountBadge({
  shown,
  total,
  label,
}: {
  shown: number
  total: number
  label: string
}) {
  const { formatNumber } = useI18n()
  return (
    <>
      <span className="count-badge" aria-hidden="true">
        {shown < total ? `${formatNumber(shown)} / ` : null}
        {formatNumber(total)}
      </span>
      <span className="sr-only" role="status">
        {label}
      </span>
    </>
  )
}
