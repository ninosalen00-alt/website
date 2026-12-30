import { argon2, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { accountInput, fields, RequestError } from './validation.js'

const derive = promisify(argon2)
const hour = 60 * 60 * 1000
const lifetime = { admin: 8 * hour, client: 24 * 7 * hour }
const validPin = (value) => typeof value === 'string' && /^\d{6}$/.test(value)
const hashPassword = (message, nonce) =>
  derive('argon2id', {
    message,
    nonce,
    parallelism: 1,
    memory: 19456,
    passes: 2,
    tagLength: 32,
  })

export function sessionState({ client, admin, poll }) {
  const user = client && {
    username: client.username,
    fullName: client.fullName,
    phone: client.phone,
  }
  return { user: user || null, admin: Boolean(admin), ...(poll ? { transport: 'poll' } : {}) }
}

export function requireClient(req, res, next) {
  if (!req.client) throw new RequestError(401, 'Sign in to view your bookings.')
  next()
}

export function requireAdmin(req, res, next) {
  if (!req.admin) throw new RequestError(401, 'Unlock the admin dashboard first.')
  next()
}

export function createAuth(db, pin, closeStreams) {
  const insertUser = db.prepare(`INSERT INTO users (username, "fullName", phone, salt, "passwordHash")
    VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`)
  const userIdByName = db.prepare('SELECT id FROM users WHERE username = ?')
  const credentials = db.prepare(
    'SELECT id, salt, "passwordHash" FROM users WHERE lower(username) = lower(?)',
  )
  const putSession = db.prepare(
    'INSERT INTO sessions (digest, role, "userId", "expiresAt") VALUES (?, ?, ?, ?)',
  )
  const revoke = db.prepare('DELETE FROM sessions WHERE digest = ?')
  const findSession = db.prepare(`
    SELECT s.*, u.username, u."fullName", u.phone FROM sessions s LEFT JOIN users u ON u.id = s."userId"
    WHERE s.digest = ? AND s.role = ? AND s."expiresAt" > ?`)
  const firstAttempt = db.prepare(`INSERT INTO limits (scope, attempts, "expiresAt")
    VALUES (?, 1, ?) ON CONFLICT (scope) DO NOTHING`)
  const countAttempt = db.prepare(`UPDATE limits SET
    attempts = CASE WHEN "expiresAt" <= $now THEN 1 ELSE attempts + 1 END,
    "expiresAt" = CASE WHEN "expiresAt" <= $now THEN $end ELSE "expiresAt" END
    WHERE scope = $scope AND ("expiresAt" <= $now OR attempts < $maximum)`)
  const clear = db.prepare('DELETE FROM limits WHERE scope = ?')
  const pruneSessions = db.prepare('DELETE FROM sessions WHERE "expiresAt" <= ?')
  const pruneLimits = db.prepare('DELETE FROM limits WHERE "expiresAt" <= ?')

  async function limit(scope, maximum, minutes) {
    const now = Date.now()
    const end = now + minutes * 60_000
    if ((await firstAttempt.run(scope, end)).changes) return
    if (!(await countAttempt.run({ scope, maximum, now, end })).changes) {
      throw new RequestError(429, 'Too many attempts. Please wait a few minutes and try again.')
    }
  }

  // Session cookies are high-entropy bearer tokens. Only their digests persist.
  // Changing or removing the PIN also invalidates existing admin sessions.
  function digest(role, token) {
    const hasher = role === 'admin' ? createHmac('sha256', pin) : createHash('sha256')
    return hasher.update(token).digest('hex')
  }

  function lookup(req, role) {
    if (role === 'admin' && !validPin(pin)) return null
    const key = `riz_${role}=`
    const cookie = req.headers.cookie?.split(/;\s*/).find((part) => part.startsWith(key))
    const token = cookie?.slice(key.length)
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null
    return findSession.get(digest(role, token), role, Date.now()) || null
  }

  function cookieOptions(req) {
    return {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure:
        req.secure || req.get('x-forwarded-proto') === 'https' || process.env.NODE_ENV === 'production',
    }
  }

  async function revokeCurrent(req, role) {
    const old = req[role]
    if (old) {
      await revoke.run(old.digest)
      closeStreams(old.digest)
      req[role] = null
    }
  }

  async function issue(req, res, role, userId = null) {
    const token = randomBytes(32).toString('base64url')
    const key = digest(role, token)
    await revokeCurrent(req, role)
    await putSession.run(key, role, userId, Date.now() + lifetime[role])
    req[role] = await findSession.get(key, role, Date.now())
    res.cookie(`riz_${role}`, token, { ...cookieOptions(req), maxAge: lifetime[role] })
    res.json(sessionState(req))
  }

  return {
    async identify(req, res, next) {
      const [client, admin] = await Promise.all([lookup(req, 'client'), lookup(req, 'admin')])
      req.client = client
      req.admin = admin
      next()
    },
    async prune() {
      await pruneSessions.run(Date.now())
      await pruneLimits.run(Date.now())
    },
    async signup(req, res) {
      const { username, fullName, phone, password } = accountInput(req.body, true)
      await limit(`signup:${req.visitorIp}`, 20, 10)
      const salt = randomBytes(16)
      const hash = await hashPassword(password, salt)
      const inserted = await insertUser.run(username, fullName, phone, salt, hash)
      if (!inserted.changes) throw new RequestError(409, 'That username is already taken.')
      const record = await userIdByName.get(username)
      await issue(req, res, 'client', record.id)
    },
    async signin(req, res) {
      const { username, password } = accountInput(req.body, false)
      const scope = `name:${username.toLowerCase()}`
      await limit(`signin:${req.visitorIp}`, 40, 10)
      await limit(scope, 10, 10)
      const account = await credentials.get(username)
      // Do the same password work for an unknown username.
      const hash = await hashPassword(password, account?.salt ?? randomBytes(16))
      if (!account || !timingSafeEqual(hash, account.passwordHash)) {
        throw new RequestError(401, 'Wrong username or password.')
      }
      await clear.run(scope)
      await issue(req, res, 'client', account.id)
    },
    async unlock(req, res) {
      fields(req.body, ['pin'])
      if (!validPin(pin)) throw new RequestError(503, 'Admin PIN has not been configured.')
      const scope = `pin:${req.visitorIp}`
      await limit(scope, 6, 10)
      await limit('admin', 30, 15)
      const input = req.body.pin
      if (!validPin(input) || !timingSafeEqual(Buffer.from(pin), Buffer.from(input))) {
        throw new RequestError(401, 'Incorrect PIN. Please try again.')
      }
      await clear.run(scope)
      await clear.run('admin')
      await issue(req, res, 'admin')
    },
    end(role) {
      return async (req, res) => {
        fields(req.body, [])
        await revokeCurrent(req, role)
        res.clearCookie(`riz_${role}`, cookieOptions(req))
        res.json(sessionState(req))
      }
    },
  }
}
