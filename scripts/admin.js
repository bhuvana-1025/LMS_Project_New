// Sets the administrator's password and makes this LMS independent of the old one.
import { readFile, writeFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { Writable } from 'node:stream'
import { postgres } from '../server/node.js'
import { hashPassword } from '../server/handler.js'
const stop = (message) => {
  console.error('\nNothing was changed: ' + message + '\n')
  process.exit(1)
}
if (!process.env.DATABASE_URL) stop('DATABASE_URL is empty in the .env file.')
const quiet = new Writable({ write: (chunk, encoding, done) => done() })
const input = createInterface({ input: process.stdin, output: quiet, terminal: process.stdin.isTTY })
const lines = input[Symbol.asyncIterator]()
async function ask(label) {
  process.stdout.write(label)
  const { value } = await lines.next()
  process.stdout.write('\n')
  return value || ''
}
let db
try {
  db = await postgres()
  const { rev, rows } = await db.load()
  const people = rows.filter((r) => r.id.startsWith('people:')).map((r) => JSON.parse(r.data))
  const admin = people.find((p) => p.role === 'Admin' && p.active)
  if (!admin) stop('no administrator was found. Log in as Admin once, then run this again.')
  console.log('\nNew password for "' + admin.username + '" (10 or more characters, hidden as you type)')
  const password = await ask('Password: ')
  if (password.length < 10 || password.length > 128) stop('use a password of 10 to 128 characters.')
  if ((await ask('Type it again: ')) !== password) stop('the two passwords do not match.')
  const changes = []
  for (const p of people) {
    const before = JSON.stringify(p)
    for (const k of ['legacy', 'mirror', 'seen', 'account', 'listed']) delete p[k]
    if (p.id === admin.id) p.password = await hashPassword(password)
    if (JSON.stringify(p) !== before) changes.push(['people:' + p.id, JSON.stringify(p)])
  }
  await db.commit(
    rev,
    changes,
    rows.filter((r) => r.id.startsWith('tokens:')).map((r) => r.id),
  )
  const env = await readFile('.env', 'utf8')
  await writeFile('.env', env.replace(/^LEGACY_SUPABASE_/gm, '# LEGACY_SUPABASE_'))
  const waiting = people.filter((p) => !p.password).map((p) => p.name)
  console.log('\nDone. The new LMS no longer uses the old one. Start it with: npm run dev')
  if (waiting.length) console.log('These people need a new password from Edit: ' + waiting.join(', '))
  console.log()
} catch (e) {
  stop(e.code === '23505' ? 'the app was saving. Stop it with Ctrl + C and try again.' : e.message)
} finally {
  input.close()
  await db?.close()
}
