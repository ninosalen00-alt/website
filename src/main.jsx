import { useState, useEffect, useCallback, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Routes, Route, NavLink, Link, Navigate, useLocation } from 'react-router-dom'
import {
  Play,
  Pause,
  ArrowRight,
  UserRound,
  Phone,
  Menu,
  X,
  ChevronDown,
  LogOut,
  CalendarDays,
} from 'lucide-react'
import '@fontsource-variable/inter'
import '@fontsource-variable/plus-jakarta-sans'
import './styles.css'
import { api } from './api.js'
import { business } from '../shared/catalog.js'
import { Logo, Facebook, Background, Showcase } from './ui.jsx'
import { Home, Booth, Services } from './Public.jsx'
import { Auth, BookingForm } from './Forms.jsx'
import { MyBookings } from './Bookings.jsx'
import { Admin } from './Admin.jsx'

function Welcome({ dismiss }) {
  const button = useRef()
  useEffect(() => {
    button.current?.focus({ preventScroll: true })
    const timer = setTimeout(dismiss, 3000)
    return () => clearTimeout(timer)
  }, [dismiss])
  return (
    <div
      className="welcome"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome"
      onKeyDown={(e) => {
        if (e.key === 'Escape') dismiss()
      }}
    >
      <div className="welcome-card glass">
        <Logo size={218} />
        <h1>
          Say Riz 360 <span>Photo &amp; Videobooth</span>
        </h1>
        <button ref={button} className="button primary" onClick={dismiss}>
          Enter <ArrowRight size={19} />
        </button>
      </div>
    </div>
  )
}

const links = [
  ['/', 'Home'],
  ['/360-booth', '360 Booth'],
  ['/services', 'Services'],
  ['/book', 'Book Now'],
  ['/my-bookings', 'My Bookings'],
]
function Header({ user, signOut }) {
  const location = useLocation()
  const [menu, setMenu] = useState(null)
  const nav = useRef()
  const [error, setError] = useState('')
  useEffect(() => {
    setMenu(null)
  }, [location, user?.username])
  useEffect(() => {
    const close = (e) => {
      if (e.key === 'Escape' || (e.type === 'pointerdown' && !nav.current?.contains(e.target)))
        setMenu(null)
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close)
    }
  }, [])
  async function logout() {
    try {
      await signOut()
    } catch (e) {
      setError(e.message)
    }
  }
  const navLinks = links.map(([path, title]) => (
    <NavLink key={path} to={path} onClick={() => setMenu(null)}>
      {title}
    </NavLink>
  ))
  const auth = user ? (
    <>
      <div className="account-info">
        <strong>{user.fullName}</strong>
        <small>@{user.username}</small>
      </div>
      <Link to="/my-bookings">
        <CalendarDays size={17} /> My Bookings
      </Link>
      <button onClick={logout}>
        <LogOut size={17} /> Sign Out
      </button>
      {error && <span role="alert">{error}</span>}
    </>
  ) : (
    <Link to="/sign-in" className="button sign">
      <UserRound size={17} />
      Sign In
    </Link>
  )
  const toggle = (item) => () => setMenu((old) => (old === item ? null : item))
  return (
    <header className="topbar" ref={nav}>
      <div className="wrap nav-inner">
        <Link className="brand" to="/">
          <Logo />
          <span>{business.name}</span>
        </Link>
        <nav className="desktop-links">{navLinks}</nav>
        <div className="head-actions">
          <a
            className="icon-button call"
            href={business.tel}
            aria-label={'Call ' + business.phone}
            title={business.phone}
          >
            <Phone size={18} />
          </a>
          <a
            className="icon-button facebook"
            href={business.facebook}
            target="_blank"
            rel="noreferrer"
            aria-label="Facebook business page"
          >
            <Facebook />
          </a>
          <div className="user-nav">
            {user ? (
              <button
                className="button sign"
                aria-label="Account menu"
                onClick={toggle('account')}
                aria-expanded={menu === 'account'}
              >
                <UserRound size={17} />
                <span>{user.username}</span>
                <ChevronDown size={16} />
              </button>
            ) : (
              auth
            )}
            {menu === 'account' && user && <div className="dropdown glass">{auth}</div>}
          </div>
          <button
            className="icon-button hamburger"
            aria-label="Menu"
            aria-expanded={menu === 'mobile'}
            onClick={toggle('mobile')}
          >
            {menu === 'mobile' ? <X /> : <Menu />}
          </button>
        </div>
        {menu === 'mobile' && (
          <nav className="dropdown mobile-nav glass">
            {navLinks}
            <a href={business.facebook} target="_blank" rel="noreferrer">
              <Facebook /> Facebook
            </a>
            {user ? (
              <>
                <div className="account-info">@{user.username}</div>
                <button onClick={logout}>
                  <LogOut size={17} /> Sign Out
                </button>
                {error && <span role="alert">{error}</span>}
              </>
            ) : (
              auth
            )}
          </nav>
        )}
      </div>
    </header>
  )
}

function App() {
  const location = useLocation()
  const signingOut = useRef(false)
  const [session, setSession] = useState(null)
  const [offline, setOffline] = useState(false)
  const [showcase, setShowcase] = useState(false)
  const [paused, setPaused] = useState(false)
  const [hasVideo, setHasVideo] = useState(false)
  const [welcome, setWelcome] = useState(() => {
    try {
      return !sessionStorage.getItem('riz-entered')
    } catch {
      return true
    }
  })
  const dismiss = useCallback(() => {
    try {
      sessionStorage.setItem('riz-entered', '1')
    } catch {}
    setWelcome(false)
  }, [])
  const updateSession = useCallback((data) => {
    setOffline(false)
    setSession(data)
  }, [])
  const refresh = useCallback(async () => {
    try {
      const current = await api('session')
      if (!signingOut.current) updateSession(current)
    } catch {
      setOffline(true)
    }
  }, [updateSession])
  useEffect(() => {
    refresh()
    const onFocus = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onFocus)
    window.addEventListener('pageshow', onFocus)
    return () => {
      document.removeEventListener('visibilitychange', onFocus)
      window.removeEventListener('pageshow', onFocus)
    }
  }, [refresh])
  useEffect(() => {
    setShowcase(false)
    const target = location.hash && document.getElementById(location.hash.slice(1))
    if (target) target.scrollIntoView()
    else window.scrollTo(0, 0)
    const title = [...links, ['/admin', 'Admin'], ['/sign-in', 'Sign In'], ['/sign-up', 'Sign Up']].find(
      (item) => item[0] === location.pathname,
    )?.[1]
    document.title = (title && title !== 'Home' ? title : business.boothName) + ' | ' + business.name
  }, [location])
  async function signOut() {
    if (signingOut.current) return
    signingOut.current = true
    try {
      await api('signout', {})
      // Clear all private screen state and replace the previous protected history entry.
      window.location.replace('/')
    } catch (error) {
      signingOut.current = false
      refresh()
      throw error
    }
  }
  const user = session?.user
  const protect = (content) =>
    session === null ? (
      <div className="page wrap">
        {offline ? (
          <button className="button" onClick={refresh}>
            Retry connection
          </button>
        ) : (
          'Connecting…'
        )}
      </div>
    ) : user ? (
      content
    ) : (
      <Navigate to={'/sign-in?next=' + encodeURIComponent(location.pathname + location.search)} replace />
    )
  const play = () => setShowcase(true)
  return (
    <>
      <Background paused={paused || showcase} onAvailability={setHasVideo} />
      <div className="site" inert={welcome}>
        <Header user={user} signOut={signOut} />
        <main key={location.pathname}>
          <Routes>
            <Route path="/" element={<Home play={play} />} />
            <Route path="/360-booth" element={<Booth play={play} />} />
            <Route path="/services" element={<Services />} />
            {['/sign-in', '/sign-up'].map((path) => (
              <Route
                path={path}
                key={path}
                element={
                  <Auth signup={path === '/sign-up'} session={session} updateSession={updateSession} />
                }
              />
            ))}
            <Route
              path="/book"
              element={protect(<BookingForm key={user?.username} user={user} refresh={refresh} />)}
            />
            <Route
              path="/my-bookings"
              element={protect(
                <MyBookings key={user?.username} refresh={refresh} transport={session?.transport} />,
              )}
            />
            <Route
              path="/admin"
              element={<Admin session={session} refresh={refresh} updateSession={updateSession} />}
            />
            <Route
              path="*"
              element={
                <div className="page wrap">
                  <h1>Page not found</h1>
                  <Link to="/" className="button">
                    Return home
                  </Link>
                </div>
              }
            />
          </Routes>
        </main>
        <footer>
          <div className="wrap">
            <Link className="brand" to="/">
              <Logo size={40} />
              {business.name}
            </Link>
            <span>Paracale, Camarines Norte</span>
            <Link to="/#contact">Contact</Link>
            {hasVideo && (
              <button
                className="video-toggle"
                aria-label={paused ? 'Play background video' : 'Pause background video'}
                onClick={() => setPaused(!paused)}
              >
                {paused ? <Play size={15} /> : <Pause size={15} />} {paused ? 'Play' : 'Pause'} background
              </button>
            )}
          </div>
        </footer>
      </div>
      {welcome && <Welcome dismiss={dismiss} />}
      {showcase && <Showcase onClose={() => setShowcase(false)} />}
    </>
  )
}
createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
)
