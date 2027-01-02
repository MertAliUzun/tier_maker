'use client'

import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import useSWR from 'swr'
import {
  Bookmark,
  Check,
  CircleCheck,
  CircleSlash,
  Eye,
  Gamepad2,
  Handshake,
  MonitorSmartphone,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { DateField } from './date-field'
import { HypeRating } from './hype-rating'
import { PlaytimeField } from './playtime-field'
import { StarRating } from './star-rating'
import { TagInput } from './tag-input'
import {
  DIFFICULTY_OPTIONS,
  MAX_PLAYTIME_MINUTES,
  OWNERSHIP_OPTIONS,
  PLAYED_STATUS_OPTIONS,
  isSafeImageUrl,
  type CollectionGame,
  type Ownership,
  type PlayedStatus,
} from './types'

const PLAYED_STATUS_ICONS: Record<PlayedStatus, typeof CircleCheck> = {
  completed: CircleCheck,
  dropped: CircleSlash,
  backlog: Bookmark,
}

const OWNERSHIP_ICONS: Record<Ownership, typeof Package> = {
  digital: MonitorSmartphone,
  owned: Package,
  borrowed: Handshake,
  watched: Eye,
}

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
  sorting_title: string
  release_date: string
  image_url_medium: string
  platforms: string[]
  description: string
  genres: string[]
  franchises: string[]
  developers: string[]
  publishers: string[]
  user_rating: number | null
  hype_score: number | null
  platinum: boolean
  played_status: PlayedStatus
  ownership: Ownership
  completion_date: string
  difficulty: string
  playtime_minutes: number | null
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
    sorting_title: game.sorting_title,
    release_date: game.release_date,
    image_url_medium: game.image_url_medium,
    platforms: game.platforms,
    description: game.description,
    genres: game.genres,
    franchises: game.franchises,
    developers: game.developers,
    publishers: game.publishers,
    user_rating: game.user_rating,
    hype_score: game.hype_score,
    platinum: game.platinum,
    played_status: game.played_status,
    ownership: game.ownership,
    completion_date: game.completion_date,
    difficulty: game.difficulty,
    playtime_minutes: game.playtime_minutes,
    notes: game.notes,
  }
}

function normalizePlaytimeMinutes(value: number | null) {
  if (value === null || !Number.isFinite(value)) return null
  return Math.min(MAX_PLAYTIME_MINUTES, Math.max(0, Math.round(value)))
}

function cleanTags(values: string[]) {
  return values.map((value) => value.trim()).filter(Boolean)
}

export function GameForm({ game, isNew, onSave, onDelete, onClose }: GameFormProps) {
  const [form, setForm] = useState<GameFormState>(() => toFormState(game))
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [filledName, setFilledName] = useState('')
  const [searchPinned, setSearchPinned] = useState(false)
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
    setSearchPinned(false)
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
      sorting_title: form.sorting_title.trim(),
      platforms: cleanTags(form.platforms),
      release_date: form.release_date.trim(),
      description: form.description.trim(),
      genres: cleanTags(form.genres),
      franchises: cleanTags(form.franchises),
      developers: cleanTags(form.developers),
      publishers: cleanTags(form.publishers),
      image_url_medium: form.image_url_medium.trim(),
      user_rating:
        form.user_rating === null
          ? null
          : Math.min(10, Math.max(0, Math.round(form.user_rating * 2) / 2)),
      hype_score:
        form.hype_score === null
          ? null
          : Math.min(5, Math.max(0, Math.round(form.hype_score * 2) / 2)),
      platinum: form.platinum,
      played_status: form.played_status,
      ownership: form.ownership,
      completion_date: form.completion_date.trim(),
      difficulty: form.difficulty,
      playtime_minutes: normalizePlaytimeMinutes(form.playtime_minutes),
      notes: form.notes.trim(),
    })
  }

  const showCover = isSafeImageUrl(form.image_url_medium)
  const trimmedQuery = query.trim()
  const isSearchCollapsed = form.igdb_id !== null && !searchPinned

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
          {isNew && (
          <div
            className={`collection-search${isSearchCollapsed ? ' is-collapsed' : ''}`}
            onMouseDown={() => {
              if (isSearchCollapsed) setSearchPinned(true)
            }}
          >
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
          )}

          <div className="collection-form-body">
            <aside className="collection-panel collection-aside">
              <p className="collection-panel-title">Cover &amp; description</p>
              <div className="collection-cover-frame">
                {showCover ? (
                  <img src={form.image_url_medium.trim()} alt={form.name ? `Cover art for ${form.name}` : 'Selected game cover'} />
                ) : (
                  <span className="collection-cover-empty" aria-hidden="true">
                    <Gamepad2 size={28} />
                    <span>No cover yet</span>
                  </span>
                )}
              </div>
              <div className="collection-field">
                <label htmlFor="game-description">Description</label>
                <textarea
                  id="game-description"
                  className="collection-textarea collection-textarea-description"
                  rows={6}
                  maxLength={4000}
                  value={form.description}
                  placeholder="What is this game about?"
                  onChange={(event) => update('description', event.target.value)}
                />
              </div>
            </aside>

            <div className="collection-form-main">
              <section className="collection-panel collection-details">
                <p className="collection-panel-title">Game details</p>
                <div className="collection-details-grid">
                  <div className="collection-field collection-field-wide">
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

                  <div className="collection-field collection-field-wide">
                    <label htmlFor="game-sorting-title">Sorting title</label>
                    <input
                      id="game-sorting-title"
                      className="collection-input"
                      value={form.sorting_title}
                      maxLength={200}
                      placeholder="Optional — sorts instead of the name when set"
                      onChange={(event) => update('sorting_title', event.target.value)}
                    />
                  </div>

                  <DateField
                    id="game-release"
                    label="Release date"
                    value={form.release_date}
                    onChange={(value) => update('release_date', value)}
                  />
                  <TagInput
                    id="game-platforms"
                    label="Platforms"
                    values={form.platforms}
                    placeholder="PC, PlayStation 5… press Enter"
                    onChange={(values) => update('platforms', values)}
                  />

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

                  <div
                    className="collection-field collection-field-wide"
                    role="radiogroup"
                    aria-labelledby="game-ownership-label"
                  >
                    <span className="collection-field-label" id="game-ownership-label">
                      Ownership
                    </span>
                    <div className="collection-segmented collection-segmented-4">
                      {OWNERSHIP_OPTIONS.map((option) => {
                        const Icon = OWNERSHIP_ICONS[option.value]
                        const isActive = form.ownership === option.value
                        return (
                          <label
                            key={option.value}
                            className={`collection-segmented-option${isActive ? ' is-active' : ''}`}
                          >
                            <input
                              type="radio"
                              name="game-ownership"
                              value={option.value}
                              checked={isActive}
                              onChange={() => update('ownership', option.value)}
                            />
                            <Icon aria-hidden="true" size={14} />
                            <span>{option.label}</span>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <fieldset className="collection-panel collection-personal">
            <legend className="sr-only">Your log</legend>
                <p className="collection-panel-title" aria-hidden="true">
                  Your log
                </p>
                <div className="collection-field" role="radiogroup" aria-labelledby="game-status-label">
                  <span className="collection-field-label" id="game-status-label">
                    Played status
                  </span>
                  <div className="collection-segmented">
                    {PLAYED_STATUS_OPTIONS.map((option) => {
                      const Icon = PLAYED_STATUS_ICONS[option.value]
                      const isActive = form.played_status === option.value
                      return (
                        <label
                          key={option.value}
                          className={`collection-segmented-option${isActive ? ' is-active' : ''}`}
                        >
                          <input
                            type="radio"
                            name="played-status"
                            value={option.value}
                            checked={isActive}
                            onChange={() => update('played_status', option.value)}
                          />
                          <Icon aria-hidden="true" size={14} />
                          <span>{option.label}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
                <div className="collection-personal-grid">
                  <DateField
                    id="game-completion"
                    label="Completion date"
                    value={form.completion_date}
                    onChange={(value) => update('completion_date', value)}
                  />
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
                  <PlaytimeField
                    id="game-playtime"
                    label="Playtime"
                    value={form.playtime_minutes}
                    onChange={(value) => update('playtime_minutes', value)}
                  />
                </div>

                <div className="collection-log-row">
                  {form.played_status === 'backlog' ? (
                    <div className="collection-field collection-rating-field">
                      <span className="collection-field-label">Hype</span>
                      <HypeRating
                        value={form.hype_score}
                        onChange={(value) => update('hype_score', value)}
                      />
                    </div>
                  ) : (
                    <div className="collection-field collection-rating-field">
                      <span className="collection-field-label">Your rating</span>
                      <StarRating
                        value={form.user_rating}
                        onChange={(value) => update('user_rating', value)}
                        platinum={form.platinum}
                        onPlatinumChange={(value) => update('platinum', value)}
                      />
                    </div>
                  )}

                  <div className="collection-field">
                    <label htmlFor="game-notes">Notes</label>
                    <textarea
                      id="game-notes"
                      className="collection-textarea collection-textarea-notes"
                      rows={3}
                      maxLength={2000}
                      value={form.notes}
                      placeholder="Favorite boss, where you left off, who you played with…"
                      onChange={(event) => update('notes', event.target.value)}
                    />
                  </div>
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
