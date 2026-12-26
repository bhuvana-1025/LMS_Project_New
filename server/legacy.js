// Connects to the previous LMS (Supabase). Runs on the server only.
import { get, uid, now } from './access.js'
const text = (x) => String(x ?? '').trim()
const norm = (x) => text(x).toLowerCase()
const failure = (message, status = 503) => Object.assign(new Error(message), { status })
export function connectLegacy(url, key, send = fetch) {
  const base = url.replace(/\/+$/, '') + '/rest/v1/'
  async function call(path, options = {}) {
    let r
    try {
      r = await send(base + path, {
        ...options,
        headers: {
          apikey: key,
          ...(key.startsWith('eyJ') ? { authorization: 'Bearer ' + key } : {}),
          ...(options.method
            ? { 'content-type': 'application/json', prefer: 'return=representation' }
            : {}),
        },
        signal: AbortSignal.timeout(15000),
      })
    } catch (e) {
      console.error('Old LMS: ' + e.message)
      throw failure('The old LMS database could not be reached. Try again shortly.')
    }
    if (r.ok) return r.json()
    const problem = await r.json().catch(() => ({}))
    const table = path.split('?')[0]
    console.error('Old LMS: ' + table + ' HTTP ' + r.status + ' ' + (problem.code || ''))
    if (['PGRST204', '42703'].includes(problem.code))
      throw failure('A column is missing in the old ' + table + ' table: ' + problem.message)
    if ([401, 403].includes(r.status))
      throw failure('The old LMS key is not allowed to use the ' + table + ' table.')
    throw Object.assign(
      failure('The old ' + table + ' table refused the request. ' + (problem.message || '')),
      { reason: problem.code },
    )
  }
  async function all(table, order = 'id', select = '*') {
    const rows = []
    for (;;) {
      const page = await call(
        table + '?' + new URLSearchParams({ select, order, limit: 500, offset: rows.length }),
      )
      rows.push(...page)
      if (!page.length) return rows
    }
  }
  return {
    async login(username, password, role) {
      // The password is compared here, so it never appears in a URL or request log.
      const rows = await call(
        'login?' +
          new URLSearchParams({
            select: 'id,username,password,role,user_status,mail_id,user_name',
            username: 'eq.' + username,
            role: 'eq.' + role,
          }),
      )
      return (password && rows.find((x) => String(x.password ?? '') === password)) || null
    },
    // Adds or updates a row in the login table and returns its id. The password is never included.
    async saveAccount(id, row) {
      if (id != null) {
        const changed = await call('login?id=eq.' + encodeURIComponent(id), {
          method: 'PATCH',
          body: JSON.stringify(row),
        })
        if (changed.length) return id
      }
      const [same] = await call(
        'login?' +
          new URLSearchParams({ select: 'id,role,mail_id', username: 'eq.' + row.username, limit: 1 }),
      )
      if (same) {
        if (same.role === row.role && norm(same.mail_id) === norm(row.mail_id)) return same.id
        throw failure('Username ' + row.username + ' already exists in the old login table.')
      }
      const add = (extra) =>
        call('login', {
          method: 'POST',
          body: JSON.stringify({ ...row, user_status: 'Registered', ...extra }),
        })
      let rows
      try {
        rows = await add({})
      } catch (e) {
        // If the table insists on a password, store a random one that nobody knows.
        if (e.reason !== '23502') throw e
        rows = await add({ password: uid() + uid() })
      }
      if (!rows.length) throw failure('The old LMS key is not allowed to add to the login table.')
      return rows[0].id
    },
    async removeAccount(id) {
      await call('login?id=eq.' + encodeURIComponent(id), { method: 'DELETE' })
    },
    async read() {
      const accounts = await all('login', 'id', 'id,username,role,user_status,mail_id,user_name')
      if (!accounts.length) throw failure('The old LMS key cannot read any accounts.')
      return {
        accounts,
        colleges: await all('colleges'),
        courses: await all('courses'),
        videos: await all('videos'),
        quizzes: await all('quizzes'),
        assignments: await all('assignments'),
        profiles: await all('studentprofile', 'reg_no'),
        enrolments: await all('studentenrollment'),
        tracking: await all('studentcoursetracking'),
      }
    },
    async copy(number, row, known) {
      const where = 'reg_no=eq.' + encodeURIComponent(number)
      const found = await call('studentprofile?select=reg_no,mail_id&' + where)
      if (!found.length) {
        await call('studentprofile', {
          method: 'POST',
          body: JSON.stringify({ reg_no: number, student_status: 'Registered', ...row }),
        })
        return
      }
      if (!known && norm(found[0].mail_id) !== norm(row.mail_id))
        throw failure('Register number ' + number + ' already belongs to another student there.')
      const changed = await call('studentprofile?' + where, {
        method: 'PATCH',
        body: JSON.stringify(row),
      })
      if (!changed.length) throw failure('The old LMS key is not allowed to update studentprofile.')
    },
  }
}
export function legacyPerson(row) {
  return {
    id: 'legacy-' + row.id,
    legacy: true,
    role: row.role,
    name: text(row.user_name) || text(row.username),
    username: norm(row.username),
    email: text(row.mail_id),
    number: text(row.username),
    active: true,
    courses: [],
    tutors: [],
    batches: [],
    colleges: [],
    created: now(),
  }
}
function studentRow(d, p) {
  const college = get(d.colleges, p.college)
  const row = {
    student_name: p.name,
    mail_id: p.email,
    phone_no: p.mobile,
    gender: p.gender,
    department: p.department,
    college_name: college?.name,
    college_code: college?.code,
    district: p.district,
    university: p.university,
    batch: get(d.batches, p.batch)?.name,
    year_of_study: Number(p.year) || undefined,
    semester: Number(p.semester) || undefined,
    assigned_tutors: (p.tutors || [])
      .map((id) => get(d.people, id)?.name)
      .filter(Boolean)
      .join(', '),
  }
  return Object.fromEntries(Object.entries(row).filter(([, x]) => x != null && x !== ''))
}
// Lists new tutors and students in the old login table, as the old Create User page did.
export async function copyAccounts(d, old) {
  const pending = d.people
      .filter((p) => !p.legacy && p.role !== 'Admin')
      .map((p) => [p, { username: p.username, role: p.role, mail_id: p.email, user_name: p.name }])
      .filter(([p, row]) => JSON.stringify(row) !== p.listed),
    queue = pending.slice(0, 200),
    warning = []
  const next = async () => {
    for (let item; (item = queue.shift());) {
      const [p, row] = item
      try {
        p.account = await old.saveAccount(p.account, row)
        p.listed = JSON.stringify(row)
      } catch (e) {
        warning.push(p.name + ': ' + e.message)
      }
    }
  }
  await Promise.all([next(), next(), next(), next()])
  if (pending.length > 200)
    warning.push(pending.length - 200 + ' more accounts will be listed the next time one is saved.')
  return warning.join('\n')
}
// Copies new and edited students to the old studentprofile table. Passwords are never included.
export async function copyStudents(d, old, edited) {
  const queue = d.people.filter(
      (p) =>
        p.role === 'Student' &&
        (!p.legacy || p.mirror || edited.includes(p.id)) &&
        JSON.stringify(studentRow(d, p)) !== p.mirror,
    ),
    problems = new Map()
  let copied = 0
  const later = queue.splice(200).length
  const next = async () => {
    for (let p; (p = queue.shift());) {
      const row = studentRow(d, p),
        cleared = Object.keys(JSON.parse(p.mirror || '{}')).filter((k) => !(k in row))
      try {
        await old.copy(
          p.number,
          { ...row, ...Object.fromEntries(cleared.map((k) => [k, null])) },
          !!(p.legacy || p.mirror),
        )
        p.mirror = JSON.stringify(row)
        copied++
      } catch (e) {
        problems.set(e.message, [...(problems.get(e.message) || []), p.name])
      }
    }
  }
  await Promise.all([next(), next(), next(), next()])
  const warning = [...problems].map(([message, names]) => names.join(', ') + ': ' + message)
  if (later) warning.push(later + ' more students will be copied the next time a student is saved.')
  return { copied, warning: warning.join('\n') }
}
const mark = (x) => Math.min(100, Math.max(0, Math.round(parseFloat(text(x)) || 0)))
const instant = (x) => (Date.parse(x) ? new Date(x).toISOString() : now())
function question(row) {
  const options = [
      ...new Set([row.option1, row.option2, row.option3, row.option4].map(text).filter(Boolean)),
    ],
    key = norm(row.correct_answer),
    slot = key.match(/^option ?([1-4])$/)?.[1]
  const answer = options.find((x) => norm(x) === key) || (slot && text(row['option' + slot]))
  if (!text(row.question) || options.length < 2 || !answer || options.some((x) => x.includes('|')))
    return
  return { text: text(row.question), type: 'Single choice', options, answer }
}
// Brings old records in. Existing values are kept and only blanks are filled, so it can be repeated.
export function mergeLegacy(d, old, admin) {
  const added = {
      colleges: 0,
      courses: 0,
      lessons: 0,
      tutors: 0,
      students: 0,
      quizzes: 0,
      assignments: 0,
      marks: 0,
      certificates: 0,
    },
    notes = []
  const fill = (record, values) => {
    for (const [k, x] of Object.entries(values)) if (!record[k] && x) record[k] = x
    return record
  }
  const group = (key, id, name, values, extra = {}) => {
    if (!text(name)) return
    let r =
      get(d[key], id) ||
      d[key].find((x) => norm(x.name) === norm(name) && (!extra.college || x.college === extra.college))
    if (!r) {
      r = { id, name: text(name), created: now(), ...extra }
      d[key].push(r)
      if (key in added) added[key]++
    }
    return fill(r, values)
  }
  for (const c of old.colleges)
    group('colleges', 'legacy-college-' + c.id, c.college_name, {
      city: text(c.place),
      code: text(c.college_code),
    })
  const courses = new Map(),
    names = new Map()
  for (const c of old.courses) {
    const r = group(
      'courses',
      'legacy-course-' + c.id,
      c.course_name,
      { description: text(c.description), thumbnail: text(c.thumbnail) },
      { status: 'Published', duration: '', objectives: '', sequential: true, threshold: 100 },
    )
    if (r) {
      courses.set(String(c.id), r)
      names.set(norm(c.course_name), r)
    }
  }
  const modules = new Map(),
    videos = [...old.videos].sort((a, b) =>
      text(a.module_name).localeCompare(text(b.module_name), 'en', { numeric: true }),
    )
  let unmatched = 0
  for (const v of videos) {
    const course = courses.get(String(v.course_id)) || names.get(norm(v.course_name))
    if (!course) {
      unmatched++
      continue
    }
    const id = 'legacy-video-' + v.id
    if (!get(d.lessons, id)) {
      const orders = d.lessons.filter((l) => l.course === course.id).map((l) => +l.order)
      d.lessons.push({
        id,
        course: course.id,
        title: text(v.video_title) || text(v.module_name),
        module: text(v.module_name),
        chapter: text(v.module_name),
        description: '',
        url: text(v.video_url),
        order: Math.max(0, ...orders) + 1,
        created: now(),
      })
      added.lessons++
    }
    const key = course.id + '|' + norm(v.module_name)
    modules.set(key, [...(modules.get(key) || []), id])
  }
  if (unmatched) notes.push(unmatched + ' videos have no matching course.')
  const clashes = []
  const person = (row) => {
    let p = get(d.people, 'legacy-' + row.id)
    if (p) return p
    // Rows that this app added to the login table are already here.
    if (d.people.some((x) => x.account === row.id)) return
    p = legacyPerson(row)
    if (
      d.people.some(
        (x) =>
          !x.legacy &&
          (x.username === p.username || (x.role === p.role && norm(x.number) === norm(p.number))),
      )
    ) {
      clashes.push(p.number)
      return
    }
    d.people.push(p)
    added[p.role === 'Tutor' ? 'tutors' : 'students']++
    return p
  }
  const tutors = new Map()
  for (const row of old.accounts.filter((x) => x.role === 'Tutor')) {
    const t = person(row)
    if (t) tutors.set(norm(row.username), t)
  }
  // One tutor can manage a course's old assessments. Otherwise they belong to the administrator.
  const author = (course) => {
    const names = new Set(
      old.enrolments
        .filter((e) => norm(e.course_name) === norm(course.name))
        .map((e) => norm(e.tutor_username)),
    )
    return (names.size === 1 && tutors.get([...names][0])?.id) || admin
  }
  const task = (id, course, values, kind) => {
    if (get(d.tasks, id)) return
    d.tasks.push({
      id,
      course: course.id,
      author: author(course),
      targets: [],
      due: new Date(Date.now() + 365 * 864e5).toISOString(),
      created: now(),
      ...values,
    })
    added[kind]++
  }
  const used = new Set(),
    broken = []
  for (const v of videos) {
    const course = courses.get(String(v.course_id)) || names.get(norm(v.course_name))
    if (!course) continue
    const module = text(v.module_name)
    const rows = text(v.quiz_id) ? old.quizzes.filter((q) => norm(q.quiz_id) === norm(v.quiz_id)) : []
    if (rows.length) {
      used.add(norm(v.quiz_id))
      const questions = rows.map(question)
      rows.forEach(
        (q, i) => questions[i] || broken.push(text(q.quiz_id) + ' "' + text(q.question) + '"'),
      )
      if (questions.some(Boolean))
        task(
          'legacy-quiz-' + v.id,
          course,
          {
            type: 'Quiz',
            title: module + ' quiz',
            module,
            description: 'Quiz from the old LMS.',
            minutes: 60,
            limit: 3,
            pass: 60,
            questions: questions.filter(Boolean),
          },
          'quizzes',
        )
    }
    const work =
      text(v.assignment_id) &&
      old.assignments.find((a) => norm(a.assignment_id) === norm(v.assignment_id))
    if (work) {
      used.add(norm(v.assignment_id))
      task(
        'legacy-assignment-' + v.id,
        course,
        {
          type: 'Assignment',
          title: module + ' assignment',
          module,
          description: text(work.assignment_work),
        },
        'assignments',
      )
    }
  }
  if (broken.length)
    notes.push(
      'These quiz questions were left out because the correct answer does not match a choice: ' +
        [...new Set(broken)].join('; ') +
        '.',
    )
  const unused = new Set(
    [...old.quizzes.map((q) => q.quiz_id), ...old.assignments.map((a) => a.assignment_id)]
      .map(text)
      .filter((x) => x && !used.has(norm(x))),
  )
  if (unused.size) notes.push('Not linked to any video, so left out: ' + [...unused].join(', ') + '.')
  const certify = (p, course, origin, values) => {
    if (d.certs.some((c) => c.origin === origin)) return
    // The old certificate replaces an automatic draft that nobody has approved yet.
    d.certs = d.certs.filter(
      (c) =>
        c.origin ||
        c.status !== 'Pending' ||
        c.user !== p.id ||
        c.course !== course.id ||
        c.kind !== values.kind,
    )
    const { number, score, date, ...rest } = values
    const issued = instant(date)
    d.certs.push({
      id: 'NGL-' + uid().toUpperCase(),
      origin,
      user: p.id,
      course: course.id,
      status: 'Approved',
      recipient: p.name,
      duration: ['Old no. ' + number, text(score) && 'Score ' + text(score)]
        .filter(Boolean)
        .join(' · '),
      start: issued,
      end: issued,
      issued,
      created: issued,
      template: { ...d.settings[0] },
      ...rest,
    })
    added.certificates++
  }
  function results(p, t) {
    const course = names.get(norm(t.course_name))
    if (!course || !p.courses.includes(course.id)) return
    const ids = modules.get(course.id + '|' + norm(t.module_name)) || []
    const find = (kind) => ids.map((id) => get(d.tasks, id.replace('video', kind))).find(Boolean)
    const add = (task, id, values) => {
      const record = get(d.work, id)
      // Work already marked in the new LMS is never replaced.
      if (record && (record.status !== 'Submitted' || values.status === 'Submitted')) return
      if (record) Object.assign(record, values)
      else {
        d.work.push({ id, task: task.id, user: p.id, created: now(), started: now(), ...values })
        added.marks++
      }
      if (!task.targets.includes(p.id)) task.targets.push(p.id)
    }
    const quiz = find('quiz')
    if (quiz)
      for (let n = 1; n <= Math.min(3, Number(t.quiz_attempt) || 0); n++)
        add(quiz, 'legacy-mark-' + t.id + '-' + n, {
          status: 'Graded',
          score: mark(t['quiz_mark_obtained_attempt' + n]),
          answers: {},
          order: [],
          feedback: 'Attempt ' + n + ' in the old LMS.',
        })
    const assignment = find('assignment')
    if (assignment && t.assignment_submitted) {
      const link = text(t.assignment_url)
      // The old LMS marked assignments out of 20.
      add(assignment, 'legacy-work-' + t.id, {
        status: t.assignment_validated ? 'Graded' : link ? 'Submitted' : 'Resubmit',
        score: t.assignment_validated ? mark(parseFloat(text(t.assignment_mark_obtained)) * 5) : null,
        notes: 'Submitted in the old LMS.',
        attachment: link.startsWith('https://') ? link : undefined,
        feedback: t.assignment_validated
          ? 'Marked ' + text(t.assignment_mark_obtained) + ' out of 20 in the old LMS.'
          : '',
      })
    }
    if (t.module_certificate_issued && text(t.module_certificate_no))
      certify(p, course, 'legacy-module-' + t.id, {
        kind: 'Achievement',
        title: course.name + ' – ' + text(t.module_name),
        number: text(t.module_certificate_no),
        score: t.module_score,
        date: t.module_certificate_date,
      })
  }
  let failed = 0
  const profiles = new Map(),
    matched = new Set(),
    missing = new Set()
  for (const x of old.profiles) {
    if (text(x.mail_id)) profiles.set(norm(x.mail_id), x)
    profiles.set(norm(x.reg_no), x)
  }
  for (const row of old.accounts.filter((x) => x.role === 'Student')) {
    const p = person(row)
    if (!p) continue
    const x = profiles.get(norm(row.username))
    if (x) {
      matched.add(norm(x.reg_no))
      if (p.name === text(row.username) && text(x.student_name)) p.name = text(x.student_name)
      if (!p.mirror) p.number = text(x.reg_no) || p.number
      fill(p, {
        email: text(x.mail_id),
        mobile: text(x.phone_no),
        gender: text(x.gender),
        department: text(x.department),
        district: text(x.district),
        university: text(x.university),
        year: x.year_of_study,
        semester: x.semester,
      })
    }
    const own = old.enrolments.filter((e) => norm(e.reg_no) === norm(p.number))
    const school = text(x?.college_name) || own.map((e) => text(e.college_name)).find(Boolean)
    if (!p.college && school)
      p.college = group('colleges', uid(), school, { code: text(x?.college_code) }).id
    if (!p.batch && p.college && text(x?.batch))
      p.batch = group('batches', uid(), x.batch, {}, { college: p.college }).id
    p.seen ||= []
    for (const e of own.filter((e) => !p.seen.includes(e.id))) {
      const course = names.get(norm(e.course_name)),
        tutor = tutors.get(norm(e.tutor_username))
      if (!course) {
        if (text(e.course_name)) missing.add(text(e.course_name))
        continue
      }
      p.seen.push(e.id)
      if (!p.courses.includes(course.id)) p.courses.push(course.id)
      if (!tutor) continue
      if (!tutor.courses.includes(course.id)) tutor.courses.push(course.id)
      if (!p.tutors.includes(tutor.id)) p.tutors.push(tutor.id)
    }
    for (const t of d.tasks.filter((t) => t.id.startsWith('legacy-') && p.courses.includes(t.course))) {
      if (p.seen.includes(t.id) || (t.author !== admin && !p.tutors.includes(t.author))) continue
      p.seen.push(t.id)
      if (!t.targets.includes(p.id)) t.targets.push(p.id)
    }
    for (const e of own) {
      const course = names.get(norm(e.course_name))
      if (!course || !text(e.certificate_no) || !e.course_completed) continue
      if (norm(e.overall_result) === 'fail') failed++
      else
        certify(p, course, 'legacy-course-' + e.id, {
          kind: 'Course Completion',
          title: course.name,
          number: text(e.certificate_no),
          score: e.mark_obtained,
          date: e.certificate_date,
        })
    }
    for (const t of old.tracking.filter((t) => norm(t.reg_no) === norm(p.number))) {
      results(p, t)
      const course = names.get(norm(t.course_name)),
        done =
          t.video_completed &&
          (!t.quiz_availble || t.quiz_completed) &&
          (!t.assignment_availble || t.assignment_validated)
      if (!course || !done || !p.courses.includes(course.id)) continue
      let r = d.progress.find((r) => r.user === p.id && r.course === course.id)
      if (!r) {
        r = { id: uid(), user: p.id, course: course.id, positions: {}, done: [], updated: now() }
        d.progress.push(r)
      }
      for (const id of modules.get(course.id + '|' + norm(t.module_name)) || [])
        if (!r.done.includes(id)) {
          r.done.push(id)
          r.last = id
        }
    }
    if (x && !p.mirror) p.mirror = JSON.stringify(studentRow(d, p))
  }
  if (failed)
    notes.push(failed + ' completed courses have a fail result, so no certificate was brought in.')
  const local = new Set(d.people.filter((p) => !p.legacy).map((p) => norm(p.number)))
  const orphans = old.profiles.filter(
    (x) => !matched.has(norm(x.reg_no)) && !local.has(norm(x.reg_no)),
  ).length
  if (orphans) notes.push(orphans + ' old student profiles have no login account.')
  if (missing.size) notes.push('Enrolments name unknown courses: ' + [...missing].join(', ') + '.')
  if (clashes.length)
    notes.push('Already used by an account created here, so skipped: ' + clashes.join(', ') + '.')
  return { added, notes }
}
