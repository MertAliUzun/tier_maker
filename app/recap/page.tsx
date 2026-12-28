import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { Metadata } from 'next'
import { parseRecapCsv, type RecapGame } from '../../lib/recap'
import { RecapDashboard } from './recap-dashboard'

export const metadata: Metadata = {
  title: '2026 Recap — tierly',
  description: 'Your year in games: top-rated favorites, most-played games, genres, studios, and month-by-month highlights.',
}

export const dynamic = 'force-dynamic'

export default async function RecapPage() {
  let games: RecapGame[] = []
  let initialError = ''

  try {
    const csv = await readFile(path.join(process.cwd(), 'data', 'games.csv'), 'utf8')
    games = parseRecapCsv(csv)
  } catch (error) {
    initialError =
      error instanceof Error ? error.message : 'The recap CSV could not be read. Check data/games.csv and try again.'
  }

  return <RecapDashboard initialGames={games} initialError={initialError} />
}
