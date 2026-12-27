import 'dotenv/config'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { handle } from './handler.js'
import { connectLegacy } from './legacy.js'
const env = process.env
const problemTable = `
CREATE TABLE public.edu_problems(
  id text PRIMARY KEY, at timestamptz NOT NULL, kind text, person text, role text, page text,
  action text, message text, detail text, status integer, browser text);
CREATE INDEX edu_problems_at ON public.edu_problems(at);
ALTER TABLE public.edu_problems ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edu_problems FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.edu_problems FROM PUBLIC;
DO $$ DECLARE r text; BEGIN
  FOR r IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
    EXECUTE 'REVOKE ALL ON public.edu_problems FROM ' || quote_ident(r);
  END LOOP;
END $$;
CREATE POLICY app_problems ON public.edu_problems FOR ALL
  USING(current_setting('edu.server',true)='trusted')
  WITH CHECK(current_setting('edu.server',true)='trusted');`
export async function postgres(local) {
  let pool, embedded
  if (local) {
    const { PGlite } = await import('@electric-sql/pglite')
    embedded = new PGlite(local)
    await embedded.exec(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'))
  } else {
    const { Pool } = await import('pg')
    // Supabase signs its own certificates, so traffic is encrypted without checking the issuer.
    const supabase =
      /\.supabase\.(com|co)[:/]/.test(env.DATABASE_URL) && !/sslmode=/.test(env.DATABASE_URL)
    pool = new Pool({
      connectionString: env.DATABASE_URL,
      max: 4,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      ...(supabase ? { ssl: { rejectUnauthorized: false } } : {}),
    })
    // Idle connections may be closed by the server. The next request opens a new one.
    pool.on('error', (e) => console.error('Database connection closed: ' + e.message))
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
      await c.query('ROLLBACK').catch(() => {})
      throw e
    } finally {
      c.release()
    }
  }
  // Problems have their own table, so writing them never delays or blocks other saves.
  let table
  const problems = async () => {
    table ??= tx(async (c) => {
      const run = async (sql) => (embedded ? c.exec(sql) : c.query(sql))
      if ((await c.query("SELECT to_regclass('public.edu_problems') AS t")).rows[0].t) return
      await run(problemTable)
    })
    try {
      await table
    } catch (e) {
      table = null
      throw e
    }
  }
  return {
    problems: {
      add: async (row) => {
        await problems()
        await tx(async (c) => {
          await c.query(
            'INSERT INTO public.edu_problems (id,at,kind,person,role,page,action,message,detail,status,browser) VALUES ($1,now(),$2,$3,$4,$5,$6,$7,$8,$9,$10)',
            [
              row.id,
              row.kind,
              row.person,
              row.role,
              row.page,
              row.action,
              row.message,
              row.detail,
              row.status,
              row.browser,
            ],
          )
          // Old entries are removed now and then.
          if (Math.random() < 0.02)
            await c.query("DELETE FROM public.edu_problems WHERE at < now() - interval '60 days'")
        })
      },
      list: async () => {
        await problems()
        return tx(
          async (c) =>
            (await c.query('SELECT * FROM public.edu_problems ORDER BY at DESC LIMIT 1000')).rows,
        )
      },
    },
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
// Private S3-compatible storage, such as Supabase Storage.
export async function storage(bucket) {
  const {
    S3Client,
    GetObjectCommand,
    PutObjectCommand,
    DeleteObjectCommand,
    HeadBucketCommand,
    CreateBucketCommand,
  } = await import('@aws-sdk/client-s3')
  const s3 = new S3Client({
    region: env.AWS_REGION || 'auto',
    endpoint: env.S3_ENDPOINT || undefined,
    forcePathStyle: !!env.S3_ENDPOINT,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })
  const obj = (k) => ({ Bucket: bucket, Key: 'edu/' + k })
  return {
    get: async (k) => (await s3.send(new GetObjectCommand(obj(k)))).Body.transformToByteArray(),
    put: (k, b) => s3.send(new PutObjectCommand({ ...obj(k), Body: b })),
    del: (k) => s3.send(new DeleteObjectCommand(obj(k))),
    async create() {
      try {
        await s3.send(new HeadBucketCommand({ Bucket: bucket }))
      } catch (e) {
        if (e.$metadata?.httpStatusCode !== 404) throw e
        await s3.send(new CreateBucketCommand({ Bucket: bucket }))
      }
    },
  }
}
async function setup() {
  const demo = env.DEMO_MODE === 'true' || (!env.DATABASE_URL && env.DEMO_MODE !== 'false')
  // Real data is saved online only. The local database is just for the demo.
  if (!env.DATABASE_URL && (!demo || env.VERCEL))
    throw Error('DATABASE_URL is empty in .env. Add your Supabase connection string and restart.')
  if (!env.DATABASE_URL) await mkdir('.local', { recursive: true })
  const io = await postgres(env.DATABASE_URL ? null : '.local/postgres')
  io.demo = demo
  const legacyKey = env.LEGACY_SUPABASE_SECRET || env.LEGACY_SUPABASE_KEY
  if (!demo && env.LEGACY_SUPABASE_URL && legacyKey)
    io.legacy = connectLegacy(env.LEGACY_SUPABASE_URL, legacyKey)
  io.secure = !!env.VERCEL || env.APP_URL?.startsWith('https://')
  // Links in emails always use this address, never one sent by the visitor.
  const host = env.VERCEL_PROJECT_PRODUCTION_URL || env.VERCEL_URL
  io.origin = (env.APP_URL || (host ? 'https://' + host : 'http://localhost:5173')).replace(/\/+$/, '')
  io.admin = {
    username: env.ADMIN_USERNAME?.trim().toLowerCase(),
    email: env.ADMIN_EMAIL,
    password: env.ADMIN_PASSWORD,
    name: env.ADMIN_NAME,
  }
  if (env.S3_BUCKET) {
    Object.assign(io, await storage(env.S3_BUCKET))
  } else {
    if (env.VERCEL) throw Error('Set S3_BUCKET before deploying.')
    await mkdir('.local/files', { recursive: true })
    io.get = async (k) => new Uint8Array(await readFile('.local/files/' + k))
    io.put = (k, b) => writeFile('.local/files/' + k, b)
  }
  if (!io.demo) io.send = await mailer(env)
  io.notify = env.MAIL_NOTICES === 'true'
  return io
}
// Sends email with SMTP. Gmail needs only SMTP_USER and an app password in SMTP_PASSWORD.
export async function mailer(env) {
  if (!env.SMTP_USER || !env.SMTP_PASSWORD) return
  const host = env.SMTP_HOST || 'smtp.gmail.com',
    port = +env.SMTP_PORT || 587
  const mail = (await import('nodemailer')).default.createTransport({
    host,
    port,
    secure: port === 465,
    requireTLS: true,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: {
      user: env.SMTP_USER.trim(),
      // Google shows app passwords with spaces.
      pass: host.endsWith('gmail.com') ? env.SMTP_PASSWORD.replace(/\s/g, '') : env.SMTP_PASSWORD,
    },
  })
  const from = env.MAIL_FROM || { name: 'NextGen Edu Connect', address: env.SMTP_USER.trim() }
  return (to, subject, text, html) => mail.sendMail({ from, to, subject, text, html })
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
