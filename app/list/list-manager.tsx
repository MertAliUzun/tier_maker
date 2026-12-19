'use client'

import { useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'

type ListChoice = {
  id: string
  title: string
  categoryCount: number
  pickedCount: number
}

type AwardsListManagerProps = {
  lists: ListChoice[]
  activeListId: string
  onSelectList: (id: string) => void
  onMoveList: (id: string, direction: -1 | 1) => void
  onCreateList: (title: string) => void
}

export function AwardsListManager({
  lists,
  activeListId,
  onSelectList,
  onMoveList,
  onCreateList,
}: AwardsListManagerProps) {
  const [isCreating, setIsCreating] = useState(false)
  const [draftTitle, setDraftTitle] = useState('')
  const [createError, setCreateError] = useState('')

  function submitNewList(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = draftTitle.trim()

    if (!title) {
      setCreateError('Enter a name for your list.')
      return
    }

    if (lists.some((list) => list.title.trim().toLocaleLowerCase() === title.toLocaleLowerCase())) {
      setCreateError('A list with that name already exists.')
      return
    }

    onCreateList(title)
    setDraftTitle('')
    setCreateError('')
    setIsCreating(false)
  }

  function handleNameKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) {
      event.preventDefault()
    }
  }

  function openCreateForm() {
    setDraftTitle('')
    setCreateError('')
    setIsCreating(true)
  }

  function closeCreateForm() {
    setDraftTitle('')
    setCreateError('')
    setIsCreating(false)
  }

  return (
    <section className="awards-list-manager" aria-labelledby="awards-list-manager-heading">
      <div className="awards-list-manager-heading">
        <div>
          <p className="awards-eyebrow">YOUR COLLECTION</p>
          <h2 id="awards-list-manager-heading">Choose a list</h2>
        </div>
        <div className="awards-list-manager-summary">
          <span>{lists.length} {lists.length === 1 ? 'list' : 'lists'}</span>
          <span aria-hidden="true">·</span>
          <span>Use arrows to reorder</span>
        </div>
      </div>

      <ul className="awards-list-chooser" aria-label="Your awards lists">
        {lists.map((list, index) => {
          const isActive = list.id === activeListId
          const accessibleTitle = list.title || 'Untitled list'

          return (
            <li className={`awards-list-card${isActive ? ' is-active' : ''}`} key={list.id}>
              <button
                className="awards-list-select"
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectList(list.id)}
              >
                <span className="awards-list-select-heading">
                  <span className="awards-list-name">{accessibleTitle}</span>
                  {isActive && <span className="awards-list-current">Current</span>}
                </span>
                <span className="awards-list-meta">
                  <span>{list.categoryCount} categories</span>
                  <span aria-hidden="true">·</span>
                  <span>{list.pickedCount} picked</span>
                </span>
              </button>
              <div className="awards-list-order" aria-label={`Reorder ${accessibleTitle}`}>
                <button
                  type="button"
                  aria-label={`Move ${accessibleTitle} earlier`}
                  title="Move earlier"
                  disabled={index === 0}
                  onClick={() => onMoveList(list.id, -1)}
                >
                  <ArrowUp aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label={`Move ${accessibleTitle} later`}
                  title="Move later"
                  disabled={index === lists.length - 1}
                  onClick={() => onMoveList(list.id, 1)}
                >
                  <ArrowDown aria-hidden="true" />
                </button>
              </div>
            </li>
          )
        })}
        {isCreating ? (
          <li className="awards-list-create-wrap">
            <form className="awards-list-create" onSubmit={submitNewList}>
              <label className="sr-only" htmlFor="new-awards-list-title">New list name</label>
              <input
                id="new-awards-list-title"
                type="text"
                autoFocus
                maxLength={64}
                placeholder="Name your list"
                value={draftTitle}
                aria-invalid={Boolean(createError)}
                aria-describedby={createError ? 'awards-list-create-error' : undefined}
                onKeyDown={handleNameKeyDown}
                onChange={(event) => {
                  setDraftTitle(event.target.value)
                  if (createError) setCreateError('')
                }}
              />
              <div className="awards-list-create-actions">
                <button className="awards-list-create-submit" type="submit">Create list</button>
                <button className="awards-list-create-cancel" type="button" onClick={closeCreateForm} aria-label="Cancel creating a list">
                  <X aria-hidden="true" />
                </button>
              </div>
              {createError && <p className="awards-list-create-error" id="awards-list-create-error" role="alert">{createError}</p>}
            </form>
          </li>
        ) : (
          <li className="awards-list-add-wrap">
            <button className="awards-list-add" type="button" onClick={openCreateForm}>
              <span className="awards-list-add-icon"><Plus aria-hidden="true" /></span>
              <span>Create custom list</span>
            </button>
          </li>
        )}
      </ul>
    </section>
  )
}
