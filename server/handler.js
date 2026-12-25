import { sample, empty, collections, demoLogins } from './seed.js'
import { check, valid, get, uid, scope, now } from './access.js'
import { mutate, expire, canRead } from './actions.js'
const enc = new TextEncoder()
const hex = (buffer) =>
  Array.from(new Uint8Array(buffer), (i) => i.toString(16).padStart(2, '0')).join('')
const digest = async (value) => hex(await crypto.subtle.digest('SHA-256', enc.encode(value)))
async function pb(password, salt, iterations) {
  let key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  return hex(
    await crypto.subtle.deriveBits(
      { name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(salt), iterations },
      key,
      256,
    ),
  )
}
async function verify(password, stored) {
  const [n, salt, expected] = stored.split(':')
  const result = await pb(password, salt, +n)
  return (
    expected.length === result.length &&
    [...expected].reduce((diff, c, i) => diff | (c.charCodeAt(0) ^ result.charCodeAt(i)), 0) === 0
  )
}
function json(value, status = 200, headers = {}) {
  return Response.json(value, {
    status,
    headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', ...headers },
  })
}
export const chunkSize = 3000000
const types = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  zip: 'application/zip',
  csv: 'text/csv',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain',
}
function snapshot(d) {
  return new Map(collections.flatMap((k) => d[k].map((r) => [k + ':' + r.id, JSON.stringify(r)])))
}
function unpack(rows) {
  let d = empty()
  for (let { id, data } of rows) d[id.split(':')[0]].push(JSON.parse(data))
  return d
}
export async function handle(req, io) {
  try {
    let url = new URL(req.url),
      q = url.searchParams
    const path = q.get('op') || 'state',
      cookie = req.headers.get('cookie')?.match(/(?:^|; *)edu=([^;]+)/)?.[1] || '',
      key = await digest(cookie + (io.identity || ''))
    const hash = async (value) => {
      valid(
        typeof value === 'string' && value.length >= 10 && value.length <= 128,
        'Use a password of 10–128 characters.',
      )
      let salt = uid(),
        n = io.demo ? 100000 : 600000
      return n + ':' + salt + ':' + (await pb(value, salt, n))
    }
    const readOnly = ['state', 'verify', 'file', 'demo'].includes(path)
    if (path === 'demo') return json({ demo: io.demo })
    if (!readOnly)
      check(
        req.method === 'POST' &&
          req.headers.get('x-edu') === '1' &&
          req.headers.get('sec-fetch-site') !== 'cross-site',
      )
    const p = readOnly || path === 'chunk' ? {} : await req.json()
    valid(p && typeof p === 'object' && !Array.isArray(p))
    const structured = [
      'rows',
      'marks',
      'questions',
      'targets',
      'tutors',
      'batches',
      'courses',
      'colleges',
      'ids',
      'answers',
      'photo',
      'attachment',
      'video',
      'recording',
      'thumbnail',
      'signature',
      'template',
      'correction',
      'joined',
      'positions',
      'done',
      'order',
    ]
    function validateFields(r) {
      valid(
        Object.entries(r).every(
          ([k, x]) =>
            x == null || ['string', 'boolean', 'number'].includes(typeof x) || structured.includes(k),
        ),
        'Unexpected field format.',
      )
    }
    // Accept only flat profile data. Identifiers and passwords are never copied from nested payloads.
    if (
      [
        'profile',
        'people',
        'import',
        'tasks',
        'classes',
        'news',
        'submit',
        'grade',
        'lessons',
        'courses',
        'certs',
        'settings',
        'batches',
        'colleges',
      ].includes(path)
    ) {
      validateFields(p)
      if (path === 'import') {
        valid(Array.isArray(p.rows))
        p.rows.forEach(validateFields)
      }
    }

    let { rev, rows } = await io.load(),
      d = unpack(rows)
    const before = snapshot(d)
    if (d.settings.length && io.demo !== Boolean(d.settings[0].demo))
      return json({ error: 'Demo and production must use different databases.' }, 503)
    if (!d.people.length) {
      if (io.demo) d = sample(await hash('Learn@2026!'))
      else {
        check(
          io.admin?.username && io.admin?.password && io.admin?.email,
          'Administrator setup is required.',
          503,
        )
        d = sample(null, io.admin, await hash(io.admin.password))
      }
    }
    const save = async () => {
      let after = snapshot(d)
      let changes = [...after].filter(([id, data]) => before.get(id) !== data)
      let deletes = [...before.keys()].filter((id) => !after.has(id))
      if (changes.length || deletes.length) {
        await io.commit(rev, changes, deletes)
        if (io.send) {
          let notifications = d.news.filter((n) => !before.has('news:' + n.id))
          for (const n of notifications)
            for (const t of n.targets) {
              const person = get(d.people, t)
              if (person?.active && person.email)
                await io
                  .send(person.email, n.title, n.message + '\n' + io.origin)
                  .catch(() => console.error('Email could not be delivered.'))
            }
        }
      }
    }
    if (path === 'verify') {
      const c = get(d.certs, q.get('id'))
      if (c?.status !== 'Approved')
        return json({ status: c?.status === 'Revoked' ? 'Revoked' : 'Unverified' })
      return json({
        status: c.status,
        id: c.id,
        kind: c.kind,
        name: c.recipient || get(d.people, c.user)?.name,
        course: c.title || get(d.courses, c.course)?.name,
        issued: c.issued,
      })
    }
    let token = get(d.tokens, key),
      u = token?.until > Date.now() ? get(d.people, token.user) : undefined
    const setCookie = (id, seconds = 28800) => ({
      'set-cookie':
        'edu=' +
        id +
        '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' +
        seconds +
        (io.secure ? '; Secure' : ''),
    })
    if (['login', 'reset', 'forgot'].includes(path)) {
      d.attempts = d.attempts.filter((a) => a.until > Date.now())
      const who = String(p.username || '')
        .toLowerCase()
        .trim()
      const aid = await digest(path + who + (io.client || ''))
      let attempt = get(d.attempts, aid)
      check(!attempt || attempt.count < 10, 'Please wait 15 minutes before retrying.', 429)
      if (!attempt) {
        attempt = { id: aid, count: 0, until: Date.now() + 900000 }
        d.attempts.push(attempt)
      }
      attempt.count++
      let person = d.people.find((r) => r.username === who && r.active)
      if (path === 'forgot') {
        if (person) {
          const secret = uid() + uid()
          d.resets = d.resets.filter((r) => r.user !== person.id && r.until > Date.now())
          d.resets.push({ id: await digest(secret), user: person.id, until: Date.now() + 1800000 })
          if (io.send)
            await io.send(
              person.email,
              'Reset your Edu Connect password',
              io.origin + '/?reset=' + secret,
            )
          else
            d.news.push({
              id: uid(),
              author: 'admin',
              targets: ['admin'],
              title: 'Password help requested',
              message:
                'Verify the identity of ' +
                person.name +
                ' before resetting the password in account management.',
              created: now(),
            })
        }
        await save()
        return json({
          message: io.send
            ? 'If the account exists, check your email.'
            : 'If the account exists, the administrator has been notified.',
        })
      }
      if (path === 'reset') {
        let r = get(d.resets, await digest(p.secret))
        check(r && r.until > Date.now(), 'Reset link invalid or expired.')
        get(d.people, r.user).password = await hash(p.password)
        d.tokens = d.tokens.filter((s) => s.user !== r.user)
        d.resets = d.resets.filter((x) => x.user !== r.user)
        await save()
        return json({ message: 'Password updated. Sign in to continue.' })
      }
      const ok = await verify(String(p.password || ''), person?.password || d.people[0].password)
      if (!(
        ok &&
        person &&
        person.role === p.role &&
        (person.role !== 'Student' ||
          (person.number === p.number?.trim() &&
            get(d.colleges, person.college)?.name.toLowerCase() === p.college?.trim().toLowerCase()))
      )) {
        await save()
        return json({ error: 'Check your portal, login details and account status.' }, 401)
      }
      d.attempts = d.attempts.filter((x) => x.id !== aid)
      const raw = uid() + uid()
      d.tokens = d.tokens.filter((t) => t.until > Date.now() && t.id !== key)
      d.tokens.push({
        id: await digest(raw + (io.identity || '')),
        until: Date.now() + 28800000,
        user: person.id,
      })
      d.log.push({ id: uid(), user: person.id, action: 'Sign in', created: now() })
      expire(d)
      await save()
      return json({ ...scope(d, person), demo: io.demo }, 200, setCookie(raw))
    }
    if (path === 'logout') {
      d.tokens = d.tokens.filter((s) => s.id !== key)
      await save()
      return json({}, 200, setCookie('', 0))
    }
    if (!u?.active) return json({ error: 'Please sign in.', demo: io.demo }, 401)
    if (path === 'file') {
      const f = get(d.files, q.get('id'))
      check(f?.ready && canRead(scope(d, u), f.id))
      let range = req.headers.get('range')?.match(/^bytes=(\d+)-(\d*)/),
        start = +(range?.[1] || 0),
        end = Math.min(f.size - 1, +(range?.[2] || f.size - 1))
      if (range) end = Math.min(end, start + chunkSize - 1)
      if (start > end) return new Response(null, { status: 416 })
      const headers = {
        'content-length': String(end - start + 1),
        'content-type': f.type,
        'accept-ranges': 'bytes',
        'content-disposition':
          (f.type.startsWith('image/') || f.type.startsWith('video/') || f.type === 'application/pdf'
            ? 'inline'
            : 'attachment') +
          "; filename*=UTF-8''" +
          encodeURIComponent(f.name),
        'cache-control': 'private, no-store',
        'x-content-type-options': 'nosniff',
        'content-security-policy': "default-src 'none'; sandbox",
      }
      if (range) headers['content-range'] = 'bytes ' + start + '-' + end + '/' + f.size
      let pos = start
      const stream = new ReadableStream({
        async pull(c) {
          let n = Math.floor(pos / chunkSize),
            buf = await io.get(f.id + '-' + n)
          let next = Math.min(end + 1, (n + 1) * chunkSize)
          c.enqueue(buf.slice(pos % chunkSize, next - n * chunkSize))
          pos = next
          if (pos > end) c.close()
        },
      })
      return new Response(stream, { status: range ? 206 : 200, headers })
    }
    if (path === 'upload') {
      valid(typeof p.name === 'string' && p.name.length <= 250)
      let ext = String(p.name).split('.').pop().toLowerCase()
      valid(
        Object.hasOwn(types, ext) && Number.isSafeInteger(p.size) && p.size > 0 && p.size <= 500e6,
        'Choose a supported file up to 500 MB.',
      )
      let f = {
        id: uid(),
        owner: u.id,
        name: p.name,
        type: types[ext],
        size: p.size,
        next: 0,
        created: now(),
      }
      d.files.push(f)
      await save()
      return json({ key: f.id, name: f.name })
    }
    if (path === 'chunk') {
      let f = get(d.files, q.get('id')),
        n = +q.get('part')
      check(f?.owner === u.id && !f.ready && n === f.next)
      let bytes = new Uint8Array(await req.arrayBuffer())
      valid(bytes.length === Math.min(chunkSize, f.size - n * chunkSize))
      await io.put(f.id + '-' + n, bytes)
      f.next++
      f.ready = f.next * chunkSize >= f.size
      await save()
      return json({ ready: f.ready })
    }
    expire(d)
    if (path === 'state') reminders(d)
    if (path === 'password') {
      check(await verify(p.current, u.password), 'Current password is incorrect.')
      u.password = await hash(p.password)
      d.tokens = d.tokens.filter((t) => t.user !== u.id || t.id === key)
      d.resets = d.resets.filter((r) => r.user !== u.id)
    } else if (path === 'remind') {
      check(u.role === 'Admin')
      reminders(d)
    } else if (path !== 'state') await mutate(d, u, path, p, hash)
    await save()
    return json({ ...scope(d, u), demo: io.demo })
  } catch (e) {
    if (e.code === '23505' || /UNIQUE constraint failed: edu_revisions/.test(e.message))
      return json({ error: 'Another edit just finished. Retry your change.' }, 409)
    if (!e.status) console.error(e.message)
    return json(
      { error: e.status ? e.message : 'The request could not be saved. Try again.' },
      e.status || 500,
    )
  }
}
export function reminders(d) {
  for (let r of [...d.classes, ...d.tasks]) {
    let remaining = Date.parse(r.at || r.due) - Date.now()
    if (remaining > 0 && remaining <= 86400000 && !d.news.some((n) => n.ref === r.id)) {
      d.news.push({
        id: uid(),
        author: r.author,
        ref: r.id,
        title: r.at ? 'Class in the next 24 hours' : 'Due in the next 24 hours',
        message: r.title,
        targets: r.targets.filter(
          (t) => !d.work.some((w) => w.user === t && w.task === r.id && w.status !== 'In progress'),
        ),
        created: now(),
      })
    }
  }
}
