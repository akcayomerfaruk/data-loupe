import type { ReactNode } from 'react'
import { useSlidingIndicator } from './useSlidingIndicator'

/** Yan yana birkaç seçenekten biri: tema, dil, aykırı değer sütunu. */
export function Segmented<Value extends string>({
  label,
  showLabel,
  name,
  value,
  options,
  onChange,
}: {
  label: string
  showLabel?: boolean
  /** Aynı sayfadaki öbür gruplardan ayıran ad. */
  name: string
  value: Value
  options: { value: Value; label: string; lang?: string; mark?: ReactNode; translate?: 'no' }[]
  onChange: (value: Value) => void
}) {
  const [list, indicator] = useSlidingIndicator<HTMLDivElement>('[data-selected]', value)
  return (
    <fieldset className="segmented-field">
      <legend className={showLabel ? undefined : 'sr-only'}>{label}</legend>
      <div className="segmented" ref={list}>
        <span className="segmented-indicator" ref={indicator} aria-hidden="true" />
        {options.map((option) => (
          <label
            key={option.value}
            lang={option.lang}
            translate={option.translate}
            data-selected={option.value === value || undefined}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
            />
            <span>{option.label}</span>
            {option.mark}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
