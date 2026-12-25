import { test } from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
test(
  'Hosted worker migration, authenticated record changes and upload round trip',
  { skip: !existsSync('dist/server/index.js') },
  async () => {
    const worker = (await import('../dist/server/index.js')).default
    const sqlite = new DatabaseSync(':memory:')
    for (let f of readdirSync('drizzle')
      .filter((f) => f.endsWith('.sql'))
      .sort())
      sqlite.exec(readFileSync('drizzle/' + f, 'utf8'))
    const files = new Map()
    const env = {
      DB: {
        prepare(q) {
          let a = []
          return {
            bind(...args) {
              a = args
              return this
            },
            run() {
              return { results: sqlite.prepare(q).all(...a) }
            },
          }
        },
        async batch(batch) {
          sqlite.exec('BEGIN')
          try {
            let r = batch.map((x) => x.run())
            sqlite.exec('COMMIT')
            return r
          } catch (e) {
            sqlite.exec('ROLLBACK')
            throw e
          }
        },
      },
      BUCKET: {
        put(k, b) {
          files.set(k, b)
        },
        get(k) {
          return new Response(files.get(k))
        },
      },
    }
    let cookie = ''
    const call = async (op, p) => {
      const response = await worker.fetch(
        new Request('https://demo.example/api?op=' + op, {
          method: 'POST',
          headers: { 'x-edu': '1', 'oai-authenticated-user-id': 'demo-owner', cookie },
          body: p instanceof Uint8Array ? p : JSON.stringify(p || {}),
        }),
        env,
      )
      if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0]
      assert.equal(response.status, 200, op)
      return op.startsWith('file') ? response.text() : response.json()
    }
    await call('login', { role: 'Admin', username: 'admin', password: 'Learn@2026!' })
    let f = await call('upload', { name: 'intro.txt', size: 3 })
    await call('chunk&id=' + f.key + '&part=0', new Uint8Array([65, 66, 67]))
    await call('lessons', {
      course: 'c1',
      title: 'Sample',
      module: 'Workshop',
      order: 21,
      attachment: f,
      download: true,
    })
    assert.equal(await call('file&id=' + f.key), 'ABC')
    const d = await call('state')
    assert.equal(d.lessons.length, 81)
    assert.equal(d.people.length, 28)
    sqlite.close()
  },
)
