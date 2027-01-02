import { Heart, Star, Trophy } from 'lucide-react'

type RatingStarsProps = {
  value: number
}

const STAR_COUNT = 10
const HEART_COUNT = 5

export function PlatinumMark() {
  return (
    <span className="collection-card-platinum" title="Platinum">
      <Trophy aria-hidden="true" size={13} strokeWidth={2.2} />
      <span className="sr-only">Platinum</span>
    </span>
  )
}

export function RatingStars({ value }: RatingStarsProps) {
  return (
    <span className="collection-stars collection-stars-compact" aria-hidden="true">
      {Array.from({ length: STAR_COUNT }, (_, starIndex) => {
        const fill = Math.max(0, Math.min(1, value - starIndex))
        return (
          <span className="collection-star" key={starIndex}>
            <Star className="collection-star-base" size={11} />
            <span className="collection-star-fill" style={{ width: `${fill * 100}%` }}>
              <Star size={11} strokeWidth={1.5} />
            </span>
          </span>
        )
      })}
    </span>
  )
}

export function HypeHearts({ value }: RatingStarsProps) {
  return (
    <span className="collection-stars collection-hearts collection-stars-compact" aria-hidden="true">
      {Array.from({ length: HEART_COUNT }, (_, heartIndex) => {
        const fill = Math.max(0, Math.min(1, value - heartIndex))
        return (
          <span className="collection-star" key={heartIndex}>
            <Heart className="collection-star-base" size={11} />
            <span className="collection-star-fill" style={{ width: `${fill * 100}%` }}>
              <Heart size={11} strokeWidth={1.5} />
            </span>
          </span>
        )
      })}
    </span>
  )
}
