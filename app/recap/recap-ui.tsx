'use client'

import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Clapperboard, Gamepad2, RotateCcw, Tv, Upload } from 'lucide-react'

export type RecapMode = 'games' | 'movies' | 'anime'

function initialsFor(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
}

export function RecapCover({
  name,
  imageUrl,
  className,
  decorative = true,
}: {
  name: string
  imageUrl: string
  className: string
  decorative?: boolean
}) {
  const [failed, setFailed] = useState(false)
  const imageRef = useRef<HTMLImageElement>(null)

  useEffect(() => {
    setFailed(false)
    const image = imageRef.current
    if (image && image.complete && image.naturalWidth === 0) {
      setFailed(true)
    }
  }, [imageUrl])

  if (!imageUrl || failed) {
    return (
      <span className={`recap-cover-fallback ${className}`} aria-hidden="true">
        {initialsFor(name)}
      </span>
    )
  }

  return (
    <img
      ref={imageRef}
      className={className}
      src={imageUrl}
      alt={decorative ? '' : `${name} cover art`}
      loading="lazy"
      decoding="async"
      aria-hidden={decorative || undefined}
      onError={() => setFailed(true)}
    />
  )
}

export function ImportCsvButton({
  onFileChange,
  label = 'Import CSV',
}: {
  onFileChange: (event: ChangeEvent<HTMLInputElement>) => void
  label?: string
}) {
  return (
    <label className="recap-import-button">
      <Upload aria-hidden="true" />
      <span>{label}</span>
      <input type="file" accept=".csv,text/csv" onChange={onFileChange} />
    </label>
  )
}

export function RecapImportControls({
  mode,
  onModeChange,
  onGamesFile,
  onMoviesFile,
  onAnimeFile,
  onReset,
  showReset,
}: {
  mode: RecapMode
  onModeChange: (mode: RecapMode) => void
  onGamesFile: (event: ChangeEvent<HTMLInputElement>) => void
  onMoviesFile: (event: ChangeEvent<HTMLInputElement>) => void
  onAnimeFile: (event: ChangeEvent<HTMLInputElement>) => void
  onReset: () => void
  showReset: boolean
}) {
  return (
    <div className="recap-import-area">
      <div className="recap-mode-switch" role="group" aria-label="Recap type">
        <button
          type="button"
          aria-pressed={mode === 'games'}
          className={`recap-mode-tab${mode === 'games' ? ' is-active' : ''}`}
          onClick={() => onModeChange('games')}
        >
          <Gamepad2 aria-hidden="true" />
          Games
        </button>
        <button
          type="button"
          aria-pressed={mode === 'movies'}
          className={`recap-mode-tab${mode === 'movies' ? ' is-active' : ''}`}
          onClick={() => onModeChange('movies')}
        >
          <Clapperboard aria-hidden="true" />
          Movies
        </button>
        <button
          type="button"
          aria-pressed={mode === 'anime'}
          className={`recap-mode-tab${mode === 'anime' ? ' is-active' : ''}`}
          onClick={() => onModeChange('anime')}
        >
          <Tv aria-hidden="true" />
          Anime
        </button>
      </div>
      <div className="recap-hero-actions">
        <ImportCsvButton label="Import games CSV" onFileChange={onGamesFile} />
        <ImportCsvButton label="Import movies CSV" onFileChange={onMoviesFile} />
        <ImportCsvButton label="Import anime CSV" onFileChange={onAnimeFile} />
        {showReset ? (
          <button type="button" className="recap-reset-button" onClick={onReset}>
            <RotateCcw aria-hidden="true" />
            Use default CSV
          </button>
        ) : null}
      </div>
    </div>
  )
}
