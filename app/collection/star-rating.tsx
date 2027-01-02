'use client'

import { useState } from 'react'
import { Star, Trophy } from 'lucide-react'

type StarRatingProps = {
  value: number | null
  onChange: (value: number | null) => void
  platinum?: boolean
  onPlatinumChange?: (value: boolean) => void
}

const STAR_COUNT = 10

function formatScore(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

export function StarRating({ value, onChange, platinum = false, onPlatinumChange }: StarRatingProps) {
  const [hovered, setHovered] = useState<number | null>(null)
  const preview = hovered ?? value
  const shown = preview ?? 0
  const showCup = Boolean(onPlatinumChange)

  return (
    <div className="collection-rating">
      <div
        className="collection-stars"
        role="radiogroup"
        aria-label="Your rating out of 10, in half-star steps"
        onMouseLeave={() => setHovered(null)}
      >
        {Array.from({ length: STAR_COUNT }, (_, starIndex) => {
          const starNumber = starIndex + 1
          const fill = Math.max(0, Math.min(1, shown - starIndex))
          const halves = [
            { score: starNumber - 0.5, side: 'left' as const },
            { score: starNumber, side: 'right' as const },
          ]

          return (
            <span className="collection-star" key={starNumber}>
              <Star className="collection-star-base" aria-hidden="true" size={22} />
              <span
                className="collection-star-fill"
                style={{ width: `${fill * 100}%` }}
                aria-hidden="true"
              >
                <Star size={22} strokeWidth={1.5} />
              </span>
              {halves.map(({ score, side }) => (
                <label
                  key={score}
                  className="collection-star-half"
                  data-half={side}
                  onMouseEnter={() => setHovered(score)}
                >
                  <input
                    type="radio"
                    name="game-rating"
                    value={score}
                    checked={value === score}
                    aria-label={`Rate ${formatScore(score)} out of 10`}
                    onChange={() => onChange(score)}
                  />
                </label>
              ))}
            </span>
          )
        })}
      </div>

      {(showCup || value !== null) && (
        <div className="collection-rating-meta">
          {showCup && (
            <button
              type="button"
              className={`collection-platinum${platinum ? ' is-active' : ''}`}
              aria-pressed={platinum}
              aria-label="Platinum"
              title={platinum ? 'Platinum earned — click to remove' : 'Mark as platinum'}
              onClick={() => onPlatinumChange?.(!platinum)}
            >
              <Trophy aria-hidden="true" size={16} />
            </button>
          )}
          {value !== null && (
            <button
              type="button"
              className="collection-rating-clear"
              onClick={() => {
                onChange(null)
                if (platinum) onPlatinumChange?.(false)
              }}
            >
              Clear
            </button>
          )}
        </div>
      )}
    </div>
  )
}
