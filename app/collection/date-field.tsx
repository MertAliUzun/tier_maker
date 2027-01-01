'use client'

import { CalendarDays, X } from 'lucide-react'
import { formatDisplayDate } from './types'

type DateFieldProps = {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
}

export function DateField({ id, label, value, onChange }: DateFieldProps) {
  const display = formatDisplayDate(value)
  const readable = display || value.trim()
  const dateValue = display ? value.trim() : ''

  return (
    <div className="collection-field">
      <label htmlFor={id}>{label}</label>
      <div className="collection-date">
        <CalendarDays className="collection-date-icon" aria-hidden="true" size={16} />
        <span className={`collection-date-value${readable ? '' : ' is-placeholder'}`}>
          {readable || 'Select a date'}
        </span>
        {readable && (
          <button
            type="button"
            className="collection-date-clear"
            aria-label={`Clear ${label.toLowerCase()}`}
            onClick={() => onChange('')}
          >
            <X aria-hidden="true" size={13} />
          </button>
        )}
        <input
          id={id}
          type="date"
          className="collection-date-input"
          value={dateValue}
          onChange={(event) => onChange(event.target.value)}
          onClick={(event) => {
            try {
              event.currentTarget.showPicker?.()
            } catch {
              // Some browsers cannot open the picker programmatically; the native control still works.
            }
          }}
        />
      </div>
    </div>
  )
}
