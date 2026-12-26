import type { ChartBar } from '../../engine/types'
import { useI18n } from '../../i18n'

/** Adı solda, sayısı sağda yazan yatay çubuklar. En uzun çubuk satırı doldurur. */
export function BarRows({
  bars,
  total,
  longest,
  marked,
  label,
  translate,
}: {
  bars: ChartBar[]
  /** Verilirse sayının yanında yüzdesi de yazılır. */
  total?: number
  longest: number
  /** Koyu çizilen satır. */
  marked?: number
  label: string
  /** Adlar dosyadan geliyorsa tarayıcı onları çevirmesin. */
  translate?: 'no'
}) {
  const { formatNumber, formatPercent } = useI18n()
  return (
    <ul className="bar-rows" aria-label={label}>
      {bars.map(({ label: name, count }, index) => (
        <li key={name} data-marked={index === marked}>
          <span translate={translate}>{name}</span>
          <div aria-hidden="true">
            <i style={{ width: `${(100 * count) / longest}%` }} />
          </div>
          <strong>
            {formatNumber(count)}
            {total === undefined ? null : <small> {formatPercent(count, total, 1)}</small>}
          </strong>
        </li>
      ))}
    </ul>
  )
}
