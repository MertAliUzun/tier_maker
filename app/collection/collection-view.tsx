'use client'

import { useEffect, useState } from 'react'
import { Gamepad2, Layers3, Plus, Star } from 'lucide-react'
import { GameForm } from './game-form'
import {
  COLLECTION_STORAGE_KEY,
  createEmptyGame,
  createId,
  isSafeImageUrl,
  parseStoredGames,
  type CollectionGame,
} from './types'

type FormTarget = { mode: 'add' } | { mode: 'edit'; gameId: string }

function formatNumber(value: number) {
  return Math.round(value * 10) / 10
}

function gameMeta(game: CollectionGame) {
  const year = game.release_date ? game.release_date.slice(0, 4) : ''
  const parts = [year, game.platforms[0], game.playtime ? `${formatNumber(game.playtime)}h` : '']
  return parts.filter(Boolean).join(' · ')
}

export function CollectionView() {
  const [games, setGames] = useState<CollectionGame[]>(() => {
    if (typeof window === 'undefined') return []
    return parseStoredGames(window.localStorage.getItem(COLLECTION_STORAGE_KEY))
  })
  const [isMounted, setIsMounted] = useState(false)
  const [formTarget, setFormTarget] = useState<FormTarget | null>(null)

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

  if (!isMounted) return null

  const ratedGames = games.filter((game) => game.user_rating !== null)
  const averageRating = ratedGames.length
    ? ratedGames.reduce((total, game) => total + (game.user_rating ?? 0), 0) / ratedGames.length
    : null
  const totalPlaytime = games.reduce((total, game) => total + (game.playtime ?? 0), 0)

  const editingGame =
    formTarget?.mode === 'edit' ? games.find((game) => game.id === formTarget.gameId) ?? null : null
  const formGame = formTarget ? (formTarget.mode === 'edit' ? editingGame : createEmptyGame()) : null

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
            <p className="collection-lede">
              Search IGDB, keep the details that matter, and log how each game went.
            </p>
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
          <ul className="collection-grid" aria-label="Your games">
            {games.map((game) => (
              <li key={game.id}>
                <button
                  type="button"
                  className="collection-card"
                  aria-label={`Edit ${game.name}`}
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
                    {game.user_rating !== null && (
                      <span className="collection-card-rating">
                        <Star aria-hidden="true" size={11} />
                        {formatNumber(game.user_rating)}
                      </span>
                    )}
                  </span>
                  <span className="collection-card-body">
                    <span className="collection-card-title">{game.name}</span>
                    <span className="collection-card-meta">
                      {gameMeta(game) || 'No details yet'}
                    </span>
                    {game.genres.length > 0 && (
                      <span className="collection-card-genres">
                        {game.genres.slice(0, 2).map((genre) => (
                          <span key={genre}>{genre}</span>
                        ))}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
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
