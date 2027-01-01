'use client'

import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { formatDisplayDate } from './types'

type DateFieldProps = {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
}

type CalendarView = { year: number; month: number }

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']
const ISO_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

const MONTH_LABEL_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})

const FULL_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})

function pad(value: number) {
  return String(value).padStart(2, '0')
}

function isoFromParts(year: number, month: number, day: number) {
  return `${year}-${pad(month)}-${pad(day)}`
}

function todayIso() {
  const now = new Date()
  return isoFromParts(now.getFullYear(), now.getMonth() + 1, now.getDate())
}

function parseIso(value: string): { year: number; month: number; day: number } | null {
  const match = ISO_PATTERN.exec(value.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const check = new Date(Date.UTC(year, month - 1, day))
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null
  }
  return { year, month, day }
}

function daysInMonth(year: number, month: number) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function shiftIso(iso: string, deltaDays: number) {
  const parts = parseIso(iso)
  if (!parts) return iso
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + deltaDays))
  return isoFromParts(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, shifted.getUTCDate())
}

function buildMonthCells(view: CalendarView): (string | null)[] {
  const firstWeekday = new Date(Date.UTC(view.year, view.month - 1, 1)).getUTCDay()
  const leadingBlanks = (firstWeekday + 6) % 7
  const totalDays = daysInMonth(view.year, view.month)
  const cells: (string | null)[] = Array.from({ length: leadingBlanks }, () => null)
  for (let day = 1; day <= totalDays; day += 1) {
    cells.push(isoFromParts(view.year, view.month, day))
  }
  while (cells.length % 7 !== 0) cells.push(null)
  return cells
}

export function DateField({ id, label, value, onChange }: DateFieldProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [placement, setPlacement] = useState<'bottom' | 'top'>('bottom')
  const [view, setView] = useState<CalendarView>(() => {
    const base = parseIso(value) ?? parseIso(todayIso())!
    return { year: base.year, month: base.month }
  })
  const containerRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const dayRefs = useRef(new Map<string, HTMLButtonElement>())
  const pendingFocusIso = useRef<string | null>(null)

  const selectedIso = parseIso(value) ? value.trim() : ''
  const display = formatDisplayDate(value)
  const today = todayIso()

  useEffect(() => {
    if (!isOpen) return
    const target = pendingFocusIso.current
    if (!target) return
    pendingFocusIso.current = null
    const button =
      dayRefs.current.get(target) ??
      dayRefs.current.get(isoFromParts(view.year, view.month, 1))
    button?.focus()
  }, [isOpen, view])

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

  function openCalendar() {
    const base = parseIso(value) ?? parseIso(todayIso())!
    const rect = containerRef.current?.getBoundingClientRect()
    if (rect) {
      const spaceBelow = window.innerHeight - rect.bottom
      const spaceAbove = rect.top
      setPlacement(spaceBelow < 340 && spaceAbove > spaceBelow ? 'top' : 'bottom')
    }
    setView({ year: base.year, month: base.month })
    pendingFocusIso.current = parseIso(value) ? value.trim() : todayIso()
    setIsOpen(true)
  }

  function closeCalendar() {
    setIsOpen(false)
    triggerRef.current?.focus()
  }

  function selectDate(iso: string) {
    onChange(iso)
    setIsOpen(false)
    triggerRef.current?.focus()
  }

  function changeMonth(offset: number) {
    setView((current) => {
      const next = new Date(Date.UTC(current.year, current.month - 1 + offset, 1))
      return { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1 }
    })
  }

  function moveFocusedMonth(offset: number) {
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.iso
    const parts = parseIso(focused ?? selectedIso ?? today) ?? parseIso(today)!
    const target = new Date(Date.UTC(parts.year, parts.month - 1 + offset, 1))
    const year = target.getUTCFullYear()
    const month = target.getUTCMonth() + 1
    const day = Math.min(parts.day, daysInMonth(year, month))
    pendingFocusIso.current = isoFromParts(year, month, day)
    setView({ year, month })
  }

  function handleContainerKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && isOpen) {
      event.preventDefault()
      event.stopPropagation()
      closeCalendar()
    }
  }

  function handleCalendarKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault()
      event.stopPropagation()
      moveFocusedMonth(event.key === 'PageUp' ? -1 : 1)
      return
    }
    const stepByKey: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    }
    const step = stepByKey[event.key]
    if (!step) return
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.iso
    if (!focused) return
    event.preventDefault()
    event.stopPropagation()
    const nextIso = shiftIso(focused, step)
    const parts = parseIso(nextIso)
    if (!parts) return
    if (parts.year !== view.year || parts.month !== view.month) {
      pendingFocusIso.current = nextIso
      setView({ year: parts.year, month: parts.month })
    } else {
      dayRefs.current.get(nextIso)?.focus()
    }
  }

  const monthLabel = MONTH_LABEL_FORMATTER.format(
    new Date(Date.UTC(view.year, view.month - 1, 1)),
  )
  const cells = buildMonthCells(view)

  return (
    <div className="collection-field">
      <label htmlFor={id}>{label}</label>
      <div ref={containerRef} className="collection-date" onKeyDown={handleContainerKeyDown}>
        <button
          ref={triggerRef}
          id={id}
          type="button"
          className="collection-date-trigger"
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          aria-controls={isOpen ? `${id}-calendar` : undefined}
          onClick={() => (isOpen ? setIsOpen(false) : openCalendar())}
        >
          <CalendarDays className="collection-date-icon" aria-hidden="true" size={16} />
          <span className={`collection-date-value${display ? '' : ' is-placeholder'}`}>
            {display || 'Select a date'}
          </span>
        </button>
        {display && (
          <button
            type="button"
            className="collection-date-clear"
            aria-label={`Clear ${label.toLowerCase()}`}
            onClick={() => {
              onChange('')
              setIsOpen(false)
            }}
          >
            <X aria-hidden="true" size={13} />
          </button>
        )}

        {isOpen && (
          <div
            id={`${id}-calendar`}
            className={`collection-calendar${placement === 'top' ? ' is-above' : ''}`}
            role="dialog"
            aria-label={`Choose ${label.toLowerCase()}`}
            onKeyDown={handleCalendarKeyDown}
          >
            <div className="collection-calendar-head">
              <button
                type="button"
                className="collection-calendar-nav"
                aria-label="Previous month"
                onClick={() => changeMonth(-1)}
              >
                <ChevronLeft aria-hidden="true" size={16} />
              </button>
              <span className="collection-calendar-month" aria-live="polite">
                {monthLabel}
              </span>
              <button
                type="button"
                className="collection-calendar-nav"
                aria-label="Next month"
                onClick={() => changeMonth(1)}
              >
                <ChevronRight aria-hidden="true" size={16} />
              </button>
            </div>

            <div className="collection-calendar-grid">
              {WEEKDAYS.map((weekday) => (
                <span key={weekday} className="collection-calendar-weekday" aria-hidden="true">
                  {weekday}
                </span>
              ))}
              {cells.map((iso, index) =>
                iso ? (
                  <button
                    key={iso}
                    ref={(node) => {
                      if (node) dayRefs.current.set(iso, node)
                      else dayRefs.current.delete(iso)
                    }}
                    type="button"
                    className="collection-calendar-day"
                    data-iso={iso}
                    aria-label={FULL_DATE_FORMATTER.format(new Date(`${iso}T00:00:00Z`))}
                    aria-pressed={iso === selectedIso}
                    aria-current={iso === today ? 'date' : undefined}
                    onClick={() => selectDate(iso)}
                  >
                    {Number(iso.slice(8, 10))}
                  </button>
                ) : (
                  <span key={`blank-${index}`} className="collection-calendar-blank" aria-hidden="true" />
                ),
              )}
            </div>

            <div className="collection-calendar-foot">
              <button
                type="button"
                className="collection-calendar-action"
                onClick={() => selectDate(today)}
              >
                Today
              </button>
              <button
                type="button"
                className="collection-calendar-action"
                disabled={!selectedIso}
                onClick={() => {
                  onChange('')
                  closeCalendar()
                }}
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
