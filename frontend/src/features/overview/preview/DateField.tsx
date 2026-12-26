import { useState, useCallback, useRef, useLayoutEffect } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { dateKey } from '../../../engine/dates'
import { SelectBox } from '../../../components/SelectBox'
import { useI18n } from '../../../i18n'
import './dateField.css'

const pad = (n: number) => String(n).padStart(2, '0')

interface Props {
  label: string
  value: string
  initial: string
  minimum?: string
  maximum?: string
  /** Kayıt olan günler ve sayıları. Takvim açılınca sayılır. */
  days: () => ReadonlyMap<string, number>
  /** Görünen adı yoksa zorunlu olduğunu örnek yazıdaki yıldız belirtir. */
  starred: boolean
  onChange: (value: string) => void
}

function Calendar({
  label,
  value,
  initial,
  minimum,
  maximum,
  days: countDays,
  onChange,
  close,
}: Props & { close: (restore?: boolean) => void }) {
  const { t, formatDate, formatCompact, formatDateInput: display } = useI18n()
  const [records] = useState(countDays)
  const now = new Date()
  const today = [now.getFullYear(), pad(now.getMonth() + 1), pad(now.getDate())].join('-')
  const selected = dateKey(value)
  const base = selected || dateKey(initial) || today
  const [year, setYear] = useState(base.slice(0, 4))
  const [month, setMonth] = useState(Number(base.slice(5, 7)) - 1)
  const valid = /^\d{4}$/.test(year) && +year > 0
  const prefix = year + '-' + pad(month + 1) + '-'
  const start = new Date(prefix + '01T00:00:00Z')
  const offset = (start.getUTCDay() + 6) % 7
  const days = valid ? new Date(start.setUTCMonth(month + 1, 0)).getUTCDate() : 0

  function move(delta: number) {
    const next = month + delta
    setYear(String(+year + Math.floor(next / 12)).padStart(4, '0'))
    setMonth((next + 12) % 12)
  }
  function choose(iso: string) {
    onChange(iso && display(iso))
    close()
  }

  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const popup = panel.current!
    const anchor = popup.parentElement!
    const view = window.visualViewport
    function position() {
      const rect = anchor.getBoundingClientRect()
      const top = view?.offsetTop ?? 0
      const left = view?.offsetLeft ?? 0
      const right = left + (view?.width ?? document.documentElement.clientWidth)
      const below = top + (view?.height ?? window.innerHeight) - rect.bottom - 16
      const above = rect.top - top - 16
      const up = below < 346 && above > below
      popup.style.left =
        Math.max(left + 10, Math.min(rect.left, right - popup.offsetWidth - 10)) + 'px'
      popup.style.maxHeight = Math.max(0, up ? above : below) + 'px'
      popup.style.top = up ? 'auto' : rect.bottom + 6 + 'px'
      popup.style.bottom = up ? window.innerHeight - rect.top + 6 + 'px' : 'auto'
      popup.dataset.side = up ? 'top' : 'bottom'
    }
    function outside(event: Event) {
      if (event.target instanceof Node && !anchor.contains(event.target)) close(false)
    }
    popup.showPopover?.()
    position()
    popup
      .querySelector<HTMLElement>('button[aria-pressed=true],button[aria-current]:enabled')
      ?.focus({ preventScroll: true })
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    view?.addEventListener('resize', position)
    view?.addEventListener('scroll', position)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      if (popup.isConnected) popup.hidePopover?.()
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
      view?.removeEventListener('resize', position)
      view?.removeEventListener('scroll', position)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [close])
  const unavailable = (iso: string) =>
    Boolean((minimum && iso < minimum) || (maximum && iso > maximum))
  return (
    <div
      ref={panel}
      popover="manual"
      role="dialog"
      aria-label={t('calendar.label', { label })}
      className="calendar-popup"
    >
      <div className="calendar-navigation">
        <button
          type="button"
          className="icon-button"
          aria-label={t('calendar.previousMonth')}
          disabled={!valid || (+year === 1 && month === 0)}
          onClick={() => move(-1)}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <SelectBox
          label={t('calendar.month')}
          value={month}
          onChange={setMonth}
          searchable={false}
          options={Array.from({ length: 12 }, (_, index) => ({
            label: formatDate(new Date(Date.UTC(2024, index, 1)), 'monthName'),
            value: index,
          }))}
        />
        <input
          aria-label={t('calendar.year')}
          inputMode="numeric"
          maxLength={4}
          value={year}
          onFocus={(e) => e.target.select()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.preventDefault()
          }}
          onChange={(e) => setYear(e.target.value.replace(/\D/g, ''))}
        />
        <button
          type="button"
          className="icon-button"
          aria-label={t('calendar.nextMonth')}
          disabled={!valid || (+year === 9999 && month === 11)}
          onClick={() => move(1)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
      {valid ? (
        <div className="calendar-grid">
          {/* 1 Ocak 2024 pazartesidir. */}
          {Array.from({ length: 7 }, (_, day) => (
            <small className="calendar-weekday" key={day}>
              {formatDate(new Date(Date.UTC(2024, 0, 1 + day)), 'weekday')}
            </small>
          ))}
          {Array.from({ length: days }, (_, i) => {
            const iso = prefix + pad(i + 1)
            const count = records.get(iso) ?? 0
            const name = formatDate(iso, 'fullDay')
            return (
              <button
                key={iso}
                type="button"
                aria-pressed={selected === iso}
                disabled={unavailable(iso)}
                data-bound={iso === minimum || iso === maximum}
                aria-current={today === iso ? 'date' : undefined}
                style={i ? undefined : { gridColumnStart: offset + 1 }}
                onClick={() => choose(iso)}
              >
                <span className="sr-only">
                  {count ? `${name}, ${t('common.records', { count })}` : name}
                </span>
                <span aria-hidden="true">{i + 1}</span>
                {count ? <small aria-hidden="true">{formatCompact(count)}</small> : null}
              </button>
            )
          })}
        </div>
      ) : (
        <p role="status">{t('calendar.yearHelp')}</p>
      )}
      <div className="calendar-actions">
        <span>{t('calendar.legend')}</span>
        <button type="button" className="text-button" onClick={() => choose('')}>
          {t('calendar.clear')}
        </button>
      </div>
    </div>
  )
}

export function DateField(props: Props) {
  const { t, formatDateInput } = useI18n()
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const close = useCallback((restore = true) => {
    setOpen(false)
    if (restore) trigger.current?.focus({ preventScroll: true })
  }, [])
  return (
    <div
      className="date-field"
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          close()
        }
      }}
    >
      <input
        aria-label={props.label}
        required
        value={props.value}
        placeholder={t('calendar.placeholder') + (props.starred ? ' *' : '')}
        maxLength={10}
        onChange={(e) => props.onChange(e.target.value)}
        onBlur={() => {
          const iso = dateKey(props.value.trim())
          if (iso) props.onChange(formatDateInput(iso))
        }}
      />
      <button
        type="button"
        ref={trigger}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={t('calendar.open', { label: props.label })}
        onClick={() => setOpen(!open)}
      >
        <CalendarDays size={16} aria-hidden="true" />
      </button>
      {open && <Calendar {...props} close={close} />}
    </div>
  )
}
