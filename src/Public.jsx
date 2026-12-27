import { Link } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Camera,
  Check,
  CalendarDays,
  ClipboardCheck,
  Clock,
  Gift,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  Play,
  Printer,
  UserRound,
  Video,
  ScanLine,
} from 'lucide-react'
import { business, packages, peso } from '../shared/catalog.js'
import { BookButton, Notice, Facebook } from './ui.jsx'

const events = ['Weddings', 'Debuts', 'Birthdays', 'Corporate events', 'Fiestas', 'Graduations']
const printing = [
  'Tarpaulin',
  'Invitations',
  'Photo printing',
  'Stickers & labels',
  'ID photos',
  'Document printing',
]
function Contact() {
  const map = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(business.address)
  return (
    <section id="contact" className="section">
      <h2>Get in touch</h2>
      <div className="contact glass panel">
        <div>
          <h3>{business.name}</h3>
          <div className="contact-item">
            <UserRound />
            {business.owner}
          </div>
          <div className="contact-item">
            <MapPin />
            {business.address}
          </div>
          <div className="contact-item">
            <Clock />
            {business.hours}
          </div>
          <div className="contact-item">
            <Phone />
            <a href={business.tel}>{business.phone}</a>
          </div>
        </div>
        <div>
          <div className="actions">
            <a href={business.tel} className="button primary">
              <Phone />
              Call
            </a>
            <a href={business.sms} className="button">
              <MessageSquare />
              SMS
            </a>
            <a className="button" href={map} target="_blank" rel="noreferrer">
              <Navigation />
              Map
            </a>
          </div>
          <div className="social-links">
            {[
              [business.facebook, 'Facebook business page'],
              [business.facebookOwner, business.owner],
            ].map(([url, text]) => (
              <a key={url} href={url} target="_blank" rel="noreferrer">
                <Facebook />
                {text}
                <ArrowUpRight />
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function ServiceCards() {
  return (
    <div className="service-grid">
      {[
        {
          icon: Camera,
          title: '360 Photo & Video Booth',
          description: 'Photo and video booth rentals for your next event.',
          image: 'booth',
          to: '/360-booth',
          cta: 'Explore packages',
        },
        {
          icon: Printer,
          title: 'Digital Printing',
          description: 'Printing for celebrations, business and everyday needs.',
          image: 'printing',
          to: '/services#printing',
          cta: 'View services',
        },
      ].map(({ icon: Icon, title, description, image, to, cta }) => (
        <Link to={to} className={'service-card glass lift ' + image} key={title}>
          <img src={'/' + image + '.webp'} alt="" />
          <span className="service-icon">
            <Icon size={24} />
          </span>
          <h3>{title}</h3>
          <p>{description}</p>
          <span className="card-link">
            {cta} <ArrowRight size={16} />
          </span>
        </Link>
      ))}
    </div>
  )
}

function PackageCard({ pkg, preview }) {
  return (
    <article className="package-card glass lift" id={'package-' + pkg.id}>
      <div className="package-num">
        Package {String(pkg.id).padStart(2, '0')}
        {pkg.isNew && <span>New</span>}
      </div>
      <h3>{pkg.name}</h3>
      <div className="package-price">
        <span>{peso(pkg.price)}</span>
        {pkg.magneticPrice && ' regular'}
      </div>
      {pkg.magneticPrice && <div className="magnetic">{peso(pkg.magneticPrice)} magnetic</div>}
      {!preview && (
        <>
          <ul>
            {pkg.inclusions.map((item) => (
              <li key={item}>
                <Check />
                {item}
              </li>
            ))}
          </ul>
          <ul className="freebies">
            {pkg.freebies.map((item) => (
              <li key={item}>
                <Gift />
                {item}
              </li>
            ))}
          </ul>
          <p className="extension">
            Extension per hour <b>{pkg.extension ? peso(pkg.extension) : '—'}</b>
          </p>
        </>
      )}
      <Notice />
      <Link className="button" to={preview ? '/360-booth#package-' + pkg.id : '/book?package=' + pkg.id}>
        {preview ? 'View package' : 'Book this package'}
        <ArrowRight />
      </Link>
    </article>
  )
}

function Watch({ play }) {
  return (
    <button className="button watch" onClick={play}>
      <span>
        <Play size={14} fill="currentColor" />
      </span>
      Watch Video
    </button>
  )
}
export function Home({ play }) {
  const steps = [
    [ScanLine, 'Choose a service', 'Browse booth packages or select digital printing.'],
    [CalendarDays, 'Send a request', 'Sign in and share your event date, venue and contact details.'],
    [ClipboardCheck, 'Track your booking', 'Check My Bookings for the final price, status and receipt.'],
  ]
  return (
    <div className="home wrap">
      <section className="hero">
        <div className="hero-art">
          <img
            src="/hero.webp"
            alt="Illustration of friends posing on a 360 video booth"
            fetchPriority="high"
          />
        </div>
        <div className="hero-body">
          <p className="location">
            <MapPin size={16} /> Paracale, Camarines Norte
          </p>
          <h1>
            Say Riz <span>360</span>
            <small>Photo &amp; Videobooth</small>
          </h1>
          <p className="pitch">
            Capture every angle of your celebration with our 360° booth rentals and digital printing
            services.
          </p>
          <div className="actions">
            <BookButton />
            <Watch play={play} />
          </div>
        </div>
      </section>
      <section className="services-section">
        <h2>Our Services</h2>
        <ServiceCards />
      </section>
      <section className="section">
        <div className="title-row">
          <h2>Booth Packages</h2>
          <Link className="text-link" to="/360-booth#packages">
            See all 12 <ArrowRight />
          </Link>
        </div>
        <div className="package-grid">
          {packages.slice(0, 3).map((pkg) => (
            <PackageCard key={pkg.id} pkg={pkg} preview />
          ))}
        </div>
      </section>
      <section className="section">
        <h2>How booking works</h2>
        <div className="steps glass">
          {steps.map(([Icon, title, detail], i) => (
            <div key={title}>
              <div className="step-title">
                <Icon />
                <span>0{i + 1}</span>
              </div>
              <h3>{title}</h3>
              <p>{detail}</p>
            </div>
          ))}
        </div>
      </section>
      <Contact />
    </div>
  )
}

export function Booth({ play }) {
  return (
    <div className="page wrap">
      <section className="feature glass">
        <img src="/booth.webp" alt="Illustration of a 360 booth platform and ring light" />
        <div>
          <span className="eyebrow">
            <Video />
            Say Riz 360
          </span>
          <h1>360 Photo &amp; Video Booth</h1>
          <p>
            Step onto the platform and strike a pose as the camera moves around you. Choose a booth
            package for photos, video or both.
          </p>
          <div className="chips">
            {events.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
          <Watch play={play} />
        </div>
      </section>
      <section id="packages" className="section">
        <h2>All 12 packages</h2>
        <div className="package-grid">
          {packages.map((pkg) => (
            <PackageCard key={pkg.id} pkg={pkg} />
          ))}
        </div>
      </section>
      <Contact />
    </div>
  )
}

export function Services() {
  return (
    <div className="wrap page">
      <h1>Our Services</h1>
      <section className="feature glass">
        <img src="/booth.webp" alt="Illustration of a 360 booth platform and ring light" />
        <div>
          <span className="eyebrow">
            <Camera />
            Say Riz 360
          </span>
          <h2>360 Photo &amp; Video Booth rentals</h2>
          <p>Find a booth for your wedding, debut, birthday, corporate event, fiesta or graduation.</p>
          <div className="actions">
            <Link to="/360-booth" className="button primary">
              View all packages <ArrowRight />
            </Link>
            <BookButton className="subtle" />
          </div>
        </div>
      </section>
      <section id="printing" className="feature glass">
        <img src="/printing.webp" alt="Illustration of a large-format printer" />
        <div>
          <span className="eyebrow pink">
            <Printer />
            Riz Digital Printing
          </span>
          <h2>Digital Printing</h2>
          <p>Available items and prices are to be confirmed by the owner.</p>
          <div className="chips">
            {printing.map((name) => (
              <span key={name}>{name}</span>
            ))}
          </div>
          <div className="actions">
            <BookButton to="/book?service=printing" />
          </div>
        </div>
      </section>
      <Contact />
    </div>
  )
}
