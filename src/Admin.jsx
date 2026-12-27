import { useEffect, useState } from 'react'
import {
  ArrowRight,
  Bell,
  CalendarDays,
  CalendarCheck,
  Check,
  CircleCheck,
  CircleX,
  Clock3,
  Delete,
  Inbox,
  Lock,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { statuses, today } from '../shared/catalog.js'
import { api } from './api.js'
import { BookingCard, LoadError, useBookings } from './Bookings.jsx'
import './admin.css'

function AdminPin({ updateSession }) {
  const [digits, setDigits] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function change(value) {
    if (busy) return
    setError('')
    const pin = value.replace(/\D/g, '').slice(0, 6)
    setDigits(pin)
    if (pin.length !== 6) return
    setBusy(true)
    try {
      updateSession(await api('admin/unlock', { pin }))
    } catch (e) {
      setError(e.message)
      setDigits('')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="wrap center-page">
      <div className="glass panel pin form-stack">
        <ShieldCheck size={34} />
        <h1>Admin Dashboard</h1>
        <p>Enter your 6-digit PIN</p>
        <label className="pin-dots">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className={digits.length > i ? 'filled' : ''} />
          ))}
          <input
            type="password"
            value={digits}
            aria-label="Admin PIN"
            inputMode="numeric"
            autoComplete="off"
            maxLength={6}
            disabled={busy}
            onChange={(e) => change(e.target.value)}
          />
        </label>
        <div className="keypad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Clear', '0', 'Delete'].map((key) => (
            <button
              key={key}
              disabled={busy}
              aria-label={key}
              onClick={() =>
                change(key === 'Clear' ? '' : key === 'Delete' ? digits.slice(0, -1) : digits + key)
              }
            >
              {key === 'Delete' ? <Delete /> : key}
            </button>
          ))}
        </div>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        {busy && <p role="status">Checking PIN…</p>}
      </div>
    </div>
  )
}

const countIcons = {
  Total: Inbox,
  Pending: Clock3,
  Confirmed: CalendarCheck,
  Completed: CircleCheck,
  Cancelled: CircleX,
}
const zone = 'Asia/Manila'
const dateLabel = new Intl.DateTimeFormat('en-PH', { dateStyle: 'full', timeZone: zone })
const timeLabel = new Intl.DateTimeFormat('en-PH', { timeStyle: 'short', timeZone: zone })
const monthLabel = new Intl.DateTimeFormat('en-PH', { month: 'short', timeZone: zone })

function Overview({ bookings, filter, onSelect }) {
  return (
    <div className="counts" role="group" aria-label="Filter bookings by status">
      {['Total', ...statuses].map((status) => {
        const Icon = countIcons[status]
        const count =
          status === 'Total' ? bookings.length : bookings.filter((b) => b.status === status).length
        return (
          <button
            className={'glass lift ' + status}
            key={status}
            onClick={() => onSelect(status)}
            aria-pressed={filter === status}
            aria-controls="booking-reviews"
          >
            <span>{status}</span>
            <Icon size={20} aria-hidden="true" />
            <b>{count}</b>
          </button>
        )
      })}
    </div>
  )
}

function Upcoming({ bookings, day, onReview }) {
  // The API returns Philippine dates and 24-hour times in sortable, zero-padded form.
  const events = bookings
    .filter((b) => ['Pending', 'Confirmed'].includes(b.status) && b.eventDate >= day)
    .sort((a, b) => a.eventDate.localeCompare(b.eventDate) || a.eventTime.localeCompare(b.eventTime))
  return (
    <section className="dashboard-pane glass" aria-labelledby="upcoming-title">
      <h2 id="upcoming-title">
        <CalendarDays />
        Upcoming events <span>{events.length}</span>
      </h2>
      {!events.length && <p>No pending or confirmed events from today onward.</p>}
      <div className="dashboard-feed">
        {events.map((b) => {
          const date = new Date(b.eventDate + 'T' + b.eventTime + ':00+08:00')
          const year = b.eventDate.slice(0, 4)
          return (
            <button
              key={b.reference}
              onClick={() => onReview(b.reference)}
              aria-label={
                'Review ' +
                b.reference +
                ', ' +
                b.fullName +
                ', ' +
                b.eventType +
                ', ' +
                dateLabel.format(date) +
                ' ' +
                timeLabel.format(date) +
                ', ' +
                b.status
              }
            >
              <time dateTime={b.eventDate}>
                {monthLabel.format(date)}
                <strong>{b.eventDate.slice(-2)}</strong>
              </time>
              <span className="dashboard-details">
                <strong>{b.fullName}</strong>
                <small>
                  {b.eventDate === day ? 'Today · ' : year !== day.slice(0, 4) ? year + ' · ' : ''}
                  {timeLabel.format(date)} · {b.eventType}
                </small>
              </span>
              <span className={'dashboard-state ' + b.status}>{b.status}</span>
              <ArrowRight size={17} />
            </button>
          )
        })}
      </div>
    </section>
  )
}

function Alerts({ bookings, onReview, markRead, busy }) {
  const unread = bookings.filter((b) => b.unread)
  return (
    <section className="dashboard-pane dashboard-alerts glass" aria-labelledby="alerts-title">
      <h2 id="alerts-title" aria-live="polite">
        <Bell />
        New bookings <span>{unread.length}</span>
      </h2>
      {!unread.length && <p>No unread bookings.</p>}
      <div className="dashboard-feed">
        {unread.map((b) => (
          <button key={b.reference} onClick={() => onReview(b.reference)}>
            <span className="dashboard-details">
              <strong>{b.fullName}</strong>
              <small>{b.reference}</small>
            </span>
            <ArrowRight size={17} />
          </button>
        ))}
      </div>
      {unread.length > 0 && (
        <button className="dashboard-read" disabled={busy} onClick={markRead}>
          <Check size={16} />
          Mark all read
        </button>
      )}
    </section>
  )
}

function Dashboard({ session, refresh, updateSession }) {
  const { bookings, error, reload } = useBookings(true, refresh, session.transport)
  const [filter, setFilter] = useState('Total')
  const [search, setSearch] = useState('')
  const [actionError, setActionError] = useState('')
  const [busy, setBusy] = useState(false)
  const [jump, setJump] = useState(null)
  const [day, setDay] = useState(today)

  useEffect(() => {
    const checkDay = () => setDay(today())
    const timer = setInterval(checkDay, 60_000)
    document.addEventListener('visibilitychange', checkDay)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', checkDay)
    }
  }, [])

  // Wait for any hidden cards to render after clearing a filter.
  useEffect(() => {
    if (!jump) return
    const target = document.getElementById(jump)
    target?.scrollIntoView({ block: 'start' })
    if (target) {
      target.tabIndex = -1
      target.focus({ preventScroll: true })
    }
    setJump(null)
  }, [jump])

  function showReviews(status, reference = 'booking-reviews') {
    setFilter(status)
    setSearch('')
    setJump(reference)
  }
  const review = (reference) => showReviews('Total', reference)
  const query = search.trim().toLowerCase()
  const filtered = (bookings ?? []).filter(
    (b) =>
      (filter === 'Total' || b.status === filter) &&
      (b.fullName + ' @' + b.username + ' ' + b.reference).toLowerCase().includes(query),
  )
  async function action(lock) {
    setActionError('')
    setBusy(true)
    try {
      if (lock) updateSession(await api('admin/lock', {}))
      else {
        await api('admin/read', {})
        await reload()
      }
    } catch (e) {
      setActionError(e.message)
      if (e.status === 401) refresh()
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="wrap page dashboard">
      <div className="dashboard-header">
        <h1>Admin Dashboard</h1>
        <button className="button small" disabled={busy} onClick={() => action(true)}>
          <Lock />
          Lock
        </button>
        <p>
          <time dateTime={day}>{dateLabel.format(new Date(day + 'T00:00:00+08:00'))}</time> · Philippine
          time
        </p>
      </div>
      {error && <LoadError error={error} reload={reload} />}
      {actionError && (
        <div role="alert" className="error">
          {actionError}
        </div>
      )}
      {!bookings && !error && <p role="status">Loading bookings…</p>}
      {bookings && (
        <>
          <Overview bookings={bookings} filter={filter} onSelect={showReviews} />
          <div className="dashboard-overview">
            <Alerts bookings={bookings} onReview={review} markRead={() => action(false)} busy={busy} />
            <Upcoming bookings={bookings} day={day} onReview={review} />
          </div>
          <section id="booking-reviews" aria-labelledby="reviews-title">
            <div className="dashboard-reviews">
              <h2 id="reviews-title">
                Bookings <span>{filtered.length}</span>
              </h2>
              <div className="filters">
                <label>
                  <Search />
                  <input
                    type="search"
                    name="search"
                    placeholder="Name, username or reference"
                    aria-label="Search bookings"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </label>
                <select
                  name="filter"
                  aria-label="Filter by status"
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                >
                  <option value="Total">All statuses</option>
                  {statuses.map((status) => (
                    <option key={status}>{status}</option>
                  ))}
                </select>
              </div>
            </div>
            {!filtered.length && (
              <div className="panel glass empty">
                <Inbox />
                {bookings.length ? (
                  <>
                    <p>No bookings match your search or filter.</p>
                    <button className="button small" onClick={() => showReviews('Total')}>
                      Clear filters
                    </button>
                  </>
                ) : (
                  <div>No bookings yet.</div>
                )}
              </div>
            )}
            <div className="booking-list">
              {filtered.map((b) => (
                <BookingCard key={b.reference} admin booking={b} reload={reload} />
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  )
}

export function Admin({ session, refresh, updateSession }) {
  return session?.admin ? (
    <Dashboard session={session} refresh={refresh} updateSession={updateSession} />
  ) : (
    <AdminPin updateSession={updateSession} />
  )
}
