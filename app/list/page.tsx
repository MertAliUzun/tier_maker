'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { ArrowLeft, Gamepad2, Plus, Search, Trash2, X } from 'lucide-react'

type Game = { id: string; label: string; image?: string; tierId: string | null }
type Award = { id: string; title: string; game: Game | null }

const starterTitles = [
  'Game of the Year',
  'Best Game Direction',
  'Best Narrative',
  'Best Art Direction',
  'Best Music',
  'Best RPG',
  'Best Action',
  'Best Action/Adventure',
  'Best Strategy',
  'Best Sports/Racing',
  'Best Horror',
  'Best Indie',
]

const starterAwards: Award[] = starterTitles.map((title, index) => ({
  id: `award-${index + 1}`,
  title,
  game: null,
}))

export default function AwardsListPage() {
  const [awards, setAwards] = useState<Award[]>(starterAwards)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [debouncedQuery, setDebouncedQuery] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('tierly-game-awards')
      if (saved) {
        const parsed = JSON.parse(saved) as Award[]
        if (Array.isArray(parsed)) setAwards(parsed.filter((award) => award.title !== 'Best Puzzle'))
      }
    } catch {
      // Keep the starter categories if saved browser data is invalid.
    }
    setReady(true)
  }, [])

  useEffect(() => {
    if (ready) window.localStorage.setItem('tierly-game-awards', JSON.stringify(awards))
  }, [awards, ready])

  useEffect(() => {
    const timeout = window.setTimeout(() => setDebouncedQuery(query.trim()), 300)
    return () => window.clearTimeout(timeout)
  }, [query])

  const { data, isLoading, error } = useSWR(
    debouncedQuery.length >= 2 ? ['/api/igdb/games', debouncedQuery] : null,
    async ([url, gameName]: [string, string]) => {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'search', gameName }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.message || 'Game search failed.')
      return result as { items: Game[] }
    },
    { keepPreviousData: false, revalidateOnFocus: false },
  )

  const selectedAward = awards.find((award) => award.id === selectedId)

  function updateAward(id: string, updates: Partial<Award>) {
    setAwards((current) => current.map((award) => award.id === id ? { ...award, ...updates } : award))
  }

  function addAward() {
    const id = `award-${crypto.randomUUID()}`
    setAwards((current) => [...current, { id, title: 'New category', game: null }])
    setSelectedId(id)
  }

  if (!ready) return null

  return (
    <main className="app dark awards-app">
      <header className="site-header awards-header">
        <a className="brand" href="/" aria-label="tierly home">
          <span className="brand-mark"><Gamepad2 aria-hidden="true" /></span>
          <span>tierly</span>
        </a>
        <nav className="topbar-switch" aria-label="Main navigation">
          <a href="/">Tier maker</a>
          <a className="topbar-active" href="/list" aria-current="page">Lists</a>
        </nav>
      </header>

      <div className="workspace awards-workspace">
        <section className="awards-intro">
          <a href="/" className="awards-back"><ArrowLeft aria-hidden="true" /> Back to tier maker</a>
          <div className="awards-title-row">
            <div>
              <p className="awards-eyebrow">YOUR YEAR IN GAMES</p>
              <h1>Build your awards list.</h1>
              <p className="awards-lede">Pick a winner for every category. Make the list yours by editing, adding, or removing awards.</p>
            </div>
            <span className="awards-count">{awards.filter((award) => award.game).length} / {awards.length} picked</span>
          </div>
        </section>

        <section className="awards-grid" aria-label="Game award categories">
          {awards.map((award, index) => (
            <article className={`award-card ${award.game ? 'has-game' : ''}`} key={award.id}>
              <button
                type="button"
                className="award-card-art"
                style={award.game?.image ? { backgroundImage: `linear-gradient(180deg, transparent 22%, rgba(8, 10, 12, .91) 100%), url("${award.game.image}")` } : undefined}
                onClick={() => { setSelectedId(award.id); setQuery('') }}
                aria-label={`Choose a game for ${award.title}`}
              >
                {!award.game && <span className="award-card-empty"><Gamepad2 aria-hidden="true" /><span>Choose a winner</span></span>}
                {award.game && <span className="award-game-name">{award.game.label}</span>}
                <span className="award-number">{String(index + 1).padStart(2, '0')}</span>
              </button>
              <input
                className="award-card-title"
                aria-label={`Edit category ${index + 1}`}
                value={award.title}
                maxLength={48}
                onChange={(event) => updateAward(award.id, { title: event.target.value })}
              />
              <button
                type="button"
                className="award-remove"
                onClick={() => { setAwards((current) => current.filter((item) => item.id !== award.id)); if (selectedId === award.id) setSelectedId(null) }}
                aria-label={`Remove ${award.title || 'category'}`}
                title="Remove category"
              ><Trash2 aria-hidden="true" /></button>
            </article>
          ))}
          <button className="award-add-card" type="button" onClick={addAward}>
            <span className="award-add-icon"><Plus aria-hidden="true" /></span>
            <span>Add a category</span>
          </button>
        </section>

        {selectedAward && (
          <div className="award-picker-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedId(null) }}>
            <section className="award-picker" role="dialog" aria-modal="true" aria-labelledby="award-picker-title">
              <div className="award-picker-header">
                <div>
                  <p className="awards-eyebrow">SELECT A WINNER</p>
                  <h2 id="award-picker-title">{selectedAward.title || 'Untitled category'}</h2>
                </div>
                <button className="award-close" type="button" onClick={() => setSelectedId(null)} aria-label="Close game search"><X aria-hidden="true" /></button>
              </div>
              <label className="award-search">
                <Search aria-hidden="true" />
                <input type="search" role="combobox" aria-label="Search games on IGDB" aria-expanded={query.trim().length > 0} aria-controls="award-game-results" aria-autocomplete="list" placeholder="Search games by title on IGDB" value={query} onChange={(event) => setQuery(event.target.value)} />
              </label>
              <div className="award-results" id="award-game-results" role="listbox" aria-label="IGDB game search results">
                {query.trim().length < 2 ? <p>Type at least 2 characters to search IGDB.</p>
                  : isLoading ? <p role="status">Searching IGDB games…</p>
                    : error ? <p role="status">{error.message}</p>
                      : data?.items.length ? data.items.map((game) => (
                        <button className="award-result" type="button" role="option" aria-selected={selectedAward.game?.id === game.id} key={game.id} onClick={() => { updateAward(selectedAward.id, { game }); setSelectedId(null) }}>
                          {game.image ? <img src={game.image} alt="" loading="lazy" /> : <span className="award-result-placeholder"><Gamepad2 aria-hidden="true" /></span>}
                          <span>{game.label}</span><Plus aria-hidden="true" />
                        </button>
                      )) : <p>No games found. Try another title.</p>}
              </div>
              {selectedAward.game && <button className="award-clear-winner" type="button" onClick={() => { updateAward(selectedAward.id, { game: null }); setSelectedId(null) }}>Remove selected winner</button>}
            </section>
          </div>
        )}
        <footer className="awards-footer">Your picks save automatically on this device.</footer>
      </div>
    </main>
  )
}
