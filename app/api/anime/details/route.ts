import { NextResponse } from 'next/server'

export const maxDuration = 30

const MAX_ITEMS = 10
const REQUEST_SPACING_MS = 350

type AnimeDetail = {
  genres: string[]
  imageUrl: string | null
  episodes: number | null
  episodeMinutes: number | null
  releaseDate: string | null
}

type LookupItem = {
  title: string
  malId: number | null
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function parseDurationMinutes(value: unknown) {
  if (typeof value !== 'string') return null
  const hours = value.match(/(\d+)\s*hr/i)
  const minutes = value.match(/(\d+)\s*min/i)
  if (!hours && !minutes) return null
  const total = (hours ? Number(hours[1]) * 60 : 0) + (minutes ? Number(minutes[1]) : 0)
  return total > 0 ? total : null
}

function toPositiveInt(value: unknown) {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : null
}

function toMalId(value: unknown) {
  const parsed = toPositiveInt(value)
  return parsed !== null && parsed <= 1_000_000_000 ? parsed : null
}

async function fetchAnimeRecord(url: string): Promise<unknown> {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 86400 },
    })
    if (!response.ok) return null
    const payload = await response.json()
    return Array.isArray(payload?.data) ? payload.data[0] ?? null : payload?.data ?? null
  } catch {
    return null
  }
}

type JikanRecord = {
  genres?: Array<{ name?: unknown }>
  images?: {
    webp?: { large_image_url?: unknown; image_url?: unknown }
    jpg?: { large_image_url?: unknown; image_url?: unknown }
  }
  aired?: { from?: unknown }
  episodes?: unknown
  duration?: unknown
}

function extractDetail(value: unknown): AnimeDetail | null {
  if (!value || typeof value !== 'object') return null
  const match = value as JikanRecord

  const genreNames: string[] = Array.isArray(match.genres)
    ? match.genres
        .map((genre) => (typeof genre?.name === 'string' ? genre.name : ''))
        .filter((name) => name.length > 0)
    : []

  const imageUrl =
    match.images?.webp?.large_image_url ??
    match.images?.jpg?.large_image_url ??
    match.images?.webp?.image_url ??
    match.images?.jpg?.image_url ??
    null

  const releaseDate = typeof match.aired?.from === 'string' ? match.aired.from.slice(0, 10) : null

  return {
    genres: [...new Set<string>(genreNames)],
    imageUrl: typeof imageUrl === 'string' ? imageUrl : null,
    episodes: toPositiveInt(match.episodes),
    episodeMinutes: parseDurationMinutes(match.duration),
    releaseDate,
  }
}

async function lookUpAnime(item: LookupItem) {
  if (item.malId !== null) {
    const direct = extractDetail(
      await fetchAnimeRecord(`https://api.jikan.moe/v4/anime/${item.malId}/full`),
    )
    if (direct) return direct
  }
  const search = extractDetail(
    await fetchAnimeRecord(`https://api.jikan.moe/v4/anime?q=${encodeURIComponent(item.title)}&limit=1&sfw=true`),
  )
  return search
}

export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ message: 'Invalid request body.' }, { status: 400 })
  }

  const payload = (body ?? {}) as { items?: unknown; titles?: unknown }
  const rawItems: unknown[] = Array.isArray(payload.items)
    ? payload.items
    : Array.isArray(payload.titles)
      ? payload.titles.map((title) => ({ title }))
      : []

  if (rawItems.length === 0) {
    return NextResponse.json({ results: {} })
  }

  const seen = new Set<string>()
  const items: LookupItem[] = []
  for (const rawItem of rawItems) {
    const record = (rawItem && typeof rawItem === 'object' ? rawItem : { title: rawItem }) as {
      title?: unknown
      malId?: unknown
    }
    const title = typeof record.title === 'string' ? record.title.replace(/\s+/g, ' ').trim().slice(0, 160) : ''
    if (!title || seen.has(title)) continue
    seen.add(title)
    items.push({ title, malId: toMalId(record.malId) })
    if (items.length >= MAX_ITEMS) break
  }

  const results: Record<string, AnimeDetail | null> = {}
  for (let index = 0; index < items.length; index += 1) {
    const item = items[index]
    results[item.title] = await lookUpAnime(item)
    if (index < items.length - 1) await wait(REQUEST_SPACING_MS)
  }

  return NextResponse.json({ results })
}
