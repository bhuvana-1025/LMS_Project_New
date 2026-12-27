import { sample, empty, collections, demoLogins } from './seed.js'
import { check, valid, get, uid, scope, now, fields } from './access.js'
import { mutate, expire, canRead } from './actions.js'
import { legacyPerson, mergeLegacy, copyStudents, copyAccounts } from './legacy.js'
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
export async function hashPassword(value, n = 600000) {
  const salt = uid()
  return n + ':' + salt + ':' + (await pb(value, salt, n))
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
// The email with the one-time link. The link holds the secret after #, so servers never log it.
function resetEmail(person, link) {
  const safe = (x) => String(x).replace(/[&<>"]/g, (c) => '&#' + c.charCodeAt(0) + ';')
  const lines = [
    'Hello ' + person.name + ',',
    'We received a request to reset the password of your Edu Connect account (username: ' +
      person.username +
      ').',
  ]
  const end = [
    'This link works once and expires in 30 minutes.',
    'If you did not ask for this, ignore this email. Your password stays the same.',
  ]
  const p = (x) => '<p style="margin:0 0 16px">' + safe(x) + '</p>'
  return [
    person.email,
    'Reset your Edu Connect password',
    [...lines, link, ...end].join('\n\n'),
    '<div style="font:16px/1.5 Arial,sans-serif;color:#161b36;max-width:480px;margin:auto;padding:24px">' +
      '<h2 style="color:#6042e7;margin:0 0 20px">NextGen Edu Connect</h2>' +
      lines.map(p).join('') +
      '<p style="margin:24px 0"><a href="' +
      safe(link) +
      '" style="background:#6042e7;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">Reset password</a></p>' +
      end.map(p).join('') +
      '</div>',
  ]
}
// Two saves can meet. The later one starts again with the newest data, so nobody has to retry.
export async function handle(req, io) {
  const body = req.method === 'POST' ? await req.arrayBuffer().catch(() => new ArrayBuffer(0)) : null
  const copy = {
    url: req.url,
    method: req.method,
    headers: req.headers,
    json: async () => JSON.parse(new TextDecoder().decode(body)),
    arrayBuffer: async () => body,
  }
  for (let turn = 1; ; turn++) {
    const response = await respond(copy, io)
    if (response.status !== 409 || turn === 12) {
      if (copy.problem) await note(copy, io)
      return response
    }
    copy.problem = null
    await new Promise((done) => setTimeout(done, Math.random() * Math.min(60 * turn, 400)))
  }
}
// Records a problem for the Admin. Form values and passwords are never recorded.
async function note(req, io) {
  const cut = (v, n) => (v == null ? null : String(v).slice(0, n)),
    { person, problem } = req
  await io.problems
    ?.add({
      id: uid(),
      kind: problem.status >= 500 || problem.status === 409 ? 'App error' : 'Message',
      person: person?.id || null,
      role: person?.role || null,
      page: cut(problem.page || req.headers.get('x-page') || 'Login', 60),
      action: cut(problem.action || new URL(req.url).searchParams.get('op'), 60),
      message: cut(problem.message, 500),
      detail: cut(problem.detail, 3000),
      status: problem.status,
      browser: cut(req.headers.get('user-agent'), 300),
    })
    .catch((e) => console.error('The problem log could not be saved: ' + e.message))
}
async function respond(req, io) {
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
      return hashPassword(value, io.demo ? 100000 : 600000)
    }
    const readOnly = ['state', 'verify', 'file', 'demo'].includes(path)
    const mode = { demo: io.demo, legacy: !!io.legacy }
    if (path === 'demo') return json(mode)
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
      'history',
      'past',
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
    if (!d.people.length && !d.settings.length) {
      if (io.demo) d = sample(await hash('Learn@2026!'))
      else if (io.legacy && !io.admin?.password) {
        // Accounts come from the previous LMS, so start without a local administrator.
        d = sample(null, {})
        d.people = []
      } else {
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
        // Announcements go by email only when that is switched on.
        if (io.send && io.notify) {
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
      const started = Date.now()
      const who = String((path === 'reset' ? p.secret : p.username) || '')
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
      let person = d.people.find((r) => r.username === who && r.active && !r.legacy)
      if (path === 'forgot') {
        // Tutors and students can use their username or their registered email.
        person ??= d.people.find((r) => r.email?.toLowerCase() === who && r.active && !r.legacy)
        let mail
        if (['Student', 'Tutor'].includes(person?.role)) {
          // At most 3 emails in 15 minutes for one account.
          const limit = await digest('forgot-account' + person.id)
          let sent = get(d.attempts, limit)
          if (!sent) d.attempts.push((sent = { id: limit, count: 0, until: Date.now() + 900000 }))
          if (sent.count++ < 3) {
            if (io.send) {
              const secret = uid() + uid()
              d.resets = d.resets.filter((r) => r.user !== person.id && r.until > Date.now())
              d.resets.push({ id: await digest(secret), user: person.id, until: Date.now() + 1800000 })
              mail = resetEmail(
                person,
                io.origin + '/' + person.role.toLowerCase() + '#reset=' + secret,
              )
            } else {
              const admins = d.people.filter((r) => r.role === 'Admin' && r.active).map((r) => r.id)
              d.news.push({
                id: uid(),
                author: admins[0],
                targets: admins,
                title: 'Password help requested',
                message:
                  'Verify the identity of ' +
                  person.name +
                  ' before resetting the password in account management.',
                created: now(),
              })
            }
          }
        }
        await save()
        if (mail)
          await io.send(...mail).catch((e) => {
            req.person = person
            req.problem = {
              status: 500,
              message: 'The password reset email could not be sent.',
              detail: [e.code, e.response || e.message].filter(Boolean).join(' '),
            }
          })
        // The same answer after the same time, so nobody can find out which accounts exist.
        await new Promise((done) =>
          setTimeout(done, Math.max(0, started + (io.patience ?? 4000) - Date.now())),
        )
        return json({
          message: io.send
            ? 'If this account exists, we sent a reset link to its registered email. The link works for 30 minutes. Check the spam folder too.'
            : 'If this account exists, the administrator has been notified.',
        })
      }
      if (path === 'reset') {
        const link = get(d.resets, await digest(String(p.secret || ''))),
          owner = link?.until > Date.now() && get(d.people, link.user)
        check(owner?.active, 'This reset link is invalid or has expired. Request a new one.')
        owner.password = await hash(p.password)
        d.tokens = d.tokens.filter((s) => s.user !== owner.id)
        d.resets = d.resets.filter((x) => x.user !== owner.id)
        // Earlier wrong passwords no longer block this account.
        const tries = await digest('login' + owner.username + (io.client || ''))
        d.attempts = d.attempts.filter((x) => x.id !== tries)
        d.log.push({ id: uid(), user: owner.id, action: 'reset', created: now() })
        await save()
        if (io.send && owner.email)
          await io
            .send(
              owner.email,
              'Your Edu Connect password was changed',
              'Hello ' +
                owner.name +
                ',\n\nThe password of your Edu Connect account was just changed. If this was not you, contact your administrator immediately.\n\n' +
                io.origin,
            )
            .catch(() => {})
        return json({ message: 'Password changed. Sign in with your new password.' })
      }
      let ok
      if (!person && io.legacy && ['Student', 'Tutor', 'Admin'].includes(p.role)) {
        const found = await io.legacy.login(
          String(p.username || '').trim(),
          String(p.password || ''),
          p.role,
        )
        if (found && !d.people.some((r) => r.account === found.id)) {
          check(
            found.role !== 'Student' || found.user_status === 'Enrolled',
            'Your account is not enrolled yet. Please contact your tutor or administrator.',
          )
          person = get(d.people, 'legacy-' + found.id)
          if (!person) {
            person = legacyPerson(found)
            d.people.push(person)
          }
          person.role = found.role
          ok = person.active
        }
      } else
        ok = await verify(
          String(p.password || ''),
          person?.password || d.people.find((r) => r.password)?.password || '1:none:none',
        )
      if (!(
        ok &&
        person &&
        (person.legacy || person.password) &&
        person.role === p.role &&
        (person.role !== 'Student' ||
          (p.number === undefined && p.college === undefined) ||
          (person.number === p.number?.trim() &&
            get(d.colleges, person.college)?.name.toLowerCase() === p.college?.trim().toLowerCase()))
      )) {
        await save()
        const message = 'Wrong username or password, or this is not your login page.'
        req.person = person
        req.problem = {
          status: 401,
          message,
          detail: person
            ? !ok
              ? 'Wrong password.'
              : person.role !== p.role
                ? 'This account is ' + person.role + ', but ' + p.role + ' was chosen.'
                : 'The register number or college did not match.'
            : 'No active account has this username.',
        }
        return json({ error: message }, 401)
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
      return json({ ...scope(d, person), ...mode }, 200, setCookie(raw))
    }
    if (path === 'logout') {
      d.tokens = d.tokens.filter((s) => s.id !== key)
      await save()
      return json({}, 200, setCookie('', 0))
    }
    if (!u?.active) return json({ error: 'Please sign in.', ...mode }, 401)
    req.person = u
    if (path === 'problems') {
      check(u.role === 'Admin')
      return json({ problems: (await io.problems?.list()) || [] })
    }
    // A problem that happened in the browser, such as a page that could not open.
    if (path === 'problem') {
      req.problem = { ...fields(p, 'page action message detail'), status: 500 }
      return json({})
    }
    if (path === 'file') {
      const f = get(d.files, q.get('id'))
      // People can also see their own upload before they save the form.
      check(f?.ready && (f.owner === u.id || canRead(scope(d, u), f.id)))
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
        // Browsers cannot show a PDF inside a sandbox. Other files stay sandboxed.
        'content-security-policy':
          f.type === 'application/pdf'
            ? "default-src 'none'; object-src 'self'; style-src 'unsafe-inline'"
            : "default-src 'none'; sandbox",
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
    let summary,
      warning,
      unused = []
    if (path === 'password') {
      check(!u.legacy, 'This password is managed in the previous LMS. Change it there.', 400)
      check(await verify(p.current, u.password), 'Current password is incorrect.')
      u.password = await hash(p.password)
      d.tokens = d.tokens.filter((t) => t.user !== u.id || t.id === key)
      d.resets = d.resets.filter((r) => r.user !== u.id)
    } else if (path === 'remind') {
      check(u.role === 'Admin')
      reminders(d)
    } else if (path === 'legacy') {
      check(u.role === 'Admin' && io.legacy)
      summary = mergeLegacy(d, await io.legacy.read(), u.id)
    } else if (path !== 'state') {
      const leaving = path === 'remove' && p.kind === 'people' && get(d.people, p.id)?.account
      const files = d.files
      await mutate(d, u, path, p, hash)
      unused = files.filter((f) => !get(d.files, f.id))
      if (io.legacy && leaving)
        await io.legacy.removeAccount(leaving).catch((e) => {
          warning = 'The account was deleted here but is still in the old login table. ' + e.message
        })
    }
    if (io.legacy && ['people', 'import', 'assign', 'profile', 'legacy'].includes(path)) {
      const result = await copyStudents(d, io.legacy, path === 'profile' ? [u.id] : [p.id])
      const accounts = path === 'profile' ? '' : await copyAccounts(d, io.legacy)
      warning = [accounts, result.warning].filter(Boolean).join('\n') || undefined
      if (summary) summary.copied = result.copied
    }
    // The activity log shows the page where each change was made.
    const page = req.headers.get('x-page')
    if (page) for (const l of d.log) if (!before.has('log:' + l.id)) l.page = page.slice(0, 60)
    await save()
    // Deleted videos and files free their storage space.
    if (io.del)
      for (const f of unused)
        for (let n = 0; n < f.next; n += 20)
          await Promise.all(
            Array.from({ length: Math.min(20, f.next - n) }, (_, i) => io.del(f.id + '-' + (n + i))),
          ).catch((e) => console.error('A deleted file is still in storage: ' + e.message))
    return json({ ...scope(d, u), ...mode, summary, warning })
  } catch (e) {
    req.problem = {
      status: e.status || 500,
      message: e.status ? e.message : 'The request could not be saved. Try again.',
      detail: e.status ? null : e.stack || e.message,
    }
    if (e.code === '23505' || /UNIQUE constraint failed: edu_revisions/.test(e.message)) {
      const message = 'The app is very busy. Please try again in a moment.'
      req.problem = { status: 409, message, detail: 'Saves from several people met 12 times.' }
      return json({ error: message }, 409)
    }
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
