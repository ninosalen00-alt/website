import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomInt, randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from '../server/index.js'
import { testDatabase } from './pg.js'
import { today } from '../shared/catalog.js'

async function start(options) {
  const server = createServer({ serverless: true, ...options }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port
  return {
    url,
    stop: async () => {
      server.close()
      server.closeAllConnections()
      await once(server, 'close')
    },
  }
}

test('serverless mode refuses ephemeral storage without PostgreSQL', async (t) => {
  const server = await start({ databaseUrl: '' })
  t.after(server.stop)
  assert.equal((await fetch(server.url + '/api/session')).status, 503)
})

test('D1 REST adapter supports accounts and bookings across workers using a local SQLite fixture', async (t) => {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(readFileSync(new URL('../docs/d1-schema.sql', import.meta.url), 'utf8'))
  const d1 = {
    account: 'test-account', database: 'test-db', token: 'test-only',
    async request(url, init) {
      assert.equal(url, 'https://api.cloudflare.com/client/v4/accounts/test-account/d1/database/test-db/query')
      assert.equal(init.headers.Authorization, 'Bearer test-only')
      const { sql, params } = JSON.parse(init.body)
      assert.ok(params.every(value => typeof value === 'string'))
      assert.doesNotMatch(sql, /\bRETURNING\b/i)
      const results = sqlite.prepare(sql).all(...params)
      const meta = sqlite.prepare('SELECT changes() AS changes').get()
      return Response.json({ success: true, result: [{ success: true, results, meta }] })
    },
  }
  await verifySharedBookings(t, { d1 }, () => sqlite.close())
})

test('separate workers share durable accounts, owner sessions, bookings, alerts and locks', async (t) => {
  const { databaseUrl, stop } = await testDatabase()
  await verifySharedBookings(t, { databaseUrl }, stop)
})

async function verifySharedBookings(t, options, stop) {
  const pin = String(randomInt(1_000_000)).padStart(6, '0')
  const first = await start({ ...options, pin })
  const second = await start({ ...options, pin })
  t.after(async () => {
    await first.stop()
    await second.stop()
    await stop()
  })
  function visitor() {
    let cookie = ''
    return async function request(worker, path, body, status = 200, method) {
      const res = await fetch(worker.url + '/api/' + path, {
        method: method || (body ? 'POST' : 'GET'),
        headers: { cookie, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'manual',
      })
      const value = await res.json()
      assert.equal(res.status, status, path + ' ' + (value.error || ''))
      if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
      return value
    }
  }
  const client = visitor(),
    other = visitor(),
    admin = visitor()
  const sessions = await Promise.all([client(first, 'session'), admin(second, 'session')])
  assert.ok(sessions.every((s) => s.transport === 'poll' && !s.admin))
  const profile = {
    fullName: 'Test Client',
    username: 'pg_client',
    phone: '09000000000',
    password: randomBytes(20).toString('hex'),
  }
  await client(first, 'signup', profile)
  await other(second, 'signup', { ...profile, username: 'PG_CLIENT' }, 409)
  await other(second, 'signup', { ...profile, username: 'other' })
  assert.equal((await client(second, 'session')).user.username, profile.username)
  const details = {
    service: '360 Photo & Video Booth',
    packageId: 6,
    option: null,
    eventType: 'Debut',
    eventDate: today(),
    eventTime: '16:30',
    venue: 'Test Venue',
    phone: profile.phone,
    notes: 'Test',
  }
  await client(second, 'bookings', { ...details, locationFee: 100 }, 400)
  const { booking } = await client(second, 'bookings', details, 201)
  assert.equal(booking.total, 11999)
  assert.equal(booking.status, 'Pending')
  assert.equal(booking.fullName, profile.fullName)
  assert.equal((await other(first, 'bookings')).bookings.length, 0)
  await client(first, 'admin/bookings', undefined, 401)
  await admin(first, 'admin/unlock', { pin: String((Number(pin) + 1) % 1000000).padStart(6, '0') }, 401)
  await admin(first, 'admin/unlock', { pin })
  assert.equal((await admin(second, 'admin/bookings')).bookings[0].unread, true)
  await admin(second, 'admin/read', {})
  assert.equal((await admin(first, 'admin/bookings')).bookings[0].unread, false)
  const path = 'admin/bookings/' + booking.reference
  const review = { locationFee: 750, adminNote: 'Updated by owner', status: 'Confirmed' }
  await admin(first, path, { ...review, locationFee: 1.1 }, 400, 'PATCH')
  await admin(first, path, review, 200, 'PATCH')
  const [changed] = (await client(second, 'bookings')).bookings
  assert.deepEqual(changed, { ...booking, ...review, total: 12749, unread: false })
  await admin(first, 'admin/lock', {})
  await admin(second, 'admin/bookings', undefined, 401)
  await client(first, 'signout', {})
  await client(second, 'bookings', undefined, 401)
  await client(second, 'signin', { username: 'PG_CLIENT', password: profile.password })
  assert.equal((await client(first, 'bookings')).bookings[0].reference, booking.reference)
}
