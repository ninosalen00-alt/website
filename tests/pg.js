import EmbeddedPostgres from 'embedded-postgres'
import { randomBytes } from 'node:crypto'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createServer } from 'node:net'
import { once } from 'node:events'

export async function testDatabase() {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const { port } = socket.address()
  socket.close()
  await once(socket, 'close')
  await mkdir('test-results', { recursive: true })
  const dir = await mkdtemp(resolve('test-results', 'db-'))
  const password = randomBytes(25).toString('hex')
  const db = new EmbeddedPostgres({
    databaseDir: dir,
    user: 'riz_test',
    password,
    port,
    authMethod: 'scram-sha-256',
    persistent: false,
    initdbFlags: ['--locale=C', '--encoding=UTF8'],
    postgresFlags: ['-h', '127.0.0.1', '-k', dir],
    onLog: () => {},
  })
  await db.initialise()
  await db.start()
  return {
    databaseUrl: 'postgresql://riz_test:' + password + '@127.0.0.1:' + port + '/postgres',
    stop: () => db.stop(),
  }
}
