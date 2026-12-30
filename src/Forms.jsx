import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowRight,
  ChevronDown,
  Eye,
  EyeOff,
  ReceiptText,
  CalendarDays,
  UserRound,
  ListChecks,
  Send,
} from 'lucide-react'
import { services, eventTypes, today, packages, peso } from '../shared/catalog.js'
import { Prices, Logo, Notice } from './ui.jsx'
import { ImagePicker, uploadPhotos } from './Photos.jsx'
import { includesSintra } from '../shared/catalog.js'
import { api } from './api.js'

function PhoneField({ value }) {
  return (
    <label>
      Phone number
      <input type="tel" name="phone" maxLength={30} required defaultValue={value} autoComplete="tel" />
    </label>
  )
}
export function Auth({ signup, session, updateSession }) {
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const location = useLocation()
  const target = new URLSearchParams(location.search).get('next')
  const next = /^\/(book|my-bookings)(\?[^#]*)?$/.test(target) ? target : '/my-bookings'
  if (session?.user) return <Navigate replace to={next} />
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    setError('')
    setBusy(true)
    try {
      updateSession(
        await api(signup ? 'signup' : 'signin', Object.fromEntries(new FormData(e.currentTarget))),
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="center-page wrap">
      <form className="auth glass panel form-stack" onSubmit={submit}>
        <Logo size={78} />
        <h1>{signup ? 'Create an account' : 'Sign In'}</h1>
        <p>
          {signup
            ? 'Book a service and track your requests.'
            : next.startsWith('/book')
              ? 'Sign in to continue your booking.'
              : 'Access your bookings and receipts.'}
        </p>
        {signup && (
          <>
            <label>
              Full name
              <input name="fullName" autoComplete="name" required maxLength={100} />
            </label>
            <PhoneField />
          </>
        )}
        <label>
          Username
          <input
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck="false"
            required
            maxLength={32}
          />
        </label>
        <label>
          Password
          <span className="password-field">
            <input
              name="password"
              type={visible ? 'text' : 'password'}
              autoComplete={signup ? 'new-password' : 'current-password'}
              required
              minLength={signup ? 8 : 1}
              maxLength={128}
            />
            <button
              type="button"
              onClick={() => setVisible(!visible)}
              aria-label={visible ? 'Hide password' : 'Show password'}
            >
              {visible ? <EyeOff /> : <Eye />}
            </button>
          </span>
          {signup && <small>Use at least 8 characters.</small>}
        </label>
        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}
        <button type="submit" disabled={busy} className="button primary">
          {busy ? 'Please wait…' : signup ? 'Sign Up' : 'Sign In'} <ArrowRight />
        </button>
        <p>
          {signup ? 'Already have an account?' : 'New here?'}{' '}
          <Link className="accent" to={(signup ? '/sign-in' : '/sign-up') + location.search}>
            {signup ? 'Sign In' : 'Sign Up'}
          </Link>
        </p>
      </form>
    </div>
  )
}

function packageLabel(pkg) {
  const regular = pkg.id + '. ' + pkg.name + (pkg.isNew ? ' (NEW)' : '') + ' — ' + peso(pkg.price)
  return pkg.magneticPrice ? regular + ' regular / ' + peso(pkg.magneticPrice) + ' magnetic' : regular
}

export function BookingForm({ user, refresh }) {
  const [files,setFiles] = useState([])
  const [progress,setProgress] = useState('')
  const [savedRef,setSavedRef] = useState('')
  const [params] = useSearchParams()
  const [service, setService] = useState(params.get('service') === 'printing' ? services[1] : services[0])
  const [pkgId, setPkgId] = useState(
    packages.find((pkg) => pkg.id === Number(params.get('package')))?.id ?? '',
  )
  const [option, setOption] = useState('Regular')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const printing = service === services[1]
  const pkg = printing ? null : packages.find((pkg) => pkg.id === pkgId)
  const price = pkg?.magneticPrice && option === 'Magnetic' ? pkg.magneticPrice : pkg?.price
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const values = Object.fromEntries(new FormData(e.currentTarget))
    values.packageId = printing ? null : pkgId
    values.option = pkg?.magneticPrice ? option : null
    setBusy(true)
    setError('')
    try {
      let reference = savedRef
      if (!reference) {
        const { booking } = await api('bookings', values)
        reference = booking.reference
        setSavedRef(reference)
      }
      if (includesSintra(pkg?.id)) {
        await uploadPhotos(reference, files, setProgress, f=>setFiles(prev=>prev.filter(item=>item!==f)))
      }
      navigate('/my-bookings', { state: { created: reference }, replace: true })
    } catch (e) {
      if (e.status === 401) refresh()
      setError(e.message)
      setBusy(false)
    }
  }
  return (
    <div className="page wrap">
      <h1>Book Now</h1>
      <form className="booking-layout" onSubmit={submit}>
        <fieldset disabled={busy || Boolean(savedRef)} className="form-stack" style={{border:0,padding:0,margin:0,minWidth:0}}>
          <div className="glass panel form-stack">
            <h2>
              <ListChecks />
              Select a service
            </h2>
            <label>
              Service type
              <select name="service" value={service} onChange={(e) => setService(e.target.value)}>
                {services.map((name) => (
                  <option key={name}>{name}</option>
                ))}
              </select>
            </label>
            {!printing && (
              <label>
                Booth package
                <span className="package-select">
                  <span aria-hidden="true">
                    {pkg ? packageLabel(pkg) : 'Choose a package'}
                    <ChevronDown size={18} />
                  </span>
                  <select
                    required
                    name="packageId"
                    value={pkgId}
                    onChange={(e) => {
                      setPkgId(Number(e.target.value))
                      setOption('Regular')
                    }}
                  >
                    <option value="" disabled>
                      Choose a package
                    </option>
                    {packages.map((p) => (
                      <option value={p.id} key={p.id}>
                        {packageLabel(p)}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
            )}
            {pkg?.magneticPrice && (
              <fieldset>
                <legend>Photo option</legend>
                <div className="option-row">
                  {['Regular', 'Magnetic'].map((name) => (
                    <label key={name}>
                      <input
                        name="option"
                        type="radio"
                        checked={option === name}
                        value={name}
                        onChange={() => setOption(name)}
                      />
                      {name} {peso(name === 'Regular' ? pkg.price : pkg.magneticPrice)}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            {!printing && (
              <div className="inline-fee">
                <Notice />
              </div>
            )}
            {service !== services[0] && (
              <p className="hint">
                Describe your printing request in the notes. The owner will confirm printing options and
                pricing.
              </p>
            )}
            {!printing && !pkg && (
              <Link to="/360-booth#packages" className="text-link">
                Compare packages <ArrowRight />
              </Link>
            )}
          </div>
          <div className="glass panel form-stack">
            <h2>
              <CalendarDays />
              Event details
            </h2>
            <div className="field-row">
              <label>
                Event type
                <select name="eventType" defaultValue="" required>
                  <option value="" disabled>
                    Choose an event
                  </option>
                  {eventTypes.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              </label>
              <PhoneField value={user.phone} />
            </div>
            <div className="field-row">
              <label>
                Event date
                <input name="eventDate" type="date" min={today()} required />
              </label>
              <label>
                Event time
                <input name="eventTime" type="time" required />
              </label>
            </div>
            {!printing && <label>Booth start time (optional if still arranging)
              <input name="boothStart" type="time" />
            </label>}
            <label>
              Venue / address
              <input name="venue" maxLength={200} required />
            </label>
            <label>
              Notes (optional)
              <textarea rows={4} name="notes" maxLength={1000} />
            </label>
          </div>
        </fieldset>
        <aside className="glass panel form-stack summary">
          {includesSintra(pkg?.id) && <ImagePicker files={files} setFiles={setFiles} disabled={busy}/>}
          {savedRef && <p role="status">Booking saved · {savedRef}. {busy ? progress : <Link to="/my-bookings">Continue to My Bookings</Link>}</p>}
          <h2>
            <ReceiptText />
            Booking summary
          </h2>
          <div className="person">
            <UserRound size={18} />
            <div>
              <b>{user.fullName}</b>
              <small>@{user.username}</small>
            </div>
          </div>
          <div aria-live="polite">
            <h3>
              {printing
                ? service
                : !pkg
                  ? 'Select a package to see the price'
                  : pkg.name + (pkg.magneticPrice ? ' · ' + option : '')}
            </h3>
            <Prices price={price} fee={0} service={service} awaitingFee />
          </div>
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          <button type="submit" disabled={busy} className="button primary">
            {busy ? 'Submitting…' : savedRef ? 'Continue with saved booking' : 'Submit Booking'}
            <Send />
          </button>
        </aside>
      </form>
    </div>
  )
}
