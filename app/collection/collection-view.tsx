'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  GalleryVerticalEnd,
  Gamepad2,
  LayoutGrid,
  Layers3,
  Plus,
  Star,
} from 'lucide-react'
import { GameForm } from './game-form'
import { RatingStars } from './rating-stars'
import {
  COLLECTION_STORAGE_KEY,
  createEmptyGame,
  createId,
  isSafeImageUrl,
  parseStoredGames,
  type CollectionGame,
} from './types'

type FormTarget = { mode: 'add' } | { mode: 'edit'; gameId: string }
type SortKey = 'title' | 'release_date' | 'user_rating' | 'playtime' | 'completion_date'
type SortDirection = 'asc' | 'desc'
type ViewMode = 'card' | 'poster'

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'title', label: 'Title' },
  { key: 'release_date', label: 'Release date' },
  { key: 'user_rating', label: 'User score' },
  { key: 'playtime', label: 'Playtime' },
  { key: 'completion_date', label: 'Completion date' },
]

const VIEW_OPTIONS: { key: ViewMode; label: string; icon: typeof LayoutGrid }[] = [
  { key: 'card', label: 'Card', icon: LayoutGrid },
  { key: 'poster', label: 'Poster', icon: GalleryVerticalEnd },
]

function formatNumber(value: number) {
  return Math.round(value * 10) / 10
}

function sortValue(game: CollectionGame, key: SortKey) {
  switch (key) {
    case 'title':
      return game.name
    case 'release_date':
      return game.release_date || null
    case 'completion_date':
      return game.completion_date || null
    case 'user_rating':
      return game.user_rating
    case 'playtime':
      return game.playtime
  }
}

function sortGames(games: CollectionGame[], key: SortKey, direction: SortDirection) {
  const factor = direction === 'asc' ? 1 : -1
  return [...games].sort((a, b) => {
    const aValue = sortValue(a, key)
    const bValue = sortValue(b, key)
    // Games without a value for the chosen field always sink to the bottom.
    if (aValue === null && bValue === null) return a.name.localeCompare(b.name)
    if (aValue === null) return 1
    if (bValue === null) return -1
    const comparison =
      typeof aValue === 'number' && typeof bValue === 'number'
        ? aValue - bValue
        : String(aValue).localeCompare(String(bValue), undefined, {
            sensitivity: 'base',
            numeric: true,
          })
    if (comparison === 0) return a.name.localeCompare(b.name)
    return comparison * factor
  })
}

export function CollectionView() {
  const [games, setGames] = useState<CollectionGame[]>(() => {
    if (typeof window === 'undefined') return []
    return parseStoredGames(window.localStorage.getItem(COLLECTION_STORAGE_KEY))
  })
  const [isMounted, setIsMounted] = useState(false)
  const [formTarget, setFormTarget] = useState<FormTarget | null>(null)
  const [sortKey, setSortKey] = useState<SortKey>('title')
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc')
  const [viewMode, setViewMode] = useState<ViewMode>('card')

  useEffect(() => {
    setIsMounted(true)
  }, [])

  useEffect(() => {
    if (!isMounted) return
    try {
      window.localStorage.setItem(COLLECTION_STORAGE_KEY, JSON.stringify(games))
    } catch {
      // Storage can be unavailable in private mode; the collection still works for this session.
    }
  }, [games, isMounted])

  function handleSave(game: CollectionGame) {
    setGames((current) => {
      if (current.some((entry) => entry.id === game.id)) {
        return current.map((entry) => (entry.id === game.id ? game : entry))
      }
      return [{ ...game, id: createId(), added_at: Date.now() }, ...current]
    })
    setFormTarget(null)
  }

  function handleDelete(id: string) {
    setGames((current) => current.filter((entry) => entry.id !== id))
    setFormTarget(null)
  }

  function handleSortSelect(key: SortKey) {
    if (key === sortKey) {
      setSortDirection((current) => (current === 'asc' ? 'desc' : 'asc'))
      return
    }
    setSortKey(key)
    setSortDirection(key === 'title' ? 'asc' : 'desc')
  }

  const sortedGames = useMemo(
    () => sortGames(games, sortKey, sortDirection),
    [games, sortKey, sortDirection],
  )

  if (!isMounted) return null

  const ratedGames = games.filter((game) => game.user_rating !== null)
  const averageRating = ratedGames.length
    ? ratedGames.reduce((total, game) => total + (game.user_rating ?? 0), 0) / ratedGames.length
    : null
  const totalPlaytime = games.reduce((total, game) => total + (game.playtime ?? 0), 0)

  const editingGame =
    formTarget?.mode === 'edit' ? games.find((game) => game.id === formTarget.gameId) ?? null : null
  const formGame = formTarget ? (formTarget.mode === 'edit' ? editingGame : createEmptyGame()) : null
  const isPosterView = viewMode === 'poster'

  return (
    <main className="app dark collection-app">
      <header className="site-header">
        <a className="brand" href="/" aria-label="tierly home">
          <span className="brand-mark">
            <Layers3 aria-hidden="true" />
          </span>
          <span>tierly</span>
        </a>
        <nav className="topbar-switch" aria-label="Main navigation">
          <a className="topbar-active" href="/" aria-current="page">
            Collection
          </a>
          <a href="/tiers">Tiers</a>
          <a href="/list">Lists</a>
          <a href="/recap">Recap</a>
        </nav>
      </header>

      <div className="workspace collection-workspace">
        <section className="collection-hero">
          <div>
            <p className="collection-kicker">YOUR SHELF</p>
            <h1>Your game collection.</h1>
            {games.length > 0 && (
              <p className="collection-stats" role="status">
                <span>{games.length} {games.length === 1 ? 'game' : 'games'}</span>
                {averageRating !== null && (
                  <span>avg {averageRating.toFixed(1)} / 10</span>
                )}
                {totalPlaytime > 0 && (
                  <span>{totalPlaytime.toLocaleString('en-US')}h played</span>
                )}
              </p>
            )}
          </div>
          <button
            className="collection-add-button"
            type="button"
            onClick={() => setFormTarget({ mode: 'add' })}
          >
            <Plus aria-hidden="true" size={17} />
            Add new game
          </button>
        </section>

        {games.length === 0 ? (
          <section className="collection-empty">
            <span className="collection-empty-icon" aria-hidden="true">
              <Gamepad2 size={26} />
            </span>
            <h2>Nothing on the shelf yet</h2>
            <p>Add your first game to start the collection. Search IGDB or type the details in yourself.</p>
            <button
              className="collection-add-button"
              type="button"
              onClick={() => setFormTarget({ mode: 'add' })}
            >
              <Plus aria-hidden="true" size={17} />
              Add new game
            </button>
          </section>
        ) : (
          <>
            <div className="collection-toolbar">
              <div className="collection-sort" role="group" aria-label="Sort collection">
                <span className="collection-sort-label" aria-hidden="true">
                  Sort
                </span>
                {SORT_OPTIONS.map((option) => {
                  const isActive = option.key === sortKey
                  const directionLabel = sortDirection === 'asc' ? 'ascending' : 'descending'
                  return (
                    <button
                      key={option.key}
                      type="button"
                      className={`collection-sort-button${isActive ? ' is-active' : ''}`}
                      aria-pressed={isActive}
                      title={
                        isActive
                          ? `Sorted by ${option.label}, ${directionLabel}. Select again to reverse.`
                          : `Sort by ${option.label}`
                      }
                      onClick={() => handleSortSelect(option.key)}
                    >
                      {option.label}
                      {isActive &&
                        (sortDirection === 'asc' ? (
                          <ArrowUp aria-hidden="true" size={12} />
                        ) : (
                          <ArrowDown aria-hidden="true" size={12} />
                        ))}
                    </button>
                  )
                })}
              </div>

              <div className="collection-view-toggle" role="group" aria-label="Collection view">
                {VIEW_OPTIONS.map((option) => {
                  const Icon = option.icon
                  return (
                    <button
                      key={option.key}
                      type="button"
                      aria-pressed={viewMode === option.key}
                      onClick={() => setViewMode(option.key)}
                    >
                      <Icon aria-hidden="true" size={15} />
                      {option.label} view
                    </button>
                  )
                })}
              </div>
            </div>

            <ul
              className={`collection-grid${isPosterView ? ' is-poster' : ''}`}
              aria-label="Your games"
            >
              {sortedGames.map((game) => (
                <li key={game.id}>
                  <button
                    type="button"
                    className={`collection-card${isPosterView ? ' collection-card-poster' : ''}`}
                    aria-label={`Edit ${game.name}${
                      game.user_rating !== null
                        ? `, rated ${formatNumber(game.user_rating)} out of 10`
                        : ''
                    }`}
                    onClick={() => setFormTarget({ mode: 'edit', gameId: game.id })}
                  >
                    <span className="collection-card-media">
                      {isSafeImageUrl(game.image_url_medium) ? (
                        <img
                          src={game.image_url_medium}
                          alt=""
                          loading="lazy"
                          onError={(event) => {
                            event.currentTarget.style.display = 'none'
                          }}
                        />
                      ) : (
                        <span className="collection-card-placeholder" aria-hidden="true">
                          <Gamepad2 size={26} />
                        </span>
                      )}
                      {isPosterView && game.user_rating !== null && (
                        <span className="collection-card-rating">
                          <Star aria-hidden="true" size={11} />
                          {formatNumber(game.user_rating)}
                        </span>
                      )}
                    </span>
                    {!isPosterView && (
                      <span className="collection-card-body">
                        <span className="collection-card-title">{game.name}</span>
                        {game.user_rating !== null && <RatingStars value={game.user_rating} />}
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      {formTarget && formGame && (
        <GameForm
          key={formTarget.mode === 'edit' ? formTarget.gameId : 'new'}
          game={formGame}
          isNew={formTarget.mode === 'add'}
          onSave={handleSave}
          onDelete={formTarget.mode === 'edit' ? handleDelete : undefined}
          onClose={() => setFormTarget(null)}
        />
      )}
    </main>
  )
}
