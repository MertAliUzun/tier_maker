import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Metadata } from 'next'
import {
  parseRecapAnimeCsv,
  parseRecapCsv,
  parseRecapMoviesCsv,
  type RecapAnime,
  type RecapGame,
  type RecapMovie,
} from '../../lib/recap'
import { RecapDashboard } from './recap-dashboard'

export const metadata: Metadata = {
  title: '2026 Recap — tierly',
  description:
    'Your year in games, movies, and anime: top-rated favorites, genres, studios, production companies, franchises, and month-by-month highlights.',
}

export const dynamic = 'force-dynamic'

function isMissingFile(error: unknown) {
  return (error as NodeJS.ErrnoException | null)?.code === 'ENOENT'
}

export default async function RecapPage() {
  let games: RecapGame[] = []
  let initialError = ''
  let movies: RecapMovie[] = []
  let initialMoviesError = ''
  let anime: RecapAnime[] = []
  let initialAnimeError = ''

  try {
    const csv = await readFile(path.join(process.cwd(), 'data', 'games.csv'), 'utf8')
    games = parseRecapCsv(csv)
  } catch (error) {
    initialError =
      error instanceof Error ? error.message : 'The recap CSV could not be read. Check data/games.csv and try again.'
  }

  try {
    const csv = await readFile(path.join(process.cwd(), 'data', 'movies.csv'), 'utf8')
    movies = parseRecapMoviesCsv(csv)
  } catch (error) {
    if (!isMissingFile(error)) {
      initialMoviesError =
        error instanceof Error ? error.message : 'The movie recap CSV could not be read. Check data/movies.csv and try again.'
    }
  }

  try {
    const csv = await readFile(path.join(process.cwd(), 'data', 'anime.csv'), 'utf8')
    anime = parseRecapAnimeCsv(csv)
  } catch (error) {
    if (!isMissingFile(error)) {
      initialAnimeError =
        error instanceof Error ? error.message : 'The anime recap CSV could not be read. Check data/anime.csv and try again.'
    }
  }

  return (
    <RecapDashboard
      initialGames={games}
      initialMovies={movies}
      initialAnime={anime}
      initialError={initialError}
      initialMoviesError={initialMoviesError}
      initialAnimeError={initialAnimeError}
    />
  )
}
