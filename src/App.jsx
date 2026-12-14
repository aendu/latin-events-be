import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Papa from 'papaparse'
import InstallLogo from './InstallLogo.jsx'
import {
  ArrowUpIcon,
  CalendarIcon,
  ChevronDownIcon,
  ExternalIcon,
  MusicIcon,
  PinIcon,
  RefreshIcon,
} from './Icons.jsx'
import './App.css'

const SHORT_DATE = new Intl.DateTimeFormat('de-CH', {
  day: 'numeric',
  month: 'short',
})

const DAY_NAME = new Intl.DateTimeFormat('de-CH', { weekday: 'long' })
const DAY_MONTH = new Intl.DateTimeFormat('de-CH', { day: 'numeric', month: 'long' })

const toIsoDate = (date) => {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

const TODAY = toIsoDate(new Date())
const TOMORROW = (() => {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  return toIsoDate(date)
})()

const INITIAL_VISIBLE_DAYS = 14
const EVENTS_CSV_URL =
  (typeof window !== 'undefined' && window.location.hostname === 'localhost')
    ? '/events.csv'
    : 'https://raw.githubusercontent.com/aendu/latin-events-be/refs/heads/main/public/events.csv'

const INITIAL_FILTERS = {
  region: 'Region Bern',
  label: 'ohne-kurse',
  startDate: TODAY,
}

const LABEL_META = {
  party: { name: 'Party', color: '#ff4d6d' },
  kurs: { name: 'Kurs', color: '#5b9bff' },
  show: { name: 'Show', color: '#c07bff' },
  'live-musik': { name: 'Live-Musik', color: '#ffb020' },
  workshop: { name: 'Workshop', color: '#20c9a6' },
  shop: { name: 'Shop', color: '#3fcf74' },
  shopping: { name: 'Shopping', color: '#3fcf74' },
  urlaub: { name: 'Urlaub', color: '#2fb8f2' },
}

const labelName = (label) =>
  LABEL_META[label]?.name ?? label.charAt(0).toUpperCase() + label.slice(1)
const labelColor = (label) => LABEL_META[label]?.color ?? '#9a8f9c'

const parseIsoDate = (value) => new Date(`${value}T00:00:00`)

function dayHeading(isoDate) {
  const date = parseIsoDate(isoDate)
  if (isoDate === TODAY) return { title: 'Heute', sub: `${DAY_NAME.format(date)}, ${DAY_MONTH.format(date)}` }
  if (isoDate === TOMORROW) return { title: 'Morgen', sub: `${DAY_NAME.format(date)}, ${DAY_MONTH.format(date)}` }
  return { title: DAY_NAME.format(date), sub: DAY_MONTH.format(date) }
}

// Display-only cleanup of source titles: drop decorative symbol runs and
// soften ALL-CAPS names. The underlying data is left untouched.
const LOWERCASE_WORDS = new Set([
  'y', 'e', 'o', 'de', 'del', 'la', 'el', 'en', 'con', 'los', 'las',
  'und', 'im', 'am', 'mit', 'für', 'in', 'an', 'bei', 'von', 'the', 'and', 'of', 'et', 'au', 'à',
])

function displayTitle(name) {
  let title = name
    .replace(/(?:[\p{So}\p{Sk}☀-➿■-◿]|️|‍)+/gu, ' · ')
    .replace(/(?:\s*·\s*)+/g, ' · ')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–—|•·~_.:]+|[\s\-–—|•·~_:]+$/g, '')
    .replace(/\s·\s(?=[!?.,)])/g, ' ')
    .trim()
  if (!title) return name
  const letters = title.replace(/[^\p{L}]/gu, '')
  const upper = letters.replace(/[^\p{Lu}]/gu, '')
  if (letters.length > 5 && upper.length / letters.length > 0.85) {
    title = title
      .toLocaleLowerCase('de-CH')
      .replace(/(^|[\s\-/(«"])(\p{L}+)/gu, (match, sep, word, offset) =>
        offset > 0 && LOWERCASE_WORDS.has(word)
          ? match
          : sep + word.charAt(0).toLocaleUpperCase('de-CH') + word.slice(1)
      )
  }
  return title
}

function startDateLabel(startDate) {
  if (!startDate) return 'Alle Daten'
  if (startDate === TODAY) return 'Ab heute'
  if (startDate === TOMORROW) return 'Ab morgen'
  const date = parseIsoDate(startDate)
  return Number.isNaN(date.valueOf()) ? 'Datum' : `Ab ${SHORT_DATE.format(date)}`
}

function normalizeRow(row) {
  if (!row.date) {
    return null
  }
  const labels = row.labels
    ? row.labels
        .split('|')
        .map((label) => label.trim())
        .filter(Boolean)
    : []
  const dateObj = new Date(`${row.date}T00:00:00`)
  return {
    date: row.date,
    dateObj: Number.isNaN(dateObj.valueOf()) ? null : dateObj,
    time: row.time || '',
    name: row.name || '',
    flyer: row.flyer || '',
    url: row.url || '',
    host: row.host || '',
    city: row.city || '',
    region: row.region || '',
    source: row.source || '',
    labels,
  }
}

function Flyer({ event }) {
  const [failed, setFailed] = useState(false)
  if (!event.flyer || failed) {
    return (
      <div className="card__flyer card__flyer--empty" aria-hidden="true">
        <MusicIcon width={26} height={26} />
      </div>
    )
  }
  return (
    <div className="card__flyer">
      <img
        src={event.flyer}
        alt=""
        loading="lazy"
        decoding="async"
        onError={() => setFailed(true)}
      />
    </div>
  )
}

function EventCard({ event }) {
  const content = (
    <>
      <Flyer event={event} />
      <div className="card__body">
        <div className="card__meta">
          {event.time ? (
            <span className="card__time">{event.time}</span>
          ) : (
            <span className="card__time card__time--open">Zeit offen</span>
          )}
          {event.city && (
            <span className="card__city">
              <PinIcon width={13} height={13} />
              {event.city}
            </span>
          )}
        </div>
        <h3 className="card__title">{displayTitle(event.name)}</h3>
        {event.host && <p className="card__host">{event.host}</p>}
        <div className="card__footer">
          <div className="card__labels">
            {!event.labels.length && <span className="tag tag--neutral">Event</span>}
            {event.labels.map((label) => (
              <span className="tag" style={{ '--tag': labelColor(label) }} key={label}>
                {labelName(label)}
              </span>
            ))}
          </div>
          {event.source && (
            <span className="card__source">
              {event.source}
              {event.url && <ExternalIcon />}
            </span>
          )}
        </div>
      </div>
    </>
  )

  if (!event.url) {
    return <article className="card">{content}</article>
  }
  return (
    <a
      className="card card--link"
      href={event.url}
      target="_blank"
      rel="noreferrer"
      aria-label={`${displayTitle(event.name)}${event.time ? `, ${event.time}` : ''}${event.city ? `, ${event.city}` : ''} (öffnet ${event.source || 'Eventseite'})`}
    >
      {content}
    </a>
  )
}

function SkeletonList() {
  return (
    <div className="skeleton" aria-hidden="true">
      <div className="skeleton__heading" />
      {[0, 1, 2, 3, 4].map((key) => (
        <div className="card card--skeleton" key={key}>
          <div className="card__flyer shimmer" />
          <div className="card__body">
            <div className="shimmer line line--short" />
            <div className="shimmer line" />
            <div className="shimmer line line--mid" />
          </div>
        </div>
      ))}
    </div>
  )
}

function App() {
  const [events, setEvents] = useState([])
  const [filters, setFilters] = useState(INITIAL_FILTERS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [visibleSpanDays, setVisibleSpanDays] = useState(INITIAL_VISIBLE_DAYS)
  const [showTopButton, setShowTopButton] = useState(false)
  const [moreTypesOpen, setMoreTypesOpen] = useState(false)
  const loadMoreRef = useRef(null)
  const filterBarRef = useRef(null)
  const chipsRef = useRef(null)

  const loadCsvEvents = useCallback(
    ({ cacheBust = '', silent = false } = {}) => {
      if (!silent) {
        setLoading(true)
      }
      setError('')
      const csvUrl = cacheBust ? `${EVENTS_CSV_URL}?v=${cacheBust}` : EVENTS_CSV_URL
      Papa.parse(csvUrl, {
        download: true,
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
          const parsed = results.data.map(normalizeRow).filter((row) => row && row.dateObj)
          parsed.sort((a, b) => {
            if (!a.dateObj || !b.dateObj) return 0
            if (a.dateObj.valueOf() === b.dateObj.valueOf()) {
              return a.time.localeCompare(b.time)
            }
            return a.dateObj.valueOf() - b.dateObj.valueOf()
          })
          setEvents(parsed)
          setLoading(false)
        },
        error: (err) => {
          setError('Die Eventdaten konnten nicht geladen werden.')
          console.error(err)
          setLoading(false)
        },
      })
    },
    []
  )

  useEffect(() => {
    const timeoutId = window.setTimeout(() => loadCsvEvents(), 0)
    return () => window.clearTimeout(timeoutId)
  }, [loadCsvEvents])

  // Keep sticky day headers directly below the sticky filter bar.
  useEffect(() => {
    const node = filterBarRef.current
    if (!node || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(([entry]) => {
      const height = entry.target.getBoundingClientRect().height
      document.documentElement.style.setProperty('--filterbar-h', `${Math.round(height)}px`)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    // Show the back-to-top button only when scrolling up, so it doesn't sit on cards while reading.
    let lastY = window.scrollY
    const handleScroll = () => {
      const y = window.scrollY
      const delta = y - lastY
      if (Math.abs(delta) < 8) return
      setShowTopButton(y > 600 && delta < 0)
      lastY = y
    }
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  // Keep the selected type chip visible in the horizontally scrolling row.
  useEffect(() => {
    const row = chipsRef.current
    const selected = row?.querySelector('[aria-checked="true"]')
    if (!row || !selected) return
    const target = selected.offsetLeft - 16
    if (target < row.scrollLeft || selected.offsetLeft + selected.offsetWidth > row.scrollLeft + row.clientWidth) {
      row.scrollTo({ left: Math.max(0, target), behavior: 'smooth' })
    }
  }, [filters, moreTypesOpen, events.length])

  const regions = useMemo(() => {
    const list = Array.from(new Set(events.map((event) => event.region).filter(Boolean)))
    return list.sort((a, b) => a.localeCompare(b))
  }, [events])

  // Event types, most frequent first, so the common ones lead the chip row.
  const labels = useMemo(() => {
    const counts = new Map()
    events.forEach((event) =>
      event.labels.forEach((eventType) => counts.set(eventType, (counts.get(eventType) || 0) + 1))
    )
    return Array.from(counts.keys()).sort(
      (a, b) => counts.get(b) - counts.get(a) || a.localeCompare(b)
    )
  }, [events])

  const filteredEvents = useMemo(() => {
    if (!events.length) {
      return []
    }
    const start = filters.startDate ? new Date(`${filters.startDate}T00:00:00`) : null

    return events.filter((event) => {
      if (filters.region !== 'all' && event.region !== filters.region) {
        return false
      }
      if (filters.label === 'ohne-kurse') {
        const hasEventTypes = event.labels.length > 0
        const onlyKurs = hasEventTypes && event.labels.every((eventType) => eventType === 'kurs')
        const onlyShopping = hasEventTypes && event.labels.every((eventType) => eventType === 'shopping')
        if (onlyKurs || onlyShopping) {
          return false
        }
      } else if (filters.label !== 'all' && !event.labels.includes(filters.label)) {
        return false
      }
      if (start && (!event.dateObj || event.dateObj < start)) {
        return false
      }
      return true
    })
  }, [events, filters])

  const visibleWindowEnd = useMemo(() => {
    if (!filters.startDate) {
      return null
    }
    const startDate = new Date(`${filters.startDate}T00:00:00`)
    if (Number.isNaN(startDate.valueOf())) {
      return null
    }
    const endDate = new Date(startDate)
    endDate.setDate(startDate.getDate() + visibleSpanDays - 1)
    return endDate
  }, [filters.startDate, visibleSpanDays])

  const visibleEvents = useMemo(() => {
    if (!filteredEvents.length) {
      return []
    }
    if (!visibleWindowEnd) {
      return filteredEvents
    }
    return filteredEvents.filter((event) => event.dateObj && event.dateObj <= visibleWindowEnd)
  }, [filteredEvents, visibleWindowEnd])

  const hasMoreEvents = useMemo(
    () => visibleEvents.length < filteredEvents.length,
    [visibleEvents.length, filteredEvents.length]
  )

  useEffect(() => {
    if (!loadMoreRef.current) {
      return undefined
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && hasMoreEvents) {
            setVisibleSpanDays((prev) => prev + INITIAL_VISIBLE_DAYS)
          }
        })
      },
      { rootMargin: '200px' }
    )
    const node = loadMoreRef.current
    observer.observe(node)
    return () => observer.unobserve(node)
  }, [hasMoreEvents])

  const groupedEvents = useMemo(() => {
    const groups = []
    let currentGroup = null
    visibleEvents.forEach((event) => {
      if (!currentGroup || currentGroup.date !== event.date) {
        currentGroup = { date: event.date, events: [] }
        groups.push(currentGroup)
      }
      currentGroup.events.push(event)
    })
    return groups
  }, [visibleEvents])

  const handleFilterChange = (field, value) => {
    setVisibleSpanDays(INITIAL_VISIBLE_DAYS)
    setFilters((prev) => ({
      ...prev,
      [field]: value,
    }))
  }

  const resetFilters = () => {
    setVisibleSpanDays(INITIAL_VISIBLE_DAYS)
    setFilters(INITIAL_FILTERS)
  }

  const showAll = () => {
    setVisibleSpanDays(INITIAL_VISIBLE_DAYS)
    setFilters({ region: 'all', label: 'all', startDate: TODAY })
  }

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: 'smooth' })

  const isDefaultFilters =
    filters.region === INITIAL_FILTERS.region &&
    filters.label === INITIAL_FILTERS.label &&
    filters.startDate === INITIAL_FILTERS.startDate

  const PRIMARY_LABELS = ['party', 'show', 'live-musik', 'kurs']
  const primaryLabels = PRIMARY_LABELS.filter((label) => labels.includes(label))
  const secondaryLabels = labels.filter((label) => !PRIMARY_LABELS.includes(label))
  const showSecondary = moreTypesOpen || secondaryLabels.includes(filters.label)

  const typeOptions = [
    { value: 'ohne-kurse', name: 'Ohne Kurse' },
    { value: 'all', name: 'Alle' },
    ...(showSecondary ? [...primaryLabels, ...secondaryLabels] : primaryLabels).map((label) => ({
      value: label,
      name: labelName(label),
      color: labelColor(label),
    })),
  ]

  // Radiogroup keyboard pattern: arrows/Home/End move focus and selection.
  const handleChipKeyDown = (event) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End']
    if (!keys.includes(event.key)) return
    const index = typeOptions.findIndex((option) => option.value === filters.label)
    const last = typeOptions.length - 1
    let next = index
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = index >= last ? 0 : index + 1
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = index <= 0 ? last : index - 1
    if (event.key === 'Home') next = 0
    if (event.key === 'End') next = last
    event.preventDefault()
    const value = typeOptions[next].value
    handleFilterChange('label', value)
    window.requestAnimationFrame(() =>
      chipsRef.current?.querySelector(`[data-label="${CSS.escape(value)}"]`)?.focus()
    )
  }

  const totalCount = events.length
  const filteredCount = filteredEvents.length

  return (
    <div className="app">
      <aside className="sidebar">
        <header className="topbar">
          <InstallLogo>
            <div className="brand">
              <h1 className="brand__title">Latin Events</h1>
              <p className="brand__sub">Salsa · Bachata · Kizomba</p>
            </div>
          </InstallLogo>
        </header>

        <div className="filterbar" ref={filterBarRef}>
          <div className="filterbar__row">
            <label className={`pill ${filters.region !== 'all' ? 'is-active' : ''}`}>
              <PinIcon />
              <span className="pill__text">
                {filters.region === 'all' ? 'Alle Regionen' : filters.region}
              </span>
              <ChevronDownIcon className="pill__chevron" />
              <select
                className="pill__native"
                aria-label="Region"
                value={filters.region}
                onChange={(event) => handleFilterChange('region', event.target.value)}
              >
                <option value="all">Alle Regionen</option>
                {regions.map((region) => (
                  <option key={region} value={region}>
                    {region}
                  </option>
                ))}
              </select>
            </label>

            <label className={`pill ${filters.startDate !== TODAY ? 'is-active' : ''}`}>
              <CalendarIcon />
              <span className="pill__text">{startDateLabel(filters.startDate)}</span>
              <ChevronDownIcon className="pill__chevron" />
              <input
                type="date"
                className="pill__native"
                aria-label="Ab Datum"
                value={filters.startDate}
                onClick={(event) => {
                  try {
                    event.currentTarget.showPicker?.()
                  } catch {
                    // Some browsers only allow showPicker in specific contexts.
                  }
                }}
                onChange={(event) => handleFilterChange('startDate', event.target.value)}
              />
            </label>
          </div>

          <div
            className="chips"
            id="type-chips"
            role="radiogroup"
            aria-label="Event-Typ"
            ref={chipsRef}
            onKeyDown={handleChipKeyDown}
          >
            {typeOptions.map((option) => {
              const selected = filters.label === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  tabIndex={selected ? 0 : -1}
                  data-label={option.value}
                  className={`chip ${selected ? 'is-selected' : ''}`}
                  style={option.color ? { '--tag': option.color } : undefined}
                  onClick={() => handleFilterChange('label', option.value)}
                >
                  {option.color && <span className="chip__dot" aria-hidden="true" />}
                  {option.name}
                </button>
              )
            })}
            {secondaryLabels.length > 0 && !secondaryLabels.includes(filters.label) && (
              <button
                type="button"
                className="chip chip--more"
                aria-expanded={showSecondary}
                aria-controls="type-chips"
                onClick={(event) => {
                  const opening = !showSecondary
                  const button = event.currentTarget
                  setMoreTypesOpen(opening)
                  if (opening) {
                    // Reveal the first newly added chip.
                    window.requestAnimationFrame(() => {
                      const row = chipsRef.current
                      const firstNew = row?.querySelector(`[data-label="${CSS.escape(secondaryLabels[0])}"]`)
                      if (row && firstNew) row.scrollTo({ left: Math.max(0, firstNew.offsetLeft - 48), behavior: 'smooth' })
                      else button.focus()
                    })
                  }
                }}
              >
                {showSecondary ? 'Weniger' : `Mehr (${secondaryLabels.length})`}
              </button>
            )}
          </div>
          <p className="filterbar__credit">
            Daten von latino.ch, bachata-bern.ch &amp; dimelocantando.ch
          </p>
        </div>
      </aside>

      <main className="content">
        {!loading && !error && filteredCount > 0 && (
          <div className="results-meta" aria-live="polite">
            <span>
              <strong>{filteredCount}</strong> {filteredCount === 1 ? 'Event' : 'Events'}
              <span className="results-meta__total"> von {totalCount}</span>
            </span>
            {!isDefaultFilters && (
              <button type="button" className="text-button" onClick={resetFilters}>
                <RefreshIcon /> Zurücksetzen
              </button>
            )}
          </div>
        )}

        {loading && (
          <div role="status" aria-label="Events werden geladen">
            <SkeletonList />
          </div>
        )}

        {error && (
          <div className="state" role="alert">
            <div className="state__emoji" aria-hidden="true">📡</div>
            <h2>Keine Verbindung</h2>
            <p>{error}</p>
            <button type="button" className="button" onClick={() => loadCsvEvents({ cacheBust: Date.now() })}>
              Erneut versuchen
            </button>
          </div>
        )}

        {!loading && !error && (
          <>
            {groupedEvents.map((group) => {
              const heading = dayHeading(group.date)
              return (
                <section className="day" key={group.date} aria-label={`${heading.title}, ${heading.sub}`}>
                  <h2 className="day__header">
                    <span className="day__title">{heading.title}</span>
                    <span className="day__sub">{heading.sub}</span>
                    <span className="day__count">{group.events.length}</span>
                  </h2>
                  <div className="day__list">
                    {group.events.map((event) => (
                      <EventCard
                        event={event}
                        key={`${event.date}-${event.time}-${event.name}-${event.city}`}
                      />
                    ))}
                  </div>
                </section>
              )
            })}

            {!visibleEvents.length && (
              <div className="state" role="status">
                <div className="state__emoji" aria-hidden="true">💃</div>
                <h2>Hier ist gerade nichts los</h2>
                <p>Keine Events entsprechen deinen Filtern. Probier eine andere Region oder einen anderen Event-Typ.</p>
                <div className="state__actions">
                  {filters.region !== 'all' ? (
                    <button type="button" className="button" onClick={() => handleFilterChange('region', 'all')}>
                      Alle Regionen zeigen
                    </button>
                  ) : (
                    <button type="button" className="button" onClick={showAll}>
                      Alle Events zeigen
                    </button>
                  )}
                  {!isDefaultFilters && (
                    <button type="button" className="button button--ghost" onClick={resetFilters}>
                      Filter zurücksetzen
                    </button>
                  )}
                </div>
              </div>
            )}

            {visibleEvents.length > 0 && (
              <p className="list-end">
                {hasMoreEvents ? 'Weitere Events werden geladen…' : 'Das war’s – mehr Events gibt es noch nicht.'}
              </p>
            )}
          </>
        )}

        <div ref={loadMoreRef} className="load-more-sentinel" aria-hidden="true" />
      </main>

      <button
        type="button"
        className={`fab ${showTopButton ? 'is-visible' : ''}`}
        onClick={scrollToTop}
        aria-label="Nach oben"
        tabIndex={showTopButton ? 0 : -1}
      >
        <ArrowUpIcon />
      </button>
    </div>
  )
}

export default App
