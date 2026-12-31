import { NextResponse } from 'next/server'
import { loadRecapAnimeList, MyAnimeListError } from '../../../../lib/myanimelist'

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const input = (params.get('list') ?? params.get('username') ?? '').trim()

  if (!input) {
    return NextResponse.json({ message: 'Enter a MyAnimeList username or list link.' }, { status: 400 })
  }

  try {
    const { username, items } = await loadRecapAnimeList(input)
    return NextResponse.json({ username, items })
  } catch (error) {
    if (error instanceof MyAnimeListError) {
      return NextResponse.json({ message: error.message }, { status: 400 })
    }
    return NextResponse.json({ message: 'MyAnimeList could not be reached. Please try again.' }, { status: 502 })
  }
}
