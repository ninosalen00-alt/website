import { RequestError } from './validation.js'

// These statements come exclusively from auth.js and store.js.
// Namespace tables so the booking site can share an existing D1 database.
export function openD1({ account, database, token, request = fetch }) {
  account = account?.trim()
  database = database?.trim()
  token = token?.trim()
  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' +
    encodeURIComponent(account || '') + '/d1/database/' + encodeURIComponent(database || '') + '/query'

  async function send(sql, params) {
    // The D1 HTTP query endpoint documents params as strings. Preserve SQL NULL
    // without putting any caller-supplied text into the statement.
    let index = 0
    const boundSql = sql.replace(/\?/g, () => params[index++] === null ? 'NULL' : '?')
    const boundParams = params.filter(value => value !== null).map(String)
    const response = await request(endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ sql: boundSql, params: boundParams }),
      signal: AbortSignal.timeout(15000),
    })
    const body = await response.json().catch(() => null)
    return { response, body }
  }

  let nextProbe = 0
  async function probe(sql) {
    try {
      const { response, body } = await send(sql, [])
      return response.ok && body?.success && body.result?.[0]?.success !== false ? 'OK' : 'failed'
    } catch {
      return 'unreachable'
    }
  }

  function prepare(statement) {
    const names = []
    const sql = statement.replace(/\b(users|sessions|limits|bookings)\b/g, 'riz_$1')
      .replace(/\$(\w+)/g, (_, name) => {
        names.push(name)
        return '?'
      })

    async function query(...values) {
      const params = (names.length ? names.map(name => values[0][name]) : values)
        .map(value => value instanceof Uint8Array ? Buffer.from(value).toString('base64') : value)
      const { response, body } = await send(sql, params)
      const result = body?.result?.[0]
      if (response.ok && body?.success && result && result.success !== false &&
          Array.isArray(result.results) && result.meta) return result

      const issue = body?.errors?.[0]
      const message = String(issue?.message || result?.error || '')
      const code = Number.isSafeInteger(issue?.code) ? issue.code : 'unknown'
      let reason = 'query or response format'
      if ([401, 403].includes(response.status) || /authenticat|permission|access denied/i.test(message)) reason = 'token or account access'
      else if (response.status === 404 || /database.*not found|could not route/i.test(message)) reason = 'account or database ID'
      else if (/no such table|no such column|has no column/i.test(message)) reason = 'missing table or column'
      else if (response.status === 429) reason = 'rate limit'
      // Log only diagnostic metadata. D1 error text may contain query values.
      const stage = sql.trim().split(/\s+/)[0] + ' ' + sql.match(/\briz_\w+/)?.[0]
      let read, write
      if (Date.now() >= nextProbe) {
        nextProbe = Date.now() + 60000
        ;[read, write] = await Promise.all([
          probe('SELECT 1 AS ok'),
          probe('UPDATE riz_limits SET attempts = attempts WHERE 1=0'),
        ])
      }
      console.error('RIZ_D1', { stage, read, write, status: response.status, code, reason, ray: response.headers.get('cf-ray') })
      throw new RequestError(503, 'D1 query failed. Check the RIZ_D1 entry in Vercel runtime logs.')
    }

    return {
      async run(...values) { return (await query(...values)).meta },
      async all(...values) { return (await query(...values)).results },
      async get(...values) {
        const row = (await query(...values)).results[0]
        if (row?.passwordHash) {
          row.passwordHash = Buffer.from(row.passwordHash, 'base64')
          row.salt = Buffer.from(row.salt, 'base64')
        }
        return row
      },
    }
  }
  function ready() {
    if (!account || !database || !token) throw new RequestError(503, 'Configure the D1 connection in Vercel.')
  }
  return { prepare, ready, close() {} }
}
