'use client'

import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { ArrowLeft, Plus, X } from 'lucide-react'

type ListChoice = { id: string; title: string }

type AwardsListManagerProps = {
  lists: ListChoice[]
  activeListId: string
  onSelectList: (id: string) => void
  onMoveList: (id: string, direction: -1 | 1) => void
  onCreateList: (title: string) => void
  onDeleteList: (id: string) => void
}

export function AwardsListManager({
  lists,
  activeListId,
  onSelectList,
  onMoveList,
  onCreateList,
  onDeleteList,
}: AwardsListManagerProps) {
  const [isCreating, setIsCreating] = useState(false)
  const [draftTitle, setDraftTitle] = useState('')
  const [createError, setCreateError] = useState('')
  const [pendingDelete, setPendingDelete] = useState<ListChoice | null>(null)
  const cancelDeleteRef = useRef<HTMLButtonElement>(null)
  const deleteTriggerRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (pendingDelete) {
      cancelDeleteRef.current?.focus()
      return
    }

    if (deleteTriggerRef.current) {
      const trigger = deleteTriggerRef.current
      deleteTriggerRef.current = null
      if (trigger.isConnected) {
        trigger.focus()
      } else {
        document.querySelector<HTMLButtonElement>('.awards-list-card.is-active .awards-list-select')?.focus()
      }
    }
  }, [pendingDelete])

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

  function confirmDeleteList(list: ListChoice, trigger: HTMLButtonElement) {
    if (lists.length === 1) return
    deleteTriggerRef.current = trigger
    setPendingDelete(list)
  }

  function handleDeleteDialogKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      setPendingDelete(null)
      return
    }

    if (event.key === 'Tab') {
      event.preventDefault()
      const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')
      const nextIndex = Array.from(buttons).indexOf(document.activeElement as HTMLButtonElement) === 0 ? 1 : 0
      buttons[nextIndex]?.focus()
    }
  }

  function deletePendingList() {
    if (!pendingDelete || lists.length === 1) return
    onDeleteList(pendingDelete.id)
    setPendingDelete(null)
  }

  return (
    <section className="awards-list-manager" aria-label="Awards lists">
      <ul className="awards-list-chooser" aria-label="Your awards lists">
        {lists.map((list, index) => {
          const isActive = list.id === activeListId
          const accessibleTitle = list.title || 'Untitled list'

          return (
            <li className="awards-list-item" key={list.id}>
              <div className={`awards-list-card${isActive ? ' is-active' : ''}`}>
                <button
                  className="awards-list-reorder"
                  type="button"
                  aria-label={`Move ${accessibleTitle} left`}
                  title="Move left"
                  disabled={index === 0}
                  onClick={() => onMoveList(list.id, -1)}
                >
                  <ArrowLeft aria-hidden="true" />
                </button>
                <button
                  className="awards-list-select"
                  type="button"
                  aria-pressed={isActive}
                  title={accessibleTitle}
                  onClick={() => onSelectList(list.id)}
                >
                  {accessibleTitle}
                </button>
                <button
                  className="awards-list-delete"
                  type="button"
                  aria-label={`Delete ${accessibleTitle}`}
                  title={lists.length === 1 ? 'At least one list must remain' : `Delete ${accessibleTitle}`}
                  disabled={lists.length === 1}
                  onClick={(event) => confirmDeleteList(list, event.currentTarget)}
                >
                  <X aria-hidden="true" />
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
                placeholder="List name"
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
                <button className="awards-list-create-submit" type="submit">Add</button>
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
              <Plus aria-hidden="true" />
              <span>Add list</span>
            </button>
          </li>
        )}
      </ul>
      {pendingDelete && (
        <div className="list-delete-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPendingDelete(null) }}>
          <section
            className="list-delete-dialog"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="list-delete-title"
            aria-describedby="list-delete-description"
            onKeyDown={handleDeleteDialogKeyDown}
          >
            <p className="awards-eyebrow">REMOVE AWARDS LIST</p>
            <h2 id="list-delete-title">Delete “{pendingDelete.title || 'Untitled list'}”?</h2>
            <p id="list-delete-description">This list and all of its categories and picks will be removed from this device. This can&apos;t be undone.</p>
            <div className="list-delete-actions">
              <button ref={cancelDeleteRef} className="list-delete-cancel" type="button" onClick={() => setPendingDelete(null)}>Keep list</button>
              <button className="list-delete-confirm" type="button" onClick={deletePendingList}>Delete list</button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}
