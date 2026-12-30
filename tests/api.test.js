import assert from 'node:assert/strict'
import { randomBytes, randomInt } from 'node:crypto'
import { once } from 'node:events'
import { test } from 'node:test'
import { createServer } from '../server/index.js'
import { today } from '../shared/catalog.js'

const hour = 60 * 60 * 1000
const randomPin = () => String(randomInt(1_000_000)).padStart(6, '0')
const differentPin = pin => String((Number(pin) + 1) % 1_000_000).padStart(6, '0')
const account = username => ({
  username, fullName: 'Test Client', phone: '09000000000', password: randomBytes(24).toString('hex')
})
const example = () => ({
  service: '360 Photo & Video Booth', packageId: 3, option: 'Magnetic',
  eventType: 'Wedding', eventDate: today(), eventTime: '14:30', venue: 'Test Venue',
  phone: '09000000001', notes: 'Test instructions'
})
const review = { status: 'Confirmed', locationFee: 350, adminNote: 'Test note' }

// Exercise a real HTTP listener with an isolated, ephemeral database and PIN.
// Each visitor gets its own cookie jar, including both auth roles if applicable.
async function fixture(t, pin = randomPin()) {
  const server = createServer({ dbPath: ':memory:', pin }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    server.closeAllConnections()
  })
  const base = 'http://127.0.0.1:' + server.address().port
  function visitor() {
    const jar = new Map()
    const cookies = () => [...jar.values()].join('; ')
    function send(path, method = 'GET', data, headers = {}) {
      return fetch(base + path, {
        method, redirect: 'manual',
        headers: { 'Content-Type': 'application/json', cookie: cookies(), ...headers },
        body: data === undefined ? undefined : JSON.stringify(data),
        signal: AbortSignal.timeout(6000)
      })
    }
    async function request(path, method, body, status = 200) {
      const response = await send('/api' + path, method, body)
      const result = await response.json()
      assert.equal(response.status, status, method + ' ' + path + ' ' + (result.error || ''))
      if (status >= 400) assert.equal(typeof result.error, 'string')
      for (const header of response.headers.getSetCookie()) {
        const cookie = header.split(';')[0]
        jar.set(cookie.split('=')[0], cookie)
      }
      return result
    }
    return {
      send, cookies,
      get: (path, status) => request(path, 'GET', undefined, status),
      post: (path, data, status) => request(path, 'POST', data, status),
      patch: (path, data, status) => request(path, 'PATCH', data, status),
      async events(path) {
        const response = await send('/api' + path)
        assert.equal(response.status, 200)
        assert.match(response.headers.get('Content-Type'), /text\/event-stream/)
        const stream = response.body.pipeThrough(new TextDecoderStream()).getReader()
        t.after(() => stream.cancel().catch(() => {}))
        const next = async pattern => {
          const { value } = await stream.read()
          assert.match(value, pattern || /data: \{\}/)
        }
        await next() // initial synchronization
        return next
      }
    }
  }
  return { visitor, pin }
}

test('signup, duplicate username, case-insensitive sign-in, wrong passwords and revoked cookies', async t => {
  const { visitor } = await fixture(t)
  const user = visitor()
  const profile = account('Customer')
  const { password, ...publicProfile } = profile
  assert.deepEqual(await user.get('/session'), { user: null, admin: false })
  for (const invalid of [{ username: 'bad name' }, { password: ' ' }, { phone: 'invalid' }, { fullName: '' }]) {
    await user.post('/signup', { ...profile, ...invalid }, 400)
  }
  assert.deepEqual((await user.post('/signup', profile)).user, publicProfile)
  assert.match((await visitor().post('/signup', { ...profile, username: 'CUSTOMER' }, 409)).error, /taken/)
  const cookie = user.cookies()
  const expired = await user.events('/events')
  assert.equal((await user.post('/signout', {})).user, null)
  await expired(/event: expired/)
  assert.equal((await user.send('/api/bookings', 'GET', undefined, { cookie })).status, 401)
  assert.match((await user.post('/signin', { username: 'customer', password: password + 'x' }, 401)).error, /password/)
  const session = await user.post('/signin', { username: 'customer', password })
  assert.deepEqual(session.user, publicProfile)
  assert.notEqual(user.cookies(), cookie)
})

test('signed-out private routes and API reads, writes, cross-site submissions and live feeds are guarded', async t => {
  const { visitor } = await fixture(t)
  const guest = visitor()
  for (const path of ['/book', '/my-bookings', '/book?package=3']) {
    const response = await guest.send(path)
    assert.equal(response.status, 302)
    assert.equal(response.headers.get('location'), '/sign-in?next=' + encodeURIComponent(path))
  }
  for (const path of ['/bookings', '/events', '/admin/bookings', '/admin/events']) await guest.get(path, 401)
  await guest.post('/bookings', example(), 401)
  await guest.post('/admin/read', {}, 401)
  assert.equal((await guest.send('/api/signup', 'POST', {}, { 'Sec-Fetch-Site': 'cross-site' })).status, 403)
  assert.equal((await guest.send('/api/signup', 'POST', {}, { 'Content-Type': 'text/plain' })).status, 415)
})

test('server validates event, selection, date, contact, ownership and write permissions', async t => {
  const { visitor } = await fixture(t)
  const user = visitor()
  await user.post('/signup', account('owner'))
  for (const invalid of [
    { eventDate: '2000-01-01' }, { eventDate: '2099-02-29' }, { eventTime: '24:01' },
    { eventType: 'Unknown' }, { venue: ' ' }, { phone: 'abc' }, { notes: 'x'.repeat(1001) },
    { packageId: 13 }, { option: null }, { option: 'Other' }, { packageId: 1, option: 'Magnetic' },
    { service: 'Digital Printing' }, { service: 'Other' },
    { status: 'Confirmed' }, { locationFee: 1 }, { adminNote: '' }, { username: 'other' },
    { fullName: 'other' }, { userId: 2 }, { reference: 'test' }, { total: 1 }, { packagePrice: 1 }
  ]) await user.post('/bookings', { ...example(), ...invalid }, 400)
  assert.deepEqual(await user.get('/bookings'), { bookings: [] })
})

test('all twelve package prices and all options, booth and printing together, printing alone and newest first', async t => {
  const { visitor } = await fixture(t)
  const user = visitor()
  await user.post('/signup', account('catalog'))
  const expected = [
    [1, null, 4499], [2, null, 5999], [3, 'Regular', 14999], [3, 'Magnetic', 16998],
    [4, null, 14999], [5, null, 9999], [6, null, 11999], [7, null, 9999],
    [8, 'Regular', 6999], [8, 'Magnetic', 7999], [9, 'Regular', 6999], [9, 'Magnetic', 7999],
    [10, null, 14999], [11, null, 19999], [12, null, 24999]
  ]
  const refs = []
  for (const [packageId, option, price] of expected) {
    const { booking } = await user.post('/bookings', { ...example(), service: 'Both', packageId, option }, 201)
    assert.equal(booking.packagePrice, price)
    assert.equal(booking.total, price)
    assert.equal(booking.option, option)
    refs.unshift(booking.reference)
  }
  const { booking } = await user.post('/bookings', {
    ...example(), service: 'Digital Printing', packageId: null, option: null
  }, 201)
  assert.equal(booking.packagePrice, null)
  assert.equal(booking.packageName, null)
  assert.equal(booking.total, null)
  refs.unshift(booking.reference)
  assert.deepEqual((await user.get('/bookings')).bookings.map(b => b.reference), refs)
})

test('live admin alerts and review, client isolation, server totals, fee limits, read and lock', async t => {
  const { visitor, pin } = await fixture(t)
  const owner = visitor(), other = visitor(), admin = visitor()
  const signup = account('first')
  await owner.post('/signup', signup)
  await other.post('/signup', account('second'))
  await admin.post('/admin/unlock', { pin: differentPin(pin) }, 401)
  await admin.get('/admin/bookings', 401)
  assert.equal((await admin.post('/admin/unlock', { pin })).admin, true)
  const alert = await admin.events('/admin/events')
  const { booking } = await owner.post('/bookings', example(), 201)
  await alert()
  assert.match(booking.reference, /^RIZ-\d{4}-[A-Z0-9]{4}$/)
  assert.equal(booking.username, signup.username)
  assert.equal(booking.fullName, signup.fullName)
  assert.equal(booking.status, 'Pending')
  assert.equal(booking.adminNote, '')
  assert.equal(booking.locationFee, 0)
  assert.equal(booking.total, 16998)
  const path = '/admin/bookings/' + booking.reference
  assert.deepEqual((await owner.get('/bookings')).bookings, [booking])
  assert.deepEqual((await other.get('/bookings')).bookings, [])
  await other.get('/bookings/' + booking.reference, 404)
  await other.get('/admin/bookings', 401)
  await other.patch(path, review, 401)
  await owner.patch(path, review, 401)
  await owner.post('/admin/read', {}, 401)
  const snapshot = async () => (await admin.get('/admin/bookings')).bookings
  assert.deepEqual(await snapshot(), [booking])
  assert.equal(booking.unread, true)
  await admin.post('/admin/read', {})
  assert.equal((await snapshot())[0].unread, false)
  for (const fee of [-1, 0.5, '5', 1_000_001, null]) {
    await admin.patch(path, { ...review, locationFee: fee }, 400)
  }
  await admin.patch(path, { ...review, status: 'Other' }, 400)
  await admin.patch(path, { ...review, packagePrice: 1 }, 400)
  const update = await owner.events('/events')
  const { booking: changed } = await admin.patch(path, review)
  await update()
  assert.deepEqual(changed, { ...booking, ...review, total: 17348, unread: false })
  assert.deepEqual((await owner.get('/bookings')).bookings, [changed])
  assert.deepEqual((await other.get('/bookings')).bookings, [])
  for (const status of ['Completed', 'Cancelled', 'Pending']) {
    const { booking } = await admin.patch(path, { ...review, status, locationFee: 1_000_000 })
    assert.equal(booking.total, 1_016_998)
    assert.equal(booking.status, status)
  }
  const cookie = admin.cookies()
  assert.equal((await admin.post('/admin/lock', {})).admin, false)
  assert.equal((await admin.send('/api/admin/bookings', 'GET', undefined, { cookie })).status, 401)
  await admin.get('/admin/bookings', 401)
})

test('the PIN is required, throttled and never defaulted', async t => {
  const disabled = await fixture(t, '')
  await disabled.visitor().post('/admin/unlock', { pin: randomPin() }, 503)
  const { visitor, pin } = await fixture(t)
  const admin = visitor()
  for (let i = 0; i < 6; i++) await admin.post('/admin/unlock', { pin: differentPin(pin) }, 401)
  await admin.post('/admin/unlock', { pin }, 429)
})

test('admin authorization ends after eight hours, independently of a client session', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() })
  const { visitor, pin } = await fixture(t)
  const user = visitor()
  await user.post('/signup', account('timer'))
  await user.post('/admin/unlock', { pin })
  t.mock.timers.tick(8 * hour - 1)
  assert.equal((await user.get('/session')).admin, true)
  t.mock.timers.tick(1)
  const expired = await user.get('/session')
  assert.equal(expired.admin, false)
  assert.equal(expired.user.username, 'timer')
  await user.get('/admin/bookings', 401)
})

test('sintra photo routes scope private multipart uploads and downloads to the booking', async t => {
  const {S3Client} = await import('@aws-sdk/client-s3')
  const {visitor,pin} = await fixture(t)
  for (const [k,v] of Object.entries({R2_BUCKET:'test',R2_ACCESS_KEY_ID:'fixture',R2_SECRET_ACCESS_KEY:'fixture',CLOUDFLARE_ACCOUNT_ID:'fixture'})) {
    const old=process.env[k]; process.env[k]=v
    t.after(()=>{if(old === undefined) delete process.env[k]; else process.env[k]=old})
  }
  const objects=new Set()
  t.mock.method(S3Client.prototype,'send',async cmd=>{
    const {Key,Prefix}=cmd.input
    switch(cmd.constructor.name) {
      case 'CreateMultipartUploadCommand': return {UploadId:'sample'}
      case 'ListPartsCommand': return {Parts:[{ETag:'123',PartNumber:1}]}
      case 'CompleteMultipartUploadCommand': objects.add(Key); return {}
      case 'GetObjectCommand': return {Body:{transformToByteArray:async()=>Buffer.from('89504e470d0a1a0a','hex')}}
      case 'PutObjectCommand': objects.add(Key); return {}
      case 'ListObjectsV2Command': return {Contents:[...objects].filter(k=>k.startsWith(Prefix)).map(Key=>({Key}))}
      case 'HeadObjectCommand': assert.ok(objects.has(Key)); return {}
      default: assert.fail(cmd.constructor.name)
    }
  })
  const client=visitor(),other=visitor(),owner=visitor()
  await client.post('/signup',account('photos'))
  await other.post('/signup',account('otherphotos'))
  await owner.post('/admin/unlock',{pin})
  const {booking}=await client.post('/bookings',example(),201)
  const base='/photos/'+booking.reference+'/'
  await visitor().post(base+'list',{},401)
  await other.post(base+'start',{name:'a.png'},404)
  const handle=await client.post(base+'start',{name:'a.png'})
  const {url}=await client.post(base+'part',{...handle,part:1})
  assert.ok(url.includes('X-Amz-Signature='))
  await client.post(base+'finish',handle)
  assert.deepEqual((await owner.post(base+'list',{})).files,[handle.id])
  await other.post(base+'download',{id:handle.id},404)
  assert.ok((await owner.post(base+'download',{id:handle.id})).url.includes('X-Amz-Signature='))
  await client.post(base+'start',{name:'x.html'},400)
})
