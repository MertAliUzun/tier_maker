'use client'

import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Clock, X } from 'lucide-react'

type PlaytimeFieldProps = {
  id: string
  label: string
  value: number | null
  onChange: (value: number | null) => void
}

const MAX_HOURS = 9999
const MAX_MINUTES = 59

const WHEEL_ITEM_HEIGHT = 32
const WHEEL_VISIBLE_ROWS = 5
const WHEEL_PADDING = Math.floor(WHEEL_VISIBLE_ROWS / 2) * WHEEL_ITEM_HEIGHT
const WHEEL_WINDOW_RADIUS = 6

function formatPlaytime(totalMinutes: number) {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours > 0 && minutes > 0) return `${hours}h${String(minutes).padStart(2, '0')}m`
  if (hours > 0) return `${hours}h`
  if (minutes > 0) return `${minutes}m`
  return '0h'
}

function toParts(value: number | null) {
  if (value === null) return { hours: 0, minutes: 0 }
  const totalMinutes = Math.max(0, Math.round(value * 60))
  return {
    hours: Math.min(MAX_HOURS, Math.floor(totalMinutes / 60)),
    minutes: totalMinutes % 60,
  }
}

type NumberWheelProps = {
  label: string
  max: number
  value: number
  padded: boolean
  onChange: (value: number) => void
}

function NumberWheel({ label, max, value, padded, onChange }: NumberWheelProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const didInit = useRef(false)
  const frameRef = useRef<number | null>(null)
  const settleRef = useRef<number | null>(null)
  const valueRef = useRef(value)
  const [center, setCenter] = useState(value)

  useEffect(() => {
    valueRef.current = value
  }, [value])

  useEffect(
    () => () => {
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current)
      if (settleRef.current !== null) window.clearTimeout(settleRef.current)
    },
    [],
  )

  function commit(next: number) {
    const clamped = Math.min(max, Math.max(0, next))
    setCenter(clamped)
    const node = scrollRef.current
    if (node) node.scrollTop = clamped * WHEEL_ITEM_HEIGHT
    if (clamped !== valueRef.current) {
      valueRef.current = clamped
      onChange(clamped)
    }
  }

  function indexFromScroll(node: HTMLDivElement) {
    return Math.min(max, Math.max(0, Math.round(node.scrollTop / WHEEL_ITEM_HEIGHT)))
  }

  function handleScroll() {
    if (frameRef.current !== null) return
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null
      const node = scrollRef.current
      if (!node) return
      setCenter(indexFromScroll(node))
      if (settleRef.current !== null) window.clearTimeout(settleRef.current)
      settleRef.current = window.setTimeout(() => {
        settleRef.current = null
        const current = scrollRef.current
        if (current) commit(indexFromScroll(current))
      }, 120)
    })
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const steps: Record<string, number> = {
      ArrowUp: -1,
      ArrowDown: 1,
      PageUp: -10,
      PageDown: 10,
    }
    let next: number | null = null
    if (event.key in steps) next = value + steps[event.key]
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = max
    if (next === null) return
    event.preventDefault()
    event.stopPropagation()
    commit(next)
  }

  const start = Math.max(0, center - WHEEL_WINDOW_RADIUS)
  const end = Math.min(max, center + WHEEL_WINDOW_RADIUS)
  const indices: number[] = []
  for (let index = start; index <= end; index += 1) indices.push(index)

  return (
    <div className="collection-wheel">
      <span className="collection-wheel-label" aria-hidden="true">
        {label}
      </span>
      <div className="collection-wheel-frame">
        <div
          ref={(node) => {
            scrollRef.current = node
            if (node && !didInit.current) {
              node.scrollTop = value * WHEEL_ITEM_HEIGHT
              didInit.current = true
            }
          }}
          className="collection-wheel-scroll"
          style={{ paddingBlock: WHEEL_PADDING }}
          role="listbox"
          tabIndex={0}
          aria-label={label}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
        >
          <div
            className="collection-wheel-track"
            style={{ height: (max + 1) * WHEEL_ITEM_HEIGHT }}
          >
            {indices.map((index) => (
              <div
                key={index}
                className="collection-wheel-item"
                role="option"
                aria-selected={index === value}
                style={{ top: index * WHEEL_ITEM_HEIGHT, height: WHEEL_ITEM_HEIGHT }}
                onClick={() => commit(index)}
              >
                {padded ? String(index).padStart(2, '0') : index}
              </div>
            ))}
          </div>
        </div>
        <span className="collection-wheel-band" aria-hidden="true" />
      </div>
    </div>
  )
}

export function PlaytimeField({ id, label, value, onChange }: PlaytimeFieldProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [placement, setPlacement] = useState<'bottom' | 'top'>('bottom')
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const valueRef = useRef(value)

  const { hours, minutes } = toParts(value)
  const display = value === null ? '' : formatPlaytime(Math.round(value * 60))

  useEffect(() => {
    valueRef.current = value
  }, [value])

  useEffect(() => {
    if (!isOpen) return
    function handlePointerDown(event: PointerEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('pointerdown', handlePointerDown)
    return () => document.removeEventListener('pointerdown', handlePointerDown)
  }, [isOpen])

  function changePart(part: 'hours' | 'minutes', next: number) {
    const current = toParts(valueRef.current)
    const nextHours = part === 'hours' ? next : current.hours
    const nextMinutes = part === 'minutes' ? next : current.minutes
    const nextValue = (nextHours * 60 + nextMinutes) / 60
    valueRef.current = nextValue
    onChange(nextValue)
  }

  function openPicker() {
    const rect = containerRef.current?.getBoundingClientRect()
    if (rect) {
      const spaceBelow = window.innerHeight - rect.bottom
      const spaceAbove = rect.top
      setPlacement(spaceBelow < 320 && spaceAbove > spaceBelow ? 'top' : 'bottom')
    }
    setIsOpen(true)
  }

  function closePicker() {
    setIsOpen(false)
    triggerRef.current?.focus()
  }

  return (
    <div className="collection-field">
      <label htmlFor={id}>{label}</label>
      <div
        ref={containerRef}
        className="collection-playtime"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && isOpen) {
            event.preventDefault()
            event.stopPropagation()
            closePicker()
          }
        }}
      >
        <button
          ref={triggerRef}
          id={id}
          type="button"
          className="collection-playtime-trigger"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-controls={isOpen ? `${id}-picker` : undefined}
          onClick={() => (isOpen ? setIsOpen(false) : openPicker())}
        >
          <Clock className="collection-playtime-icon" aria-hidden="true" size={16} />
          <span className={`collection-playtime-value${display ? '' : ' is-placeholder'}`}>
            {display || 'Add playtime'}
          </span>
        </button>
        {display && (
          <button
            type="button"
            className="collection-playtime-clear"
            aria-label={`Clear ${label.toLowerCase()}`}
            onClick={() => {
              valueRef.current = null
              onChange(null)
              setIsOpen(false)
            }}
          >
            <X aria-hidden="true" size={13} />
          </button>
        )}

        {isOpen && (
          <div
            id={`${id}-picker`}
            className={`collection-playtime-picker${placement === 'top' ? ' is-above' : ''}`}
            role="dialog"
            aria-label={`Choose ${label.toLowerCase()}`}
          >
            <div className="collection-playtime-columns">
              <NumberWheel
                label="Hours"
                max={MAX_HOURS}
                value={hours}
                padded={false}
                onChange={(next) => changePart('hours', next)}
              />
              <NumberWheel
                label="Minutes"
                max={MAX_MINUTES}
                value={minutes}
                padded
                onChange={(next) => changePart('minutes', next)}
              />
            </div>
            <div className="collection-playtime-foot">
              <span className={`collection-playtime-total${display ? '' : ' is-empty'}`} aria-live="polite">
                {display || 'Not set'}
              </span>
              <div className="collection-playtime-actions">
                <button
                  type="button"
                  className="collection-playtime-action"
                  disabled={!display}
                  onClick={() => {
                    valueRef.current = null
                    onChange(null)
                    closePicker()
                  }}
                >
                  Clear
                </button>
                <button
                  type="button"
                  className="collection-playtime-action is-primary"
                  onClick={closePicker}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
