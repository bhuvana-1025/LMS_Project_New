import { handle } from './handler.js'
import html from '../dist/client/index.html'
export default {
  async fetch(req, env) {
    const url = new URL(req.url)
    if (url.pathname !== '/api' && url.pathname !== '/api/') {
      if (url.pathname === '/' || url.pathname === '/index.html')
        return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8' } })
      return env.ASSETS ? env.ASSETS.fetch(req) : new Response('Missing file', { status: 404 })
    }
    const db = env.DB,
      sql = (s, ...args) => (args.length ? db.prepare(s).bind(...args) : db.prepare(s))
    return handle(req, {
      demo: true,
      identity: req.headers.get('oai-authenticated-user-id'),
      secure: true,
      async load() {
        let [rev, rows] = await db.batch([
          sql('SELECT COALESCE(MAX(rev),0) AS n FROM edu_revisions'),
          sql('SELECT * FROM edu_records ORDER BY rowid'),
        ])
        return { rev: rev.results[0].n, rows: rows.results }
      },
      async commit(rev, changes, deletes) {
        let jobs = [sql('INSERT INTO edu_revisions VALUES (?)', rev + 1)]
        for (let i = 0; i < changes.length; i += 20) {
          const part = changes.slice(i, i + 20)
          jobs.push(
            sql(
              'INSERT INTO edu_records (id,data) VALUES ' +
                part.map(() => '(?,?)').join(',') +
                ' ON CONFLICT(id) DO UPDATE SET data=excluded.data',
              ...part.flat(),
            ),
          )
        }
        for (const id of deletes) jobs.push(sql('DELETE FROM edu_records WHERE id=?', id))
        await db.batch(jobs)
      },
      put: (k, b) => env.BUCKET.put(k, b),
      async get(k) {
        return new Uint8Array(await (await env.BUCKET.get(k)).arrayBuffer())
      },
    })
  },
}
