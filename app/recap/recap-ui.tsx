'use client'

import { useEffect, useId, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { AlertCircle, Clapperboard, Download, Gamepad2, Layers3, Link2, RotateCcw, Tv, Upload } from 'lucide-react'
import { RECAP_YEAR, type RecapScope } from '../../lib/recap'

export type RecapMode = 'games' | 'movies' | 'anime'
export type { RecapScope }

export function RecapScopeSwitch({
  scope,
  onScopeChange,
}: {
  scope: RecapScope
  onScopeChange: (scope: RecapScope) => void
}) {
  return (
    <div className="recap-mode-switch recap-scope-switch" role="group" aria-label="Recap time range">
      <button
        type="button"
        aria-pressed={scope === 'year'}
        className={`recap-mode-tab${scope === 'year' ? ' is-active' : ''}`}
        onClick={() => onScopeChange('year')}
      >
        {RECAP_YEAR}
      </button>
      <button
        type="button"
        aria-pressed={scope === 'all'}
        className={`recap-mode-tab${scope === 'all' ? ' is-active' : ''}`}
        onClick={() => onScopeChange('all')}
      >
        All time
      </button>
    </div>
  )
}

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

function AnimeLinkImportForm({
  value,
  loading,
  onChange,
  onSubmit,
  onCapture,
  capturing,
  captureError,
}: {
  value: string
  loading: boolean
  onChange: (value: string) => void
  onSubmit: () => void
  onCapture: () => void
  capturing: boolean
  captureError: string
}) {
  const inputId = useId()

  return (
    <form
      className="recap-anime-link-form"
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit()
      }}
    >
      <label className="sr-only" htmlFor={inputId}>
        MyAnimeList username or anime list link
      </label>
      <div className="recap-anime-link-field">
        <Link2 aria-hidden="true" />
        <input
          id={inputId}
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={value}
          placeholder="myanimelist.net/animelist/username"
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return
            const composing = event.nativeEvent.isComposing || event.keyCode === 229
            event.preventDefault()
            if (!composing) onSubmit()
          }}
        />
      </div>
      <div className="recap-anime-link-actions">
        <button type="submit" disabled={loading || !value.trim()}>
          {loading ? 'Importing...' : 'Import anime'}
        </button>
        <button
          type="button"
          className="recap-capture-button"
          onClick={onCapture}
          disabled={capturing}
        >
          <Download aria-hidden="true" size={15} />
          {capturing ? 'Creating Image...' : 'Save as Image'}
        </button>
      </div>
      {captureError ? (
        <p className="recap-import-error" role="alert">
          <AlertCircle aria-hidden="true" />
          {captureError}
        </p>
      ) : null}
    </form>
  )
}

export function RecapImportControls({
  mode,
  onModeChange,
  onGamesFile,
  onCollectionImport,
  onMoviesFile,
  animeProfile,
  onAnimeProfileChange,
  onAnimeImport,
  animeLoading,
  onReset,
  showReset,
  onCapture,
  capturing,
  captureError,
}: {
  mode: RecapMode
  onModeChange: (mode: RecapMode) => void
  onGamesFile: (event: ChangeEvent<HTMLInputElement>) => void
  onCollectionImport: () => void
  onMoviesFile: (event: ChangeEvent<HTMLInputElement>) => void
  animeProfile: string
  onAnimeProfileChange: (value: string) => void
  onAnimeImport: () => void
  animeLoading: boolean
  onReset: () => void
  showReset: boolean
  onCapture: () => void
  capturing: boolean
  captureError: string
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
        <button type="button" className="recap-import-button" onClick={onCollectionImport}>
          <Layers3 aria-hidden="true" />
          <span>Import collection</span>
        </button>
        <ImportCsvButton label="Import games CSV" onFileChange={onGamesFile} />
        <ImportCsvButton label="Import movies CSV" onFileChange={onMoviesFile} />
        {showReset ? (
          <button type="button" className="recap-reset-button" onClick={onReset}>
            <RotateCcw aria-hidden="true" />
            {mode === 'anime' ? 'Use default list' : 'Use default CSV'}
          </button>
        ) : null}
      </div>
      <AnimeLinkImportForm
        value={animeProfile}
        loading={animeLoading}
        onChange={onAnimeProfileChange}
        onSubmit={onAnimeImport}
        onCapture={onCapture}
        capturing={capturing}
        captureError={captureError}
      />
    </div>
  )
}
