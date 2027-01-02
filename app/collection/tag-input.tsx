'use client'

import { useRef, useState } from 'react'
import type { FocusEvent, KeyboardEvent } from 'react'
import { Pencil, X } from 'lucide-react'

type TagInputProps = {
  id: string
  label: string
  values: string[]
  placeholder?: string
  onChange: (values: string[]) => void
}

export function TagInput({ id, label, values, placeholder, onChange }: TagInputProps) {
  const [draft, setDraft] = useState('')
  const [isEditing, setIsEditing] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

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

  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    const nextFocus = event.relatedTarget as Node | null
    if (nextFocus && event.currentTarget.contains(nextFocus)) return
    const container = event.currentTarget
    // Removing a chip unmounts the focused button; wait a tick to see if focus returns to the input.
    window.setTimeout(() => {
      if (container.isConnected && container.contains(document.activeElement)) return
      commitDraft()
      setIsEditing(false)
    }, 0)
  }

  function removeTag(tag: string) {
    onChange(values.filter((entry) => entry !== tag))
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  if (!isEditing && values.length > 0) {
    const summary = values.join(', ')
    return (
      <div className="collection-field">
        <span className="collection-field-label" id={`${id}-label`}>
          {label}
        </span>
        <button
          type="button"
          className="collection-tags-preview"
          aria-labelledby={`${id}-label ${id}-summary`}
          onClick={() => setIsEditing(true)}
        >
          <span className="collection-tags-preview-text" id={`${id}-summary`} title={summary}>
            {summary}
          </span>
          <Pencil aria-hidden="true" size={13} />
        </button>
      </div>
    )
  }

  return (
    <div className="collection-field">
      <label htmlFor={id}>{label}</label>
      <div className="collection-tags" onBlur={handleBlur}>
        {values.map((value) => (
          <span className="collection-tag" key={value}>
            <span className="collection-tag-text" title={value}>
              {value}
            </span>
            <button type="button" aria-label={`Remove ${value}`} onClick={() => removeTag(value)}>
              <X aria-hidden="true" size={12} />
            </button>
          </span>
        ))}
        <input
          key="tag-input"
          ref={inputRef}
          id={id}
          // Focus the freshly opened editor so typing starts right away.
          autoFocus={isEditing}
          value={draft}
          maxLength={80}
          placeholder={placeholder}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={handleKeyDown}
        />
      </div>
    </div>
  )
}
