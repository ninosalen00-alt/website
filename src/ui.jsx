import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CalendarDays, Info, X, Play } from 'lucide-react'
import { business, priceNote, peso } from '../shared/catalog.js'

export function Facebook({ size = 20 }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M22.8 12a10.8 10.8 0 1 0-12.5 10.67v-7.55H7.56V12h2.74V9.62c0-2.7 1.6-4.19 4.07-4.19 1.19 0 2.43.22 2.43.22v2.67h-1.36c-1.34 0-1.75.84-1.75 1.7V12h2.98l-.47 3.12h-2.51v7.55A10.8 10.8 0 0 0 22.8 12Z" />
    </svg>
  )
}
export function Logo({ size = 54 }) {
  return <img className="logo" src={business.logo} width={size} height={size} alt={business.boothName} />
}
export function Notice() {
  return (
    <p className="price-note">
      <Info size={16} />
      {priceNote}
    </p>
  )
}
export function Prices({ price, fee, service, awaitingFee = false }) {
  return (
    <div className="prices">
      <dl>
        <div>
          <dt>{price == null ? 'Digital printing' : 'Package price'}</dt>
          <dd>{peso(price)}</dd>
        </div>
        <div>
          <dt>Location fee</dt>
          <dd>{awaitingFee ? 'Owner to confirm' : peso(fee)}</dd>
        </div>
        <div className="total">
          <dt>{service === 'Both' ? 'Booth total' : awaitingFee ? 'Estimated total' : 'Total'}</dt>
          <dd>{peso(price == null || fee == null ? null : price + fee)}</dd>
        </div>
      </dl>
      {service === 'Both' && (
        <p className="printing-note">Digital printing price to be confirmed separately.</p>
      )}
      <Notice />
    </div>
  )
}
export function BookButton({ to = '/book', children = 'Book Now', className = '' }) {
  return (
    <Link className={'button primary ' + className} to={to}>
      <CalendarDays size={19} />
      {children}
      <ArrowRight size={18} />
    </Link>
  )
}
export function Modal({ children, title, onClose, className = '' }) {
  const ref = useRef()
  useEffect(() => {
    const element = ref.current
    const old = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => {
      element.close()
      document.body.style.overflow = old
    }
  }, [])
  return (
    <dialog
      className={'popup ' + className}
      ref={ref}
      aria-label={title}
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === ref.current) onClose()
      }}
    >
      <div className="popup-content">
        <button className="icon-button close" aria-label="Close" onClick={onClose}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  )
}
export function Showcase({ onClose }) {
  const [failed, setFailed] = useState(false)
  return (
    <Modal title="Booth showcase" onClose={onClose} className="showcase">
      {failed ? (
        <div className="panel glass">
          The video is unavailable.{' '}
          <a className="accent" href={business.facebook}>
            Visit us on Facebook
          </a>
        </div>
      ) : (
        <video
          src="/booth-loop.mp4"
          aria-label="Guests enjoying a 360 video booth"
          controls
          autoPlay
          playsInline
          muted
          loop
          poster="/poster.jpg"
          onError={() => setFailed(true)}
        />
      )}
    </Modal>
  )
}
export function Background({ paused, onAvailability }) {
  const ref = useRef()
  const [reduced, setReduced] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(media.matches)
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  const fallback = reduced || failed
  useEffect(() => {
    onAvailability(!fallback)
  }, [fallback, onAvailability])
  useEffect(() => {
    const element = ref.current
    if (!element) return
    if (paused) element.pause()
    else {
      element.muted = true
      element.play().catch((error) => {
        if (error.name !== 'AbortError') setFailed(true)
      })
    }
  }, [paused, fallback])
  return (
    <>
      <div aria-hidden="true" className={'backdrop' + (fallback ? ' fallback' : '')}>
        {!fallback && (
          <video
            ref={ref}
            muted
            loop
            playsInline
            autoPlay
            poster="/poster.jpg"
            src="/booth-loop.mp4"
            onError={() => setFailed(true)}
          />
        )}
        <div className="orbs">
          <i />
          <i />
          <i />
        </div>
      </div>
    </>
  )
}
