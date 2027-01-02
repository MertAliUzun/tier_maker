'use client'

import { useState } from 'react'
import { Heart } from 'lucide-react'

type HypeRatingProps = {
  value: number | null
  onChange: (value: number | null) => void
}

const HEART_COUNT = 5

function formatScore(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}

export function HypeRating({ value, onChange }: HypeRatingProps) {
  const [hovered, setHovered] = useState<number | null>(null)
  const preview = hovered ?? value
  const shown = preview ?? 0

  return (
    <div className="collection-rating">
      <div
        className="collection-stars collection-hearts"
        role="radiogroup"
        aria-label="Hype out of 5 hearts, in half-heart steps"
        onMouseLeave={() => setHovered(null)}
      >
        {Array.from({ length: HEART_COUNT }, (_, heartIndex) => {
          const heartNumber = heartIndex + 1
          const fill = Math.max(0, Math.min(1, shown - heartIndex))
          const halves = [
            { score: heartNumber - 0.5, side: 'left' as const },
            { score: heartNumber, side: 'right' as const },
          ]

          return (
            <span className="collection-star" key={heartNumber}>
              <Heart className="collection-star-base" aria-hidden="true" size={22} />
              <span
                className="collection-star-fill"
                style={{ width: `${fill * 100}%` }}
                aria-hidden="true"
              >
                <Heart size={22} strokeWidth={1.5} />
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
                    name="game-hype"
                    value={score}
                    checked={value === score}
                    aria-label={`Hype ${formatScore(score)} out of 5`}
                    onChange={() => onChange(score)}
                  />
                </label>
              ))}
            </span>
          )
        })}
      </div>

      {value !== null && (
        <div className="collection-rating-meta">
          <button type="button" className="collection-rating-clear" onClick={() => onChange(null)}>
            Clear
          </button>
        </div>
      )}
    </div>
  )
}
