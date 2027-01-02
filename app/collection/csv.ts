import { parseCollectionGame, type CollectionGame } from './types'

export const COLLECTION_CSV_COLUMNS = [
  'id',
  'igdb_id',
  'name',
  'sorting_title',
  'platforms',
  'release_date',
  'description',
  'genres',
  'franchises',
  'developers',
  'publishers',
  'image_url_medium',
  'user_rating',
  'hype_score',
  'platinum',
  'played_status',
  'ownership',
  'completion_date',
  'difficulty',
  'playtime_minutes',
  'notes',
  'added_at',
] as const

const LIST_COLUMNS = new Set<string>(['platforms', 'genres', 'franchises', 'developers', 'publishers'])
const LIST_SEPARATOR = ' | '

function escapeCsvCell(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function listToCell(values: string[]) {
  return values.join(LIST_SEPARATOR)
}

function cellToList(value: string) {
  return value
    .split('|')
    .map((entry) => entry.trim())
    .filter(Boolean)
}

function gameToRow(game: CollectionGame) {
  const record: Record<(typeof COLLECTION_CSV_COLUMNS)[number], string> = {
    id: game.id,
    igdb_id: game.igdb_id === null ? '' : String(game.igdb_id),
    name: game.name,
    sorting_title: game.sorting_title,
    platforms: listToCell(game.platforms),
    release_date: game.release_date,
    description: game.description,
    genres: listToCell(game.genres),
    franchises: listToCell(game.franchises),
    developers: listToCell(game.developers),
    publishers: listToCell(game.publishers),
    image_url_medium: game.image_url_medium,
    user_rating: game.user_rating === null ? '' : String(game.user_rating),
    hype_score: game.hype_score === null ? '' : String(game.hype_score),
    platinum: game.platinum ? 'true' : 'false',
    played_status: game.played_status,
    ownership: game.ownership,
    completion_date: game.completion_date,
    difficulty: game.difficulty,
    playtime_minutes: game.playtime_minutes === null ? '' : String(game.playtime_minutes),
    notes: game.notes,
    added_at: String(game.added_at),
  }
  return COLLECTION_CSV_COLUMNS.map((column) => escapeCsvCell(record[column]))
}

export function gamesToCsv(games: CollectionGame[]) {
  const lines = [
    COLLECTION_CSV_COLUMNS.join(','),
    ...games.map((game) => gameToRow(game).join(',')),
  ]
  return `\uFEFF${lines.join('\r\n')}`
}

function parseCsvRows(text: string) {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let insideQuotes = false

  const source = text.replace(/^\uFEFF/, '')
  for (let index = 0; index < source.length; index += 1) {
    const char = source[index]
    if (insideQuotes) {
      if (char === '"') {
        if (source[index + 1] === '"') {
          cell += '"'
          index += 1
        } else {
          insideQuotes = false
        }
      } else {
        cell += char
      }
      continue
    }
    if (char === '"') {
      insideQuotes = true
    } else if (char === ',') {
      row.push(cell)
      cell = ''
    } else if (char === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else if (char !== '\r') {
      cell += char
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows.filter((entries) => entries.some((entry) => entry.trim() !== ''))
}

function cellToNumber(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return null
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) ? parsed : null
}

export function csvToGames(text: string): CollectionGame[] {
  const rows = parseCsvRows(text)
  if (rows.length < 2) throw new Error('That CSV file has no game rows.')

  const headers = rows[0].map((header) => header.trim().toLowerCase())
  if (!headers.includes('name')) {
    throw new Error('That CSV needs a name column. Export a collection to see the expected format.')
  }

  const games: CollectionGame[] = []
  for (const row of rows.slice(1)) {
    const raw: Record<string, unknown> = {}
    headers.forEach((header, index) => {
      if (!header) return
      const value = (row[index] ?? '').trim()
      if (LIST_COLUMNS.has(header)) {
        raw[header] = cellToList(value)
      } else if (
        header === 'igdb_id' ||
        header === 'user_rating' ||
        header === 'hype_score' ||
        header === 'playtime_minutes' ||
        header === 'playtime' ||
        header === 'added_at'
      ) {
        raw[header] = cellToNumber(value)
      } else {
        raw[header] = value
      }
    })

    const game = parseCollectionGame(raw)
    if (game) games.push(game)
  }

  if (games.length === 0) throw new Error('No games with a name were found in that CSV.')
  return games
}

function duplicateKey(game: CollectionGame) {
  return `${game.name.toLowerCase()}|${game.release_date}`
}

export function mergeCollectionGames(current: CollectionGame[], imported: CollectionGame[]) {
  const ids = new Set(current.map((game) => game.id))
  const igdbIds = new Set(
    current.map((game) => game.igdb_id).filter((id): id is number => id !== null),
  )
  const names = new Set(current.map(duplicateKey))
  const additions: CollectionGame[] = []

  for (const game of imported) {
    const nameKey = duplicateKey(game)
    if (ids.has(game.id) || names.has(nameKey)) continue
    if (game.igdb_id !== null && igdbIds.has(game.igdb_id)) continue
    ids.add(game.id)
    names.add(nameKey)
    if (game.igdb_id !== null) igdbIds.add(game.igdb_id)
    additions.push(game)
  }

  return {
    games: [...additions, ...current],
    added: additions.length,
    skipped: imported.length - additions.length,
  }
}
