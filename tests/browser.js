// Run after npm run build. Requires Playwright, Chromium and pdftotext.
// This starts an isolated HTTP server. No live database or secrets are used.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes, randomInt } from 'node:crypto'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { readFile, mkdir } from 'node:fs/promises'
import express from 'express'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { createServer } from '../server/index.js'
import { business, packages, peso, priceNote, today } from '../shared/catalog.js'

assert.ok(existsSync('dist/index.html'), 'Run npm run build first.')
const pin = String(randomInt(1_000_000)).padStart(6, '0')
let db, handler, server
if (process.argv.includes('--postgres')) {
  const { testDatabase } = await import('./pg.js')
  db = await testDatabase()
  process.env.DATABASE_URL = db.databaseUrl
  process.env.ADMIN_PIN = pin
  // Optionally test the actual function bundle and routes produced by vercel build --standalone.
  const output = process.env.TEST_VERCEL_OUTPUT
  const staticDir = resolve(output ? output + '/static' : 'dist')
  const routes = output && JSON.parse(await readFile(resolve(output, 'config.json'), 'utf8')).routes
  const entry = output
    ? pathToFileURL(resolve(output, 'functions/api/handler.func/api/handler.js')).href
    : '../api/handler.js'
  handler = (await import(entry)).default
  const router = express()
  router.use(express.static(staticDir))
  router.use((req, res, next) => {
    const dynamic = routes
      ? routes
          .find((rule) => rule.dest && new RegExp(rule.src).test(req.path))
          ?.dest.startsWith('/api/handler')
      : req.path.startsWith('/api/') || ['/book', '/my-bookings'].includes(req.path)
    if (dynamic) return handler(req, res, next)
    res.sendFile('index.html', { root: staticDir })
  })
  server = router.listen(0, '127.0.0.1')
} else {
  server = createServer({ dbPath: ':memory:', pin }).listen(0, '127.0.0.1')
}
await once(server, 'listening')
const baseURL = 'http://127.0.0.1:' + server.address().port
const password = randomBytes(16).toString('hex')
const username = 'qa_guest'
const venue = 'Test venue'
const note = 'Test review message'
let browser
const errors = []

async function phonePage() {
  const context = await browser.newContext({
    baseURL,
    isMobile: true,
    hasTouch: true,
    viewport: { width: 360, height: 800 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  context.setDefaultTimeout(18_000)
  const page = await context.newPage()
  page.on('pageerror', (e) => errors.push(e.message))
  return page
}

const button = (page, name) => page.getByRole('button', { name, exact: true })
const field = (page, name) => page.locator('[name=' + name + ']')
const submit = (page) => page.locator('form button[type=submit]').click()
const text = (page, value) => page.getByText(value, { exact: true }).first().waitFor()
const get = async (page, path) => (await page.request.get('/api/' + path)).json()

async function checkLinks(page, label) {
  const hiddenLinks = page.locator('a[href$="/admin"], a[href*="paracalepiso.wifi"]')
  assert.equal(await hiddenLinks.count(), 0, label + ' must omit admin and Piso WiFi links')
}

async function checkWidth(page, label) {
  await checkLinks(page, label)
  const { sizes, clipped } = await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.allSettled(
      document
        .getAnimations()
        .filter((animation) => animation.effect.getComputedTiming().endTime < 1000)
        .map((animation) => animation.finished),
    )
    const dialog = document.querySelector('dialog[open]')
    const controls = (dialog || document).querySelectorAll(
      'h1,h2,h3,p,a,button,input,select,textarea,dt,dd,.reference,.status',
    )
    const clipped = Array.from(controls)
      .filter((el) => {
        const { left, right, width } = el.getBoundingClientRect()
        return width > 1 && (left < -1 || right > window.innerWidth + 1)
      })
      .map((el) => el.tagName + '.' + el.className)
    const items = document.querySelectorAll('html, body, dialog[open]')
    return { sizes: [window.innerWidth, ...Array.from(items, (item) => item.scrollWidth)], clipped }
  })
  assert.equal(sizes[0], 360)
  assert.ok(
    sizes.every((width) => width <= 360),
    label + ' overflows at ' + sizes,
  )
  assert.deepEqual(clipped, [], label + ' clips ' + clipped.join(', '))
}

async function publicPages(page) {
  await page.goto('/')
  const welcome = page.getByRole('dialog', { name: 'Welcome' })
  await welcome.waitFor()
  await checkWidth(page, 'Welcome')
  await welcome.waitFor({ state: 'hidden', timeout: 5000 })
  await checkWidth(page, 'Home')
  const clip = page.locator('.backdrop video')
  await page.waitForFunction(() => document.querySelector('.backdrop video')?.currentTime > 0)
  assert.ok(
    await clip.evaluate((v) => v.muted && v.loop && v.playsInline && v.autoplay && v.poster && !v.paused),
  )
  await clip.evaluate((v) => {
    v.currentTime = v.duration - 0.25
  })
  await page.waitForFunction(() => document.querySelector('.backdrop video')?.currentTime < 2)
  await button(page, 'Pause background video').click()
  await page.waitForFunction(() => document.querySelector('.backdrop video')?.paused)
  await button(page, 'Play background video').click()
  await button(page, 'Watch Video').click()
  await page.waitForFunction(() => document.querySelector('dialog video')?.currentTime > 0)
  await checkWidth(page, 'Showcase')
  await button(page, 'Close').click()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.locator('.backdrop.fallback .orbs').waitFor()
  assert.equal(await clip.count(), 0)
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.route('**/booth-loop.mp4', (route) => route.abort())
  await page.reload()
  await page.locator('.backdrop.fallback .orbs').waitFor()
  assert.equal(await welcome.count(), 0)
  await page.unroute('**/booth-loop.mp4')
  console.log('Passed welcome, autoplay and looping, pause, reduced motion and failed video fallback')

  for (const path of ['/360-booth', '/services', '/book', '/my-bookings']) {
    await page.goto(path)
    await page.locator('main h1').first().waitFor()
    await checkWidth(page, path)
    if (path === '/360-booth') {
      assert.equal(await page.locator('.package-card').count(), packages.length)
      for (const item of packages) {
        const card = await page.locator('#package-' + item.id).textContent()
        for (const part of [
          item.name,
          peso(item.price),
          priceNote,
          ...item.inclusions,
          ...item.freebies,
        ]) {
          assert.ok(card.includes(part), 'Package ' + item.id + ' missing ' + part)
        }
        if (item.magneticPrice) assert.ok(card.includes(peso(item.magneticPrice)))
        if (item.extension) assert.ok(card.includes(peso(item.extension)))
      }
    } else if (path !== '/services') {
      const url = new URL(page.url())
      assert.equal(url.pathname, '/sign-in')
      assert.equal(url.searchParams.get('next'), path)
    }
  }
  assert.equal((await page.request.get('/api/bookings')).status(), 401)
  console.log('Passed booth catalog, services and signed-out route guards')
}

async function signup(page, name) {
  await page.goto('/sign-up')
  await field(page, 'fullName').waitFor()
  const enter = button(page, 'Enter')
  if (await enter.isVisible()) await enter.press('Enter')
  await field(page, 'fullName').fill('Test Customer')
  await field(page, 'phone').fill('09000000000')
  await field(page, 'username').fill(name)
  await field(page, 'password').fill(password)
  await checkWidth(page, 'Sign up')
  await submit(page)
}

async function accounts(page) {
  await signup(page, username)
  await page.waitForURL('**/my-bookings')
  await button(page, 'Menu').click()
  await checkWidth(page, 'Mobile navigation')
  await button(page, 'Sign Out').click()
  await page.waitForURL(baseURL + '/')
  assert.equal((await get(page, 'session')).user, null)
  await signup(page, username)
  await page.getByText(/already taken/i).waitFor()
  await page.goto('/sign-in')
  await field(page, 'username').fill(username)
  await field(page, 'password').fill(password + 'x')
  await submit(page)
  await page.getByText(/wrong username or password/i).waitFor()
  await field(page, 'password').fill(password)
  await submit(page)
  await page.waitForURL('**/my-bookings')
  assert.equal((await get(page, 'session')).user.username, username)
  const mobile = page.viewportSize()
  await page.setViewportSize({ width: 1360, height: 850 })
  await button(page, 'Account menu').click()
  await button(page, 'Sign Out').waitFor()
  await checkLinks(page, 'Desktop account menu')
  await button(page, 'Account menu').click()
  await page.setViewportSize(mobile)
  console.log('Passed registration, sign-out, duplicate username, wrong password and sign-in')
}

async function unlock(admin) {
  await admin.goto('/admin')
  await button(admin, 'Enter').press('Enter')
  const keypad = admin.locator('.keypad')
  await keypad.waitFor()
  await checkWidth(admin, 'PIN screen')
  async function enter(value) {
    for (const digit of value) await button(keypad, digit).click()
  }
  await enter(String((Number(pin) + 1) % 1_000_000).padStart(6, '0'))
  await admin.getByText(/incorrect pin/i).waitFor()
  assert.equal((await admin.request.get('/api/admin/bookings')).status(), 401)
  await enter(pin)
  await button(admin, 'Lock').waitFor()
  assert.equal((await get(admin, 'session')).admin, true)
  if (db) assert.equal((await get(admin, 'session')).transport, 'poll')
  assert.deepEqual(await get(admin, 'admin/bookings'), { bookings: [] })
  await counts(admin, [0, 0, 0, 0, 0])
  console.log('Passed keypad rejection and unlock with an ephemeral test PIN')
}

async function book(page) {
  await page.goto('/book')
  const pkg = field(page, 'packageId')
  const summary = page.locator('.summary')
  for (const item of packages) {
    await pkg.selectOption(String(item.id))
    assert.equal(await page.locator('input[type=file][multiple]').count(),1)
    await text(summary, peso(item.price))
    if (item.magneticPrice) {
      await page.locator('[name=option][value=Magnetic]').check()
      await text(summary, peso(item.magneticPrice))
    }
  }
  await field(page, 'service').selectOption('Digital Printing')
  await text(summary, 'To be confirmed')
  assert.equal(await pkg.count(), 0)
  assert.equal(await page.locator('input[type=file]').count(),0)
  await field(page, 'service').selectOption('360 Photo & Video Booth')
  await pkg.selectOption('3')
  await page.locator('[name=option][value=Magnetic]').check()
  await text(page, '₱16,998')
  await text(page, priceNote)
  assert.match(priceNote, /owner will tell you directly.*location fee/)
  await text(summary, 'Owner to confirm')
  await field(page, 'eventType').selectOption('Wedding')
  assert.equal(await field(page, 'eventDate').getAttribute('min'), today())
  await field(page, 'eventDate').fill('2000-01-01')
  assert.ok(await field(page, 'eventDate').evaluate((e) => e.validity.rangeUnderflow))
  await field(page, 'eventDate').fill(today())
  await field(page, 'eventTime').fill('15:30')
  await field(page,'boothStart').fill('16:45')
  await field(page, 'venue').fill(venue)
  await field(page, 'notes').fill('Test instructions')
  assert.equal(await field(page, 'phone').inputValue(), '09000000000')
  await checkWidth(page, 'Book Now')
  // Exercise the multipart UI without contacting an external bucket.
  const selected = [{name:'small.png',mimeType:'image/png',buffer:Buffer.alloc(32)},
    {name:'large.png',mimeType:'image/png',buffer:Buffer.alloc(9*1024*1024)}]
  await page.locator('input[type=file]').setInputFiles(selected)
  const bytes = []
  let finished = 0
  await page.route('**/api/photos/*/*', route => {
    const action = new URL(route.request().url()).pathname.split('/').pop()
    const json = action === 'part' ? {url:baseURL+'/test-photo-part'} :
      action === 'start' ? {id:'test',uploadId:'test'} : {ok:true}
    if(action === 'finish') finished++
    return route.fulfill({json})
  })
  await page.route('**/test-photo-part', route => {
    bytes.push(route.request().postDataBuffer().length)
    return route.fulfill({status:200,body:''})
  })
  await submit(page)
  await page.waitForURL('**/my-bookings')
  assert.deepEqual(bytes,[32,8*1024*1024,1024*1024])
  assert.equal(finished,2)
  const { bookings } = await get(page, 'bookings')
  assert.equal(bookings.length, 1)
  const result = bookings[0]
  assert.match(result.reference, /^RIZ-\d{4}-[A-Z0-9]{4}$/)
  assert.equal(result.status, 'Pending')
  assert.equal(result.total, 16998)
  await text(page, result.reference)
  await text(page.locator('.booking-card'), 'Pending')
  await text(page.locator('.booking-card'), 'Owner to confirm')
  await page.locator('.tracker [aria-current=step].Pending').waitFor()
  await checkWidth(page, 'My Bookings')
  console.log('Passed magnetic package selection, live price and Pending booking')
  return result.reference
}

function inspectPdf(buffer, ref) {
  const pdf = execFileSync('pdftotext', ['-', '-'], { input: buffer, encoding: 'utf8' })
  assert.equal(pdf.split('\f').length - 1, 1, 'Receipt must print on one page')
  for (const term of [
    ref,
    username,
    venue,
    'Confirmed',
    'Unli. 360 Video (Magnetic)',
    '₱16,998',
    '₱1,250',
    '₱18,248',
    business.name,
    business.owner,
    priceNote,
  ]) {
    assert.ok(pdf.replace(/\s+/g, ' ').includes(term), 'Missing receipt text: ' + term)
  }
  assert.doesNotMatch(pdf, /My Bookings|Sign Out|Save as PDF/)
}

async function receipt(page, ref) {
  await button(page,'Rental agreement').click()
  await page.locator('.contract').waitFor()
  await checkWidth(page,'Agreement')
  const agreement = execFileSync('pdftotext',['-','-'],{input:await page.pdf({format:'A4',path:process.env.AGREEMENT_SAMPLE_PATH}),encoding:'utf8'})
  for (const term of ['16:45','₱16,998','50% Down payment','Rizza Palmero','PNB']) assert.ok(agreement.includes(term),term)
  assert.equal(agreement.split('\f').length-1,1)
  await button(page,'Close agreement').click()
  await button(page, /receipt/i).click()
  await page.locator('.rz-receipt[open]').waitFor()
  await checkWidth(page, 'Receipt')
  for (const format of ['A4', 'Letter']) inspectPdf(await page.pdf({ format }), ref)
  const saved = page.waitForEvent('download')
  await button(page, 'Save as PDF').click()
  const file = await saved
  assert.equal(file.suggestedFilename(), ref + '.pdf')
  inspectPdf(await readFile(await file.path()), ref)
  await button(page, 'Close receipt').click()
  console.log('Passed one-page A4 and Letter print output and direct PDF download with correct amounts')
}

async function counts(admin, expected) {
  const cards = admin.locator('.counts b')
  await cards.first().waitFor()
  assert.deepEqual((await cards.allTextContents()).map(Number), expected)
}

async function review(admin, client, ref) {
  await admin.bringToFront()
  await button(admin, 'Mark all read').waitFor()
  await text(admin, ref)
  await counts(admin, [1, 1, 0, 0, 0])
  await checkWidth(admin, 'Admin dashboard')
  const upcoming = admin.locator('section[aria-labelledby=upcoming-title] button')
  await upcoming.waitFor()
  assert.match(await upcoming.innerText(), /Wedding/)
  assert.equal(await admin.locator('.dashboard-alerts .dashboard-feed button').count(), 1)
  if (process.argv.includes('--capture')) {
    await mkdir('test-results', { recursive: true })
    await admin.setViewportSize({ width: 360, height: 2400 })
    await admin.waitForTimeout(400)
    await admin.screenshot({ path: 'test-results/admin-mobile.png', fullPage: true })
    await admin.setViewportSize({ width: 1366, height: 1420 })
    await admin.waitForTimeout(500)
    await admin.screenshot({ path: 'test-results/admin-desktop.png', fullPage: true })
    await admin.setViewportSize({ width: 360, height: 800 })
  }
  await upcoming.click()
  assert.equal(await admin.evaluate(() => document.activeElement.id), ref)
  await button(admin, 'Mark all read').click()
  await button(admin, 'Mark all read').waitFor({ state: 'hidden' })
  assert.equal((await get(admin, 'admin/bookings')).bookings[0].unread, false)
  const filter = field(admin, 'filter')
  const search = field(admin, 'search')
  await filter.selectOption('Completed')
  await admin.locator('.booking-card').waitFor({ state: 'hidden' })
  await filter.selectOption('Total')
  for (const value of [username, ref, 'Test Customer']) {
    await search.fill('No match')
    await admin.locator('.booking-card').waitFor({ state: 'hidden' })
    await search.fill(value)
    await text(admin, ref)
  }
  await search.clear()
  const session = await client.evaluate(() => performance.timeOrigin)
  await field(admin, 'status').selectOption('Confirmed')
  await field(admin, 'locationFee').fill('1250')
  await field(admin, 'adminNote').fill(note)
  await submit(admin)
  await admin.locator('.status.Confirmed').waitFor()
  await admin.locator('.dashboard-state.Confirmed').waitFor()
  await counts(admin, [1, 0, 1, 0, 0])
  await client.bringToFront()
  await client.locator('.status.Confirmed').waitFor()
  await client.locator('.tracker [aria-current=step].Confirmed').waitFor()
  await text(client, note)
  await text(client, '₱1,250')
  assert.equal(await client.getByText('Owner to confirm', { exact: true }).count(), 0)
  await text(client, '₱18,248')
  assert.equal((await get(client, 'bookings')).bookings[0].status, 'Confirmed')
  assert.equal(await client.evaluate(() => performance.timeOrigin), session)
  await admin.bringToFront()
  await button(admin, 'Copy summary').click()
  await admin.waitForFunction(
    (value) => navigator.clipboard.readText().then((s) => s.includes(value)),
    ref,
  )
  const summary = await admin.evaluate(() => navigator.clipboard.readText())
  for (const item of [note, 'Confirmed', '₱18,248', priceNote]) assert.ok(summary.includes(item))
  await button(admin,'Rental agreement').click()
  await admin.locator('.contract').getByText(/₱16,998/).first().waitFor()
  await button(admin,'Close agreement').click()
  await button(admin, /receipt/i).click()
  await admin.locator('.rz-receipt').getByText('₱18,248').waitFor()
  await button(admin, 'Close receipt').click()
  await button(admin, 'Lock').click()
  await admin.locator('.keypad').waitFor()
  assert.equal((await admin.request.get('/api/admin/bookings')).status(), 401)
  console.log('Passed live admin alert, review, client updates, clipboard, admin receipt and Lock')
}

try {
  browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
  })
  const client = await phonePage()
  await publicPages(client)
  // Keep other tabs idle while exercising concurrent users on a shared CI host.
  await client.emulateMedia({ reducedMotion: 'reduce' })
  await accounts(client)
  const admin = await phonePage()
  await admin.emulateMedia({ reducedMotion: 'reduce' })
  await unlock(admin)
  const openTime = await admin.evaluate(() => performance.timeOrigin)
  const ref = await book(client)
  await review(admin, client, ref)
  assert.equal(await admin.evaluate(() => performance.timeOrigin), openTime)
  await client.bringToFront()
  await receipt(client, ref)
  const other = await phonePage()
  await other.emulateMedia({ reducedMotion: 'reduce' })
  await signup(other, 'qa_other')
  await other.waitForURL('**/my-bookings')
  await text(other, 'No bookings yet')
  assert.deepEqual(await get(other, 'bookings'), { bookings: [] })
  assert.ok(!(await other.locator('main').innerText()).includes(ref))
  assert.deepEqual(errors, [])
  console.log('Passed account isolation and 360px mobile viewport checks')
} finally {
  await browser?.close()
  server.close()
  server.closeAllConnections()
  await handler?.locals.close()
  await db?.stop()
}
