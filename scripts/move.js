// Copies this computer's LMS data to the database in DATABASE_URL. The local copy is left as it is.
import { existsSync } from 'node:fs'
import { postgres } from '../server/node.js'
const stop = (message) => {
  console.error('\nNot moved: ' + message + '\n')
  process.exit(1)
}
const reasons = {
  '42P01': 'the new tables are missing. Run server/supabase.sql in the Supabase SQL Editor first.',
  '28P01': 'the database password in DATABASE_URL is wrong.',
  ENOTFOUND: 'the server name in DATABASE_URL is wrong. Copy the Session pooler string again.',
  ERR_INVALID_URL: 'DATABASE_URL is not valid. Use a password with only letters and numbers.',
}
if (!process.env.DATABASE_URL)
  stop('DATABASE_URL is empty in the .env file. Paste it, then save the file.')
if (/\[YOUR-PASSWORD\]/i.test(process.env.DATABASE_URL))
  stop('replace [YOUR-PASSWORD] in DATABASE_URL with your database password.')
if (!existsSync('.local/live')) stop('there is no local data in .local/live.')
let online, local
try {
  online = await postgres()
  const target = await online.load()
  if (target.rows.length)
    stop('Supabase already holds ' + target.rows.length + ' LMS records, so nothing was replaced.')
  local = await postgres('.local/live')
  const { rows } = await local.load()
  // Sign-ins and password reset links are temporary, so they are not copied.
  const records = rows.filter((r) => !['tokens', 'resets', 'attempts'].includes(r.id.split(':')[0]))
  if (!records.length) stop('the local database is empty.')
  await online.commit(
    target.rev,
    records.map((r) => [r.id, r.data]),
    [],
  )
  const saved = new Map((await online.load()).rows.map((r) => [r.id, r.data]))
  if (!records.every((r) => saved.get(r.id) === r.data)) stop('the copied data did not match.')
  const count = (kind, role) =>
    records.filter((r) => r.id.startsWith(kind + ':') && (!role || JSON.parse(r.data).role === role))
      .length
  console.log(
    '\nMoved to Supabase and checked: ' +
      [
        count('colleges') + ' colleges',
        count('batches') + ' batches',
        count('courses') + ' courses',
        count('people', 'Tutor') + ' tutors',
        count('people', 'Student') + ' students',
      ].join(', ') +
      '.\nStart the app with: npm run dev\n',
  )
} catch (e) {
  stop(reasons[e.code] || e.message)
} finally {
  await local?.close()
  await online?.close()
}
