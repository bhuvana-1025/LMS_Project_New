import { postgres } from '../server/node.js'
import { readFile, writeFile } from 'node:fs/promises'
const [mode, path] = process.argv.slice(2)
if (!['save', 'restore'].includes(mode) || !path) throw Error('Pass save or restore, then a file path.')
const db = await postgres(
  process.env.DATABASE_URL
    ? null
    : process.env.DEMO_MODE === 'false'
      ? '.local/live'
      : '.local/postgres',
)
try {
  const { rows, rev } = await db.load()
  if (mode === 'save') {
    if (!rows.length) throw Error('No records found.')
    const selected = rows.filter((r) => !['tokens', 'resets', 'attempts'].includes(r.id.split(':')[0]))
    await writeFile(
      path,
      JSON.stringify({ version: 1, created: new Date().toISOString(), rows: selected }),
      { flag: 'wx', mode: 0o600 },
    )
    console.log('Saved ' + selected.length + ' records. Back up the matching private files separately.')
  } else {
    if (rows.length) throw Error('Restore into an empty, initialised database.')
    const data = JSON.parse(await readFile(path, 'utf8'))
    if (
      data.version !== 1 ||
      !Array.isArray(data.rows) ||
      !data.rows.some((r) => r.id === 'people:admin')
    )
      throw Error('Invalid backup.')
    const input = data.rows.map((r) => {
      JSON.parse(r.data)
      return [r.id, r.data]
    })
    await db.commit(rev, input, [])
    console.log('Restored ' + input.length + ' records.')
  }
} finally {
  await db.close()
}
