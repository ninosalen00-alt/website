import { attachPhotos } from "./photos.js"
import { createServer as createHttpServer } from 'node:http'
import { resolve } from 'node:path'
import express from 'express'
import { openD1 } from './d1.js'
import { openPostgres } from './postgres.js'
import { createAuth, requireAdmin, requireClient, sessionState } from './auth.js'
import { bookingStore, openDatabase } from './store.js'
import { bookingInput, fields, RequestError, reviewInput } from './validation.js'

const project = resolve(import.meta.dirname, '..')
const dist = resolve(project, 'dist')

function secureHeaders(req, res, next) {
  res.set({
    'Content-Security-Policy': [
      "default-src 'self'",
      "connect-src 'self' https://*.r2.cloudflarestorage.com",
      "base-uri 'self'",
      "form-action 'self'",
      "object-src 'none'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "media-src 'self' blob:",
      "worker-src 'self' blob:",
      "frame-src 'self' blob:",
      "frame-ancestors 'self'",
    ].join('; '),
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cache-Control': 'private, no-store',
  })
  next()
}

function protectMutations(req, res, next) {
  if (!['GET', 'HEAD'].includes(req.method)) {
    // Disallow cross-site form posts. JSON requires a preflight outside the
    // app's own origin, and this server never grants cross-origin access.
    const site = req.get('sec-fetch-site')
    if (site && site !== 'same-origin') throw new RequestError(403, 'Use this site to send your request.')
    if (!req.is('application/json')) throw new RequestError(415, 'Use a JSON request.')
  }
  next()
}

export function createApp({
  serverless = false,
  databaseUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL,
  d1 = { account: process.env.CLOUDFLARE_ACCOUNT_ID, database: process.env.D1_DATABASE_ID, token: process.env.CLOUDFLARE_API_TOKEN },
  dbPath = process.env.DB_PATH || resolve(project, 'data/riz.sqlite'),
  pin = process.env.ADMIN_PIN,
} = {}) {
  const db = serverless && (d1.account || d1.database || d1.token)
    ? openD1(d1)
    : serverless ? openPostgres(databaseUrl) : openDatabase(dbPath)
  const bookings = bookingStore(db)
  const app = express()

  const streams = new Set()

  function expire(stream) {
    streams.delete(stream)
    stream.res.end('event: expired\ndata: {}\n\n')
  }

  const auth = createAuth(db, pin, (digest) => {
    for (const stream of streams) if (stream.digest === digest) expire(stream)
  })

  // Events contain no booking data. Recipients reload their own authorized
  // snapshot, including on reconnect, to recover from missed changes.
  function subscribe(role) {
    return (req, res) => {
      const { userId, digest, expiresAt } = req[role]
      const stream = { res, role, userId, digest, expiresAt }
      res.set({
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'private, no-store, no-transform',
        'X-Accel-Buffering': 'no',
      })
      streams.add(stream)
      res.on('close', () => streams.delete(stream))
      res.write('retry: 3000\ndata: {}\n\n')
    }
  }

  function publish(userId) {
    for (const stream of streams) {
      if (stream.expiresAt <= Date.now()) expire(stream)
      else if (stream.role === 'admin' || stream.userId === userId) stream.res.write('data: {}\n\n')
    }
  }

  const timer =
    !serverless &&
    setInterval(() => {
      auth.prune().catch(() => console.error('Could not prune expired sessions'))
      for (const stream of streams) {
        if (stream.expiresAt <= Date.now()) expire(stream)
        else stream.res.write(': keepalive\n\n')
      }
    }, 15000).unref()
  app.locals.close = () => {
    if (timer) clearInterval(timer)
    return db.close()
  }
  let nextPrune = 0

  app.disable('x-powered-by')
  app.use(secureHeaders)
  app.use(async (req, res, next) => {
    req.poll = serverless
    req.visitorIp = (serverless && process.env.VERCEL && req.get('x-vercel-forwarded-for')) || req.ip
    if (serverless) {
      await db.ready()
      if (Date.now() > nextPrune) {
        nextPrune = Date.now() + 600000
        await auth.prune()
      }
    }
    next()
  })
  app.use('/api', protectMutations, express.json({ limit: '24kb' }), auth.identify)
  attachPhotos(app, db)
  app.get('/api/session', (req, res) => res.json(sessionState(req)))
  app.post('/api/signup', auth.signup)
  app.post('/api/signin', auth.signin)
  app.post('/api/signout', auth.end('client'))
  app.post('/api/admin/unlock', auth.unlock)
  app.post('/api/admin/lock', auth.end('admin'))

  if (!serverless) app.get('/api/events', requireClient, subscribe('client'))
  app.get('/api/bookings', requireClient, async (req, res) => {
    res.json({ bookings: await bookings.listFor(req.client.userId) })
  })
  app.post('/api/bookings', requireClient, async (req, res) => {
    const { userId } = req.client
    const booking = await bookings.add(userId, bookingInput(req.body))
    publish(userId)
    res.status(201).json({ booking })
  })

  app.use('/api/admin', requireAdmin)
  if (!serverless) app.get('/api/admin/events', subscribe('admin'))
  app.get('/api/admin/bookings', async (req, res) => res.json({ bookings: await bookings.listAll() }))
  app.patch('/api/admin/bookings/:reference', async (req, res) => {
    const { userId, booking } = await bookings.update(req.params.reference, reviewInput(req.body))
    publish(userId)
    res.json({ booking })
  })
  app.post('/api/admin/read', async (req, res) => {
    fields(req.body, [])
    await bookings.markRead()
    publish()
    res.json({ ok: true })
  })
  app.use('/api', (req, res) => res.status(404).json({ error: 'Resource not found.' }))

  app.get(['/book', '/my-bookings'], auth.identify, (req, res, next) => {
    if (!req.client) return res.redirect('/sign-in?next=' + encodeURIComponent(req.originalUrl))
    next()
  })
  if (!serverless)
    app.use(
      express.static(dist, {
        index: false,
        setHeaders(res, path) {
          if (!path.endsWith('.html')) res.setHeader('Cache-Control', 'public, max-age=3600')
        },
      }),
    )
  app.get('/{*path}', (req, res) => {
    if (req.accepts('html') && !req.path.includes('.')) return res.sendFile('index.html', { root: dist })
    res.sendStatus(404)
  })

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error)
    if (error instanceof RequestError) return res.status(error.status).json({ error: error.message })
    if (error.status >= 400 && error.status < 500) {
      return res.status(error.status).json({ error: 'Invalid request.' })
    }
    // Do not log submitted bodies, database values, cookies or secrets.
    console.error('Server request failed', error.code || error.name)
    res.status(500).json({ error: 'Could not process your request. Please try again.' })
  })
  return app
}

export function createServer(options) {
  const app = createApp(options)
  const server = createHttpServer(app)
  server.on('close', app.locals.close)
  return server
}

if (import.meta.main) {
  const port = Number(process.env.PORT || 3000)
  createServer().listen(port, '0.0.0.0', () =>
    console.log(`Riz Digital Printing listening on port ${port}`),
  )
}
