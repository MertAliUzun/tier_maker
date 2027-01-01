'use client'

import { useState } from 'react'
import type { KeyboardEvent } from 'react'
import { X } from 'lucide-react'

type TagInputProps = {
  id: string
  label: string
  values: string[]
  placeholder?: string
  onChange: (values: string[]) => void
}

export function TagInput({ id, label, values, placeholder, onChange }: TagInputProps) {
  const [draft, setDraft] = useState('')

  function commitDraft() {
    const additions = draft
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean)
    setDraft('')
    if (additions.length === 0) return

    const next = [...values]
    for (const addition of additions) {
      const trimmed = addition.slice(0, 80)
      if (!next.some((value) => value.toLowerCase() === trimmed.toLowerCase())) {
        next.push(trimmed)
      }
    }
    onChange(next)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) return
      event.preventDefault()
      commitDraft()
      return
    }
    if (event.key === 'Backspace' && draft === '' && values.length > 0) {
      onChange(values.slice(0, -1))
    }
  }

  return (
    <div className="collection-field">
      <label htmlFor={id}>{label}</label>
      <div className="collection-tags">
        {values.map((value) => (
          <span className="collection-tag" key={value}>
            {value}
            <button
              type="button"
              aria-label={`Remove ${value}`}
              onClick={() => onChange(values.filter((entry) => entry !== value))}
            >
              <X aria-hidden="true" size={12} />
            </button>
          </span>
        ))}
        <input
          id={id}
          value={draft}
          maxLength={80}
          placeholder={values.length > 0 ? '' : placeholder}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={commitDraft}
        />
      </div>
    </div>
  )
}
