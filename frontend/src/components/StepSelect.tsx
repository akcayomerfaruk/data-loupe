import type { CSSProperties, ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useI18n } from '../i18n'
import { SelectBox } from './SelectBox'

/** Önceki ve sonraki düğmeleri arasında seçim kutusu. */
export function StepSelect<Value extends number | string>({
  previousLabel,
  nextLabel,
  value,
  options,
  onChange,
  narrowOnly,
  fit,
  ...select
}: {
  label: string
  previousLabel: string
  nextLabel: string
  value: Value
  options: { value: Value; label: string; detail?: string }[]
  onChange: (value: Value) => void
  /** Geniş ekranda yanda liste vardır, yalnızca dar ekranda onun yerini tutar. */
  narrowOnly?: boolean
  /** En uzun adın harf sayısı. Verilirse kutu geniş ekranda bu ada göre daralır, adlar değişince oynamaz. */
  fit?: number
  searchable?: boolean
  searchPlaceholder?: string
}) {
  const { formatNumber } = useI18n()
  const index = options.findIndex((option) => option.value === value)
  const last = options.length - 1
  return (
    <div
      className={`step-select ${narrowOnly ? 'column-mobile' : ''}`}
      style={fit ? ({ '--fit': `${fit}ch` } as CSSProperties) : undefined}
    >
      <StepButton
        label={previousLabel}
        disabled={index <= 0}
        onClick={() => onChange(options[index - 1].value)}
      >
        <ChevronLeft size={20} aria-hidden="true" />
      </StepButton>
      <SelectBox
        {...select}
        value={value}
        options={options}
        onChange={onChange}
        suffix={`${formatNumber(index + 1)} / ${formatNumber(last + 1)}`}
      />
      <StepButton
        label={nextLabel}
        disabled={index === last}
        onClick={() => onChange(options[index + 1].value)}
      >
        <ChevronRight size={20} aria-hidden="true" />
      </StepButton>
    </div>
  )
}

/** Uçta `disabled` yerine `aria-disabled`: yoksa son öğeye gelince klavye odağı kaybolurdu. */
function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      aria-disabled={disabled}
      onClick={() => {
        if (!disabled) onClick()
      }}
    >
      {children}
    </button>
  )
}
