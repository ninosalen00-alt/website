import { RequestError } from './validation.js'

// These statements come exclusively from auth.js and store.js.
// Namespace tables so the booking site can share an existing D1 database.
export function openD1({ account, database, token, request = fetch }) {
  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' +
    encodeURIComponent(account || '') + '/d1/database/' + encodeURIComponent(database || '') + '/query'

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
      const response = await request(endpoint, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sql, params }),
        signal: AbortSignal.timeout(15000),
      })
      const body = await response.json()
      if (!response.ok || !body.success || !body.result?.[0]?.success) {
        throw new RequestError(503, 'D1 query failed. Check database settings, token permissions and schema.')
      }
      return body.result[0]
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
