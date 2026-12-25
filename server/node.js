import 'dotenv/config'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { handle } from './handler.js'
const env = process.env
export async function postgres(local) {
  let pool, embedded
  if (local) {
    const { PGlite } = await import('@electric-sql/pglite')
    embedded = new PGlite(local)
    await embedded.exec(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'))
  } else {
    const { Pool } = await import('pg')
    pool = new Pool({ connectionString: env.DATABASE_URL, max: 4 })
  }
  async function tx(fn) {
    if (embedded)
      return embedded.transaction(async (c) => {
        await c.query("SET LOCAL edu.server = 'trusted'")
        return fn(c)
      })
    let c = await pool.connect()
    try {
      await c.query('BEGIN ISOLATION LEVEL REPEATABLE READ')
      await c.query("SET LOCAL edu.server = 'trusted'")
      let r = await fn(c)
      await c.query('COMMIT')
      return r
    } catch (e) {
      await c.query('ROLLBACK')
      throw e
    } finally {
      c.release()
    }
  }
  return {
    load: () =>
      tx(async (c) => ({
        rev: (await c.query('SELECT COALESCE(MAX(rev),0) AS n FROM edu_revisions')).rows[0].n,
        rows: (
          await c.query(
            "SELECT id,data FROM edu_records ORDER BY (data::jsonb->>'created') NULLS LAST,id",
          )
        ).rows,
      })),
    commit: (rev, changes, deletes) =>
      tx(async (c) => {
        await c.query('INSERT INTO edu_revisions VALUES ($1)', [rev + 1])
        if (changes.length)
          await c.query(
            'INSERT INTO edu_records (id,data) SELECT * FROM unnest($1::text[], $2::text[]) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
            [changes.map((x) => x[0]), changes.map((x) => x[1])],
          )
        if (deletes.length) await c.query('DELETE FROM edu_records WHERE id=ANY($1::text[])', [deletes])
      }),
    close: () => (embedded ? embedded.close() : pool.end()),
  }
}
async function setup() {
  if (env.VERCEL && !env.DATABASE_URL) throw Error('Configure DATABASE_URL on Vercel.')
  if (!env.DATABASE_URL) await mkdir('.local', { recursive: true })
  const io = await postgres(env.DATABASE_URL ? null : '.local/postgres')
  io.demo = env.DEMO_MODE === 'true' || (!env.DATABASE_URL && env.DEMO_MODE !== 'false')
  io.secure = !!env.VERCEL || env.APP_URL?.startsWith('https://')
  io.origin = env.APP_URL
  io.admin = {
    username: env.ADMIN_USERNAME?.trim().toLowerCase(),
    email: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
    name: env.ADMIN_NAME,
  }
  if (env.S3_BUCKET) {
    const { S3Client, GetObjectCommand, PutObjectCommand } = await import('@aws-sdk/client-s3')
    const s3 = new S3Client({
      region: env.AWS_REGION || 'auto',
      endpoint: env.S3_ENDPOINT || undefined,
      forcePathStyle: !!env.S3_ENDPOINT,
    })
    const obj = (k) => ({ Bucket: env.S3_BUCKET, Key: 'edu/' + k })
    io.get = async (k) => (await s3.send(new GetObjectCommand(obj(k)))).Body.transformToByteArray()
    io.put = (k, b) => s3.send(new PutObjectCommand({ ...obj(k), Body: b }))
  } else {
    if (env.VERCEL) throw Error('Set S3_BUCKET before deploying.')
    await mkdir('.local/files', { recursive: true })
    io.get = async (k) => new Uint8Array(await readFile('.local/files/' + k))
    io.put = (k, b) => writeFile('.local/files/' + k, b)
  }
  if (env.SMTP_HOST && !io.demo) {
    const mail = (await import('nodemailer')).default.createTransport({
      host: env.SMTP_HOST,
      port: +env.SMTP_PORT || 587,
      secure: +env.SMTP_PORT === 465,
      requireTLS: true,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD },
    })
    io.send = (to, subject, text) => mail.sendMail({ from: env.MAIL_FROM, to, subject, text })
  }
  return io
}
let ready
export default async function endpoint(req, res) {
  try {
    const io = await (ready ??= setup())
    const url = new URL(req.url, 'http://localhost')
    const body = ['GET', 'HEAD'].includes(req.method)
      ? undefined
      : req.body != null
        ? Buffer.isBuffer(req.body) || typeof req.body === 'string'
          ? req.body
          : JSON.stringify(req.body)
        : Readable.toWeb(req)
    const response = await handle(
      new Request(url, { headers: req.headers, method: req.method, body, duplex: 'half' }),
      io,
    )
    res.writeHead(response.status, Object.fromEntries(response.headers))
    await pipeline(Readable.fromWeb(response.body), res)
  } catch (e) {
    console.error(e.message)
    if (!res.headersSent) res.writeHead(500)
    res.end('{"error":"Check the database and storage configuration."}')
  }
}
