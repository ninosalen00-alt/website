import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import {
  CalendarDays,
  Check,
  CircleCheck,
  MapPin,
  FileText,
  Copy,
  Save,
  Phone,
  UserRound,
  X,
  CalendarCheck,
  MessageCircle,
} from 'lucide-react'
import { business, priceNote, peso, statuses } from '../shared/catalog.js'
import { BookingPhotos } from './Photos.jsx'
import { includesSintra } from '../shared/catalog.js'
import { api } from './api.js'
import { BookButton, Prices } from './ui.jsx'
import Agreement from './Agreement.jsx'
import Receipt from './Receipt.jsx'

export function useBookings(admin, refresh, transport) {
  const prefix = admin ? 'admin/' : ''
  const [bookings, setBookings] = useState(null)
  const [error, setError] = useState('')
  const version = useRef(0)
  const reload = useCallback(async () => {
    const current = ++version.current
    try {
      const data = await api(prefix + 'bookings')
      if (current !== version.current) return
      setBookings(data.bookings)
      setError('')
    } catch (e) {
      if (current !== version.current) return
      if (e.status === 401) {
        setBookings(null)
        refresh()
      } else setError(e.message)
    }
  }, [prefix, refresh])
  useEffect(() => {
    // Vercel workers share PostgreSQL, not long-lived connections. Poll only
    // visible tabs and schedule the next request after the previous one settles.
    let active = true
    let timeout
    let events
    const poll = transport === 'poll' || !window.EventSource
    const tick = async () => {
      clearTimeout(timeout)
      if (!document.hidden || !poll) await reload()
      clearTimeout(timeout)
      if (active) timeout = setTimeout(tick, poll ? 3000 : 15000)
    }
    const wake = () => {
      if (!document.hidden) tick()
    }
    document.addEventListener('visibilitychange', wake)
    tick()
    if (!poll) {
      events = new EventSource('/api/' + prefix + 'events')
      events.onmessage = reload
      events.addEventListener('expired', () => {
        events.close()
        setBookings(null)
        refresh()
      })
      events.onerror = () => {
        if (events.readyState === EventSource.CLOSED) refresh()
      }
    }
    return () => {
      active = false
      version.current++
      events?.close()
      document.removeEventListener('visibilitychange', wake)
      clearTimeout(timeout)
    }
  }, [prefix, reload, refresh, transport])
  return { bookings, error, reload }
}

function Tracker({ status }) {
  const steps = status === 'Cancelled' ? ['Pending', 'Cancelled'] : statuses.slice(0, 3)
  const index = steps.indexOf(status)
  return (
    <ol className="tracker" aria-label="Booking progress">
      {steps.map((step, i) => (
        <li
          key={step}
          aria-current={index === i ? 'step' : undefined}
          className={i <= index ? 'reached ' + step : ''}
        >
          <span>{index > i ? <Check size={14} /> : step === 'Cancelled' ? <X size={13} /> : i + 1}</span>
          {step}
        </li>
      ))}
    </ol>
  )
}
function formatDate(b) {
  return new Date(b.eventDate + 'T' + b.eventTime + ':00+08:00').toLocaleString('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  })
}
const item = (b) => (b.packageName || b.service) + (b.option ? ' · ' + b.option : '')
function summaryText(b) {
  return [
    business.name + ' · ' + b.reference + ' · ' + b.status,
    b.fullName + ' (@' + b.username + ') · ' + b.phone,
    b.eventType + ' · ' + formatDate(b),
    b.venue,
    item(b) + ' — ' + peso(b.packagePrice),
    b.service === 'Both' && 'Digital printing price to be confirmed separately.',
    'Location fee ' + peso(b.locationFee),
    (b.service === 'Both' ? 'Booth total ' : 'Total ') + peso(b.total),
    priceNote,
    b.adminNote,
    business.owner + ' · ' + business.phone,
  ]
    .filter(Boolean)
    .join('\n')
}
function CopySummary({ booking }) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  useEffect(() => {
    if (copied) {
      const timer = setTimeout(() => setCopied(false), 2500)
      return () => clearTimeout(timer)
    }
  }, [copied])
  async function copy() {
    try {
      await navigator.clipboard.writeText(summaryText(booking))
      setCopied(true)
      setManual(false)
    } catch {
      setManual(true)
    }
  }
  return (
    <>
      <button className="button small" onClick={copy}>
        {copied ? (
          <>
            <Check />
            Copied
          </>
        ) : (
          <>
            <Copy />
            Copy summary
          </>
        )}
      </button>
      {manual && (
        <label>
          Copy this message
          <textarea rows={5} readOnly value={summaryText(booking)} onFocus={(e) => e.target.select()} />
        </label>
      )}
    </>
  )
}
function Review({ booking: b, reload }) {
  const [status, setStatus] = useState(b.status)
  const [fee, setFee] = useState(String(b.locationFee))
  const [note, setNote] = useState(b.adminNote)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const changed = b.status !== status || String(b.locationFee) !== fee || b.adminNote !== note
  async function submit(event) {
    event.preventDefault()
    if (saving || !changed) return
    setSaving(true)
    setError('')
    try {
      await api(
        'admin/bookings/' + b.reference,
        { status, locationFee: Number(fee), adminNote: note },
        'PATCH',
      )
      await reload()
    } catch (e) {
      setError(e.message)
      if (e.status === 401) reload()
    } finally {
      setSaving(false)
    }
  }
  return (
    <form className="review form-stack" onSubmit={submit}>
      <div className="field-row">
        <label>
          Status
          <select name="status" value={status} onChange={(e) => setStatus(e.target.value)}>
            {statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Location fee (₱)
          <input
            type="number"
            name="locationFee"
            required
            step={1}
            min={0}
            max={1000000}
            inputMode="numeric"
            value={fee}
            onChange={(e) => setFee(e.target.value)}
          />
        </label>
      </div>
      <label>
        Note to client
        <textarea
          name="adminNote"
          maxLength={1000}
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </label>
      <Prices
        price={b.packagePrice}
        fee={fee && Number.isInteger(+fee) && +fee >= 0 && +fee <= 1000000 ? +fee : null}
        service={b.service}
      />
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
      <button className="button primary small" type="submit" disabled={saving || !changed}>
        {saving ? (
          'Saving…'
        ) : changed ? (
          <>
            <Save />
            Save
          </>
        ) : (
          <>
            <Check />
            Saved
          </>
        )}
      </button>
    </form>
  )
}

export function BookingCard({ booking: b, admin = false, reload }) {
  const [agreement, setAgreement] = useState(false)
  const [receipt, setReceipt] = useState(false)
  return (
    <article className="booking-card panel glass" id={b.reference}>
      <div className="booking-info">
        <div className="booking-top">
          <span className="reference">{b.reference}</span>
          <span className={'status ' + b.status}>{b.status}</span>
        </div>
        <h2>{item(b)}</h2>
        {includesSintra(b.packageId) && <BookingPhotos reference={b.reference} admin={admin}/>}
        {b.service === 'Both' && <p>+ Digital Printing</p>}
        {!admin && <Tracker status={b.status} />}
        {admin && (
          <>
            <div className="contact-item">
              <UserRound />
              <span>
                {b.fullName} <small>@{b.username}</small>
              </span>
            </div>
            <div className="contact-item">
              <Phone />
              <a href={'tel:' + b.phone}>{b.phone}</a>
            </div>
          </>
        )}
        <div className="contact-item">
          <CalendarDays />
          <span>
            {b.eventType} · {formatDate(b)}
          </span>
        </div>
        <div className="contact-item">
          <MapPin />
          <span>{b.venue}</span>
        </div>
        {b.notes && (
          <div className="contact-item">
            <MessageCircle />
            <span className="user-content">{b.notes}</span>
          </div>
        )}
        {!admin && b.adminNote && (
          <div className="admin-note" role="status">
            <strong>Note from {business.name}</strong>
            <p className="user-content">{b.adminNote}</p>
          </div>
        )}
        <div className="actions">
          {b.packageId && <button className="button small" onClick={() => setAgreement(true)}>Rental agreement</button>}
          <button className="button small" onClick={() => setReceipt(true)}>
            <FileText />
            Receipt
          </button>
          {admin && <CopySummary booking={b} />}
        </div>
      </div>
      {admin ? (
        <Review
          key={JSON.stringify([b.status, b.adminNote, b.locationFee])}
          booking={b}
          reload={reload}
        />
      ) : (
        <div className="breakdown">
          <h3>Price breakdown</h3>
          <Prices
            price={b.packagePrice}
            fee={b.locationFee}
            service={b.service}
            awaitingFee={b.status === 'Pending' && b.locationFee === 0}
          />
        </div>
      )}
      {agreement && <Agreement booking={b} close={() => setAgreement(false)} />}
      {receipt && <Receipt booking={b} onClose={() => setReceipt(false)} />}
    </article>
  )
}
export function LoadError({ error, reload }) {
  return (
    <div role="alert" className="error">
      {error}{' '}
      <button className="accent" onClick={reload}>
        Retry
      </button>
    </div>
  )
}
export function MyBookings({ refresh, transport }) {
  const { bookings, error, reload } = useBookings(false, refresh, transport)
  const { state } = useLocation()
  const [show, setShow] = useState(Boolean(state?.created))
  return (
    <div className="wrap page">
      <div className="title-row">
        <h1>My Bookings</h1>
        <BookButton />
      </div>
      {show && bookings?.some((b) => b.reference === state.created) && (
        <div className="success">
          <CircleCheck />
          <span>
            Booking submitted. Your reference is <b>{state.created}</b>.
          </span>
          <button aria-label="Dismiss" onClick={() => setShow(false)}>
            <X />
          </button>
        </div>
      )}
      {error && <LoadError error={error} reload={reload} />}
      {!bookings && !error && <p>Loading bookings…</p>}
      {bookings?.length === 0 && (
        <div className="glass panel empty">
          <CalendarCheck />
          <h2>No bookings yet</h2>
          <p>Choose a service to make your first booking.</p>
          <BookButton to="/services">Explore services</BookButton>
        </div>
      )}
      <div className="booking-list">
        {bookings?.map((b) => (
          <BookingCard key={b.reference} booking={b} />
        ))}
      </div>
    </div>
  )
}
