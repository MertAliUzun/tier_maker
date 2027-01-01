'use client'

import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import useSWR from 'swr'
import { Check, Gamepad2, Plus, Search, Trash2, X } from 'lucide-react'
import { TagInput } from './tag-input'
import {
  DIFFICULTY_OPTIONS,
  isSafeImageUrl,
  type CollectionGame,
} from './types'

type IgdbResult = {
  id: string
  igdb_id: number
  name: string
  image_url_medium: string
  release_date: string
  description: string
  platforms: string[]
  genres: string[]
  franchises: string[]
  developers: string[]
  publishers: string[]
}

type GameFormState = {
  igdb_id: number | null
  name: string
  release_date: string
  image_url_medium: string
  platforms: string[]
  description: string
  genres: string[]
  franchises: string[]
  developers: string[]
  publishers: string[]
  user_rating: string
  completion_time: string
  difficulty: string
  playtime: string
  notes: string
}

type GameFormProps = {
  game: CollectionGame
  isNew: boolean
  onSave: (game: CollectionGame) => void
  onDelete?: (id: string) => void
  onClose: () => void
}

function toFormState(game: CollectionGame): GameFormState {
  return {
    igdb_id: game.igdb_id,
    name: game.name,
    release_date: game.release_date,
    image_url_medium: game.image_url_medium,
    platforms: game.platforms,
    description: game.description,
    genres: game.genres,
    franchises: game.franchises,
    developers: game.developers,
    publishers: game.publishers,
    user_rating: game.user_rating === null ? '' : String(game.user_rating),
    completion_time: game.completion_time === null ? '' : String(game.completion_time),
    difficulty: game.difficulty,
    playtime: game.playtime === null ? '' : String(game.playtime),
    notes: game.notes,
  }
}

function parseOptionalNumber(raw: string, min: number, max: number) {
  if (raw.trim() === '') return null
  const value = Number(raw)
  if (!Number.isFinite(value)) return null
  return Math.min(max, Math.max(min, value))
}

function cleanTags(values: string[]) {
  return values.map((value) => value.trim()).filter(Boolean)
}

export function GameForm({ game, isNew, onSave, onDelete, onClose }: GameFormProps) {
  const [form, setForm] = useState<GameFormState>(() => toFormState(game))
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [filledName, setFilledName] = useState('')
  const [nameError, setNameError] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const dialogRef = useRef<HTMLElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  useEffect(() => {
    if (isNew) searchRef.current?.focus()
    else nameRef.current?.focus()
  }, [isNew])

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(timeout)
  }, [query])

  const { data: searchData, isLoading: searchLoading, error: searchError } = useSWR(
    debouncedQuery.length >= 2 ? ['/api/igdb/games', debouncedQuery] : null,
    async ([url, gameName]: [string, string]) => {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'collection', gameName }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.message || 'Game search failed.')
      return data as { items: IgdbResult[] }
    },
    { keepPreviousData: false, revalidateOnFocus: false },
  )

  function update<K extends keyof GameFormState>(key: K, value: GameFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }))
  }

  function applySearchResult(result: IgdbResult) {
    setForm((current) => ({
      ...current,
      igdb_id: result.igdb_id ?? null,
      name: result.name,
      release_date: result.release_date,
      image_url_medium: result.image_url_medium,
      platforms: result.platforms,
      description: result.description,
      genres: result.genres,
      franchises: result.franchises,
      developers: result.developers,
      publishers: result.publishers,
    }))
    setQuery('')
    setDebouncedQuery('')
    setFilledName(result.name)
    setNameError('')
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      onClose()
      return
    }
    if (event.key !== 'Tab') return

    const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])',
    )
    if (!focusable || focusable.length === 0) return

    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = form.name.trim()
    if (!name) {
      setNameError('Give the game a name before saving.')
      nameRef.current?.focus()
      return
    }

    onSave({
      ...game,
      igdb_id: form.igdb_id,
      name,
      platforms: cleanTags(form.platforms),
      release_date: form.release_date.trim(),
      description: form.description.trim(),
      genres: cleanTags(form.genres),
      franchises: cleanTags(form.franchises),
      developers: cleanTags(form.developers),
      publishers: cleanTags(form.publishers),
      image_url_medium: form.image_url_medium.trim(),
      user_rating: parseOptionalNumber(form.user_rating, 0, 10),
      completion_time: parseOptionalNumber(form.completion_time, 0, 10000),
      difficulty: form.difficulty,
      playtime: parseOptionalNumber(form.playtime, 0, 10000),
      notes: form.notes.trim(),
    })
  }

  const showCover = isSafeImageUrl(form.image_url_medium)
  const trimmedQuery = query.trim()

  return (
    <div
      className="collection-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <section
        ref={dialogRef}
        className="collection-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-form-title"
        onKeyDown={handleDialogKeyDown}
      >
        <header className="collection-modal-head">
          <div>
            <p className="collection-kicker">{isNew ? 'ADD GAME' : 'EDIT GAME'}</p>
            <h2 id="game-form-title">{isNew ? 'New collection entry' : form.name.trim() || 'Untitled game'}</h2>
          </div>
          <button className="collection-close" type="button" onClick={onClose} aria-label="Close form">
            <X aria-hidden="true" size={18} />
          </button>
        </header>

        <form className="collection-form" onSubmit={handleSubmit} noValidate>
          <div className="collection-search">
            <label className="sr-only" htmlFor="collection-game-search">
              Search IGDB for a game
            </label>
            <div className="collection-search-box">
              <Search aria-hidden="true" size={17} />
              <input
                ref={searchRef}
                id="collection-game-search"
                type="search"
                role="combobox"
                aria-expanded={trimmedQuery.length > 0}
                aria-controls="collection-search-results"
                aria-autocomplete="list"
                autoComplete="off"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) return
                  if (event.key === 'Enter') event.preventDefault()
                }}
                placeholder={
                  isNew
                    ? 'Search IGDB for a game, or fill the fields in below'
                    : 'Search IGDB to replace this game’s details'
                }
              />
              {searchLoading && <span className="steam-spinner" aria-hidden="true" />}
            </div>

            {trimmedQuery.length > 0 && (
              <div
                id="collection-search-results"
                className="collection-search-results"
                role="listbox"
                aria-label="IGDB search results"
              >
                {trimmedQuery.length < 2 ? (
                  <p className="collection-search-hint">Type at least 2 characters to search IGDB.</p>
                ) : searchLoading ? (
                  <p className="collection-search-hint">Searching IGDB games…</p>
                ) : searchError ? (
                  <p className="collection-search-hint" role="status">
                    {searchError.message}
                  </p>
                ) : searchData?.items.length ? (
                  searchData.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="collection-search-result"
                      role="option"
                      aria-selected={false}
                      onClick={() => applySearchResult(item)}
                    >
                      {isSafeImageUrl(item.image_url_medium) ? (
                        <img
                          src={item.image_url_medium}
                          alt=""
                          loading="lazy"
                          onError={(event) => {
                            event.currentTarget.style.display = 'none'
                          }}
                        />
                      ) : (
                        <span className="collection-search-result-placeholder" aria-hidden="true">
                          <Gamepad2 size={16} />
                        </span>
                      )}
                      <span className="collection-search-result-copy">
                        <span className="collection-search-result-name">{item.name}</span>
                        <span className="collection-search-result-meta">
                          {[item.release_date.slice(0, 4), item.platforms.slice(0, 2).join(', ')]
                            .filter(Boolean)
                            .join(' · ') || 'No release info'}
                        </span>
                      </span>
                      <Plus aria-hidden="true" size={16} />
                    </button>
                  ))
                ) : debouncedQuery.length >= 2 ? (
                  <p className="collection-search-hint">
                    No games found. Try another title or type the details in yourself.
                  </p>
                ) : null}
              </div>
            )}

            {filledName && (
              <p className="collection-form-note" role="status">
                <Check aria-hidden="true" size={13} />
                <span>Loaded from IGDB for {filledName}. Review the fields before saving.</span>
              </p>
            )}
          </div>

          <div className="collection-form-grid">
            <div className="collection-cover">
              <div className="collection-cover-frame">
                {showCover ? (
                  <img src={form.image_url_medium.trim()} alt={form.name ? `Cover art for ${form.name}` : 'Selected game cover'} />
                ) : (
                  <span className="collection-cover-empty" aria-hidden="true">
                    <Gamepad2 size={30} />
                  </span>
                )}
              </div>
              <p className="collection-cover-hint">Cover art comes from IGDB. Paste an image URL to use your own.</p>
            </div>

            <div className="collection-fields">
              <div className="collection-field">
                <label htmlFor="game-name">Name</label>
                <input
                  ref={nameRef}
                  id="game-name"
                  className="collection-input"
                  value={form.name}
                  maxLength={200}
                  placeholder="Game title"
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={nameError ? 'game-name-error' : undefined}
                  onChange={(event) => {
                    update('name', event.target.value)
                    if (nameError) setNameError('')
                  }}
                />
                {nameError && (
                  <p className="collection-field-error" id="game-name-error" role="alert">
                    {nameError}
                  </p>
                )}
              </div>

              <div className="collection-field-row">
                <div className="collection-field">
                  <label htmlFor="game-release">Release date</label>
                  <input
                    id="game-release"
                    className="collection-input"
                    value={form.release_date}
                    maxLength={20}
                    placeholder="YYYY-MM-DD"
                    onChange={(event) => update('release_date', event.target.value)}
                  />
                </div>
                <div className="collection-field">
                  <label htmlFor="game-image">Image URL</label>
                  <input
                    id="game-image"
                    className="collection-input"
                    value={form.image_url_medium}
                    maxLength={500}
                    inputMode="url"
                    placeholder="https://…"
                    onChange={(event) => update('image_url_medium', event.target.value)}
                  />
                </div>
              </div>

              <TagInput
                id="game-platforms"
                label="Platforms"
                values={form.platforms}
                placeholder="PC, PlayStation 5… press Enter"
                onChange={(values) => update('platforms', values)}
              />

              <div className="collection-field">
                <label htmlFor="game-description">Description</label>
                <textarea
                  id="game-description"
                  className="collection-textarea"
                  rows={4}
                  maxLength={4000}
                  value={form.description}
                  placeholder="What is this game about?"
                  onChange={(event) => update('description', event.target.value)}
                />
              </div>

              <div className="collection-field-row">
                <TagInput
                  id="game-genres"
                  label="Genres"
                  values={form.genres}
                  placeholder="RPG, Action…"
                  onChange={(values) => update('genres', values)}
                />
                <TagInput
                  id="game-franchises"
                  label="Franchises"
                  values={form.franchises}
                  placeholder="Final Fantasy…"
                  onChange={(values) => update('franchises', values)}
                />
              </div>

              <div className="collection-field-row">
                <TagInput
                  id="game-developers"
                  label="Developers"
                  values={form.developers}
                  placeholder="Studio name…"
                  onChange={(values) => update('developers', values)}
                />
                <TagInput
                  id="game-publishers"
                  label="Publishers"
                  values={form.publishers}
                  placeholder="Publisher name…"
                  onChange={(values) => update('publishers', values)}
                />
              </div>
            </div>
          </div>

          <fieldset className="collection-personal">
            <legend>Your log</legend>
            <div className="collection-personal-grid">
              <div className="collection-field">
                <label htmlFor="game-rating">Your rating</label>
                <div className="collection-number">
                  <input
                    id="game-rating"
                    className="collection-input"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={10}
                    step={0.1}
                    value={form.user_rating}
                    placeholder="0"
                    onChange={(event) => update('user_rating', event.target.value)}
                  />
                  <span aria-hidden="true">/ 10</span>
                </div>
              </div>
              <div className="collection-field">
                <label htmlFor="game-completion">Completion time</label>
                <div className="collection-number">
                  <input
                    id="game-completion"
                    className="collection-input"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={10000}
                    step={0.5}
                    value={form.completion_time}
                    placeholder="0"
                    onChange={(event) => update('completion_time', event.target.value)}
                  />
                  <span aria-hidden="true">hours</span>
                </div>
              </div>
              <div className="collection-field">
                <label htmlFor="game-difficulty">Difficulty</label>
                <select
                  id="game-difficulty"
                  className="collection-select"
                  value={form.difficulty}
                  onChange={(event) => update('difficulty', event.target.value)}
                >
                  <option value="">Not set</option>
                  {DIFFICULTY_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </div>
              <div className="collection-field">
                <label htmlFor="game-playtime">Playtime</label>
                <div className="collection-number">
                  <input
                    id="game-playtime"
                    className="collection-input"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={10000}
                    step={0.5}
                    value={form.playtime}
                    placeholder="0"
                    onChange={(event) => update('playtime', event.target.value)}
                  />
                  <span aria-hidden="true">hours</span>
                </div>
              </div>
            </div>

            <div className="collection-field">
              <label htmlFor="game-notes">Notes</label>
              <textarea
                id="game-notes"
                className="collection-textarea"
                rows={3}
                maxLength={2000}
                value={form.notes}
                placeholder="Favorite boss, where you left off, who you played with…"
                onChange={(event) => update('notes', event.target.value)}
              />
            </div>
          </fieldset>

          <footer className="collection-form-actions">
            {onDelete && (
              <div className="collection-delete-area">
                {confirmDelete ? (
                  <div className="collection-delete-confirm" role="group" aria-label="Confirm removal">
                    <span>Remove this game?</span>
                    <button
                      type="button"
                      className="collection-button collection-button-danger"
                      onClick={() => onDelete(game.id)}
                    >
                      Remove
                    </button>
                    <button type="button" className="collection-button" onClick={() => setConfirmDelete(false)}>
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="collection-button collection-button-remove"
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 aria-hidden="true" size={15} />
                    Remove game
                  </button>
                )}
              </div>
            )}
            <div className="collection-form-buttons">
              <button type="button" className="collection-button" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="collection-button collection-button-primary">
                {isNew ? 'Add to collection' : 'Save changes'}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  )
}
