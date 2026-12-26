import { test } from 'node:test'
import assert from 'node:assert/strict'
import { postgres } from '../server/node.js'
import { handle } from '../server/handler.js'
import { connectLegacy } from '../server/legacy.js'
const table = [
  {
    id: 1,
    username: 'Head',
    password: 'abc123',
    role: 'Admin',
    user_name: 'Head Admin',
    mail_id: 'h@example.com',
  },
  {
    id: 2,
    username: 'REG01',
    password: 'pupil1',
    role: 'Student',
    user_status: 'Enrolled',
    user_name: 'Asha',
  },
  {
    id: 3,
    username: 'REG02',
    password: 'pupil2',
    role: 'Student',
    user_status: 'Registered',
    user_name: 'Ravi',
  },
  { id: 4, username: 'teach', password: 'tutor1', role: 'Tutor', user_name: 'Teacher' },
]
test('Sign in with accounts from the previous LMS', async () => {
  const db = await postgres('memory://')
  let online = true
  const urls = []
  const send = async (url) => {
    urls.push(url)
    if (!online) throw Error('offline')
    const q = new URL(url).searchParams
    return Response.json(
      table.filter((r) => 'eq.' + r.username === q.get('username') && 'eq.' + r.role === q.get('role')),
    )
  }
  const io = { ...db, demo: false, legacy: connectLegacy('https://old.example/', 'key', send) }
  let cookie = ''
  const call = async (op, p, status = 200) => {
    const r = await handle(
      new Request('http://localhost/api?op=' + op, {
        method: p ? 'POST' : 'GET',
        body: p && JSON.stringify(p),
        headers: { cookie, 'x-edu': '1' },
      }),
      io,
    )
    if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
    const data = await r.json()
    assert.equal(r.status, status, op + ' ' + (data.error || ''))
    return data
  }
  const login = (username, password, role, status) =>
    call('login', { username, password, role }, status)
  try {
    assert.equal((await call('state', undefined, 401)).legacy, true)
    await login('REG01', 'wrong', 'Student', 401)
    await login('REG01', 'pupil1', 'Admin', 401)
    await login('', '', 'Admin', 401)
    assert.match((await login('REG02', 'pupil2', 'Student', 403)).error, /not enrolled/)
    const student = await login(' REG01 ', 'pupil1', 'Student')
    assert.equal(student.me.name, 'Asha')
    assert(!JSON.stringify(student).includes('pupil1'))
    await call('password', { current: 'pupil1', password: 'Replacement-456!' }, 400)
    await call('people', {}, 403)
    await call('logout', {})
    await call('state', undefined, 401)
    assert.equal((await login('teach', 'tutor1', 'Tutor')).me.role, 'Tutor')
    const admin = await login('Head', 'abc123', 'Admin')
    assert.equal(admin.people.length, 3)
    await login('REG01', 'pupil1', 'Student')
    await login('Head', 'abc123', 'Admin')
    assert.equal((await call('state')).people.length, 3)
    await call('toggle', { id: 'legacy-2' })
    await login('REG01', 'pupil1', 'Student', 401)
    for (let i = 0; i < 9; i++) await login('teach', 'bad', 'Tutor', 401)
    await login('teach', 'bad', 'Tutor', 401)
    await login('teach', 'tutor1', 'Tutor', 429)
    assert(!urls.some((u) => /pupil1|tutor1|abc123/.test(u)))
    online = false
    await login('Head', 'abc123', 'Admin', 503)
  } finally {
    await db.close()
  }
})

test('Sync with the previous LMS', async () => {
  const db = await postgres('memory://')
  const base = 'https://old.example/files/'
  const tables = {
    login: structuredClone(table),
    colleges: [{ id: 1, college_name: 'City College', place: 'Salem', college_code: 'C1' }],
    courses: [{ id: 5, course_name: 'Design', description: 'Basics', thumbnail: base + 'a.png' }],
    videos: ['Module 10', 'Module 2'].map((module_name, i) => ({
      id: i + 1,
      course_id: '5',
      module_name,
      video_title: 'Video ' + module_name,
      video_url: base + i + '.mp4',
      quiz_id: 'Q' + i,
      assignment_id: i ? 'A1' : null,
    })),
    studentprofile: [
      {
        reg_no: 'REG01',
        student_name: 'Asha',
        mail_id: 'asha@example.com',
        college_name: 'City College',
        district: 'Salem',
      },
      { reg_no: 'X9', student_name: 'Nobody', mail_id: 'x9@example.com' },
    ],
    quizzes: [
      { id: 1, quiz_id: 'Q1', question: 'One?', option1: 'a', option2: 'b', correct_answer: 'B ' },
      { id: 2, quiz_id: 'Q1', question: 'Two?', option1: 'a', option2: 'b', correct_answer: 'z' },
      { id: 3, quiz_id: 'Q9', question: 'Lost?', option1: 'a', option2: 'b', correct_answer: 'a' },
    ],
    assignments: [{ id: 1, assignment_id: 'A1', assignment_work: 'Draw a page' }],
    studentenrollment: [
      {
        id: 1,
        reg_no: 'REG01',
        course_name: 'Design',
        tutor_username: 'teach',
        course_completed: true,
        certificate_no: 'NGL-C2026-1',
        overall_result: 'PASS',
        mark_obtained: '88%',
        certificate_date: '2026-06-01T00:00:00Z',
      },
    ],
    studentcoursetracking: [
      {
        id: 1,
        reg_no: 'REG01',
        course_name: 'Design',
        module_name: 'Module 2',
        video_completed: true,
        quiz_availble: true,
        quiz_completed: true,
        quiz_attempt: 2,
        quiz_mark_obtained_attempt1: '40%',
        quiz_mark_obtained_attempt2: '80%',
        assignment_availble: true,
        assignment_validated: true,
        assignment_submitted: true,
        assignment_mark_obtained: 17,
        assignment_url: base + 'w.pdf',
        module_certificate_issued: true,
        module_certificate_no: 'NGL-M2026-1',
      },
    ],
  }
  const extra = ['batch', 'year_of_study', 'semester', 'assigned_tutors']
  let altered = false
  const send = async (url, options) => {
    const u = new URL(url),
      list = tables[u.pathname.split('/').pop()],
      q = u.searchParams,
      reg = q.get('reg_no')?.slice(3),
      body = options.body && JSON.parse(options.body)
    if (body && !altered && extra.some((k) => k in body))
      return Response.json({ code: 'PGRST204', message: 'no batch column' }, { status: 400 })
    const strict = list === tables.login
    if (strict && options.method === 'POST') {
      if (body.password == null) return Response.json({ code: '23502' }, { status: 400 })
      body.id = 100 + list.length
    }
    if (options.method === 'POST') {
      list.push(body)
      return Response.json([body], { status: 201 })
    }
    let rows = list.filter((r) => !reg || r.reg_no === reg)
    if (q.get('id')) rows = rows.filter((r) => 'eq.' + r.id === q.get('id'))
    if (options.method === 'DELETE') list.splice(list.indexOf(rows[0]), 1)
    if (options.method === 'PATCH') rows.forEach((r) => Object.assign(r, body))
    for (const k of ['username', 'role'])
      if (q.get(k)) rows = rows.filter((r) => 'eq.' + r[k] === q.get(k))
    const offset = +q.get('offset') || 0
    return Response.json(rows.slice(offset, offset + 1000))
  }
  const io = { ...db, demo: false, legacy: connectLegacy('https://old.example', 'key', send) }
  let cookie = ''
  const call = async (op, p, status = 200) => {
    const r = await handle(
      new Request('http://localhost/api?op=' + op, {
        method: 'POST',
        body: JSON.stringify(p),
        headers: { cookie, 'x-edu': '1' },
      }),
      io,
    )
    if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
    const data = await r.json()
    assert.equal(r.status, status, op + ' ' + (data.error || ''))
    return data
  }
  try {
    await call('login', { username: 'Head', password: 'abc123', role: 'Admin' })
    let s = await call('legacy', {})
    assert.deepEqual(s.summary.added, {
      colleges: 1,
      courses: 1,
      lessons: 2,
      tutors: 1,
      students: 2,
      quizzes: 1,
      assignments: 1,
      marks: 3,
      certificates: 2,
    })
    assert.match(s.summary.notes.join(), /Two\?/)
    assert.match(s.summary.notes.join(), /left out: Q9/)
    const quiz = s.tasks.find((t) => t.type === 'Quiz')
    assert.deepEqual(
      quiz.questions.map((q) => q.answer),
      ['b'],
    )
    assert.deepEqual(
      s.work.filter((w) => w.task === quiz.id).map((w) => w.score),
      [40, 80],
    )
    assert.equal(s.work.find((w) => w.task !== quiz.id).score, 85)
    assert.match(
      s.certs.find((c) => c.kind === 'Course Completion').duration,
      /NGL-C2026-1 · Score 88%/,
    )
    assert.equal(s.summary.copied, 0)
    assert.match(s.summary.notes.join(), /1 old student profiles/)
    assert.deepEqual(
      s.lessons.map((l) => l.module),
      ['Module 2', 'Module 10'],
    )
    const asha = s.people.find((p) => p.number === 'REG01'),
      tutor = s.people.find((p) => p.role === 'Tutor')
    assert.deepEqual(asha.tutors, [tutor.id])
    assert.equal(asha.district, 'Salem')
    assert.equal(s.progress[0].done.length, 1)
    assert(!JSON.stringify(s).includes('pupil1') && !JSON.stringify(s).includes('mirror'))
    s = await call('legacy', {})
    assert.deepEqual(Object.values(s.summary.added), [0, 0, 0, 0, 0, 0, 0, 0, 0])
    const college = s.colleges[0].id
    const batch = (await call('batches', { name: '2026 A', college })).batches[0].id
    const pupil = {
      role: 'Student',
      name: 'New One',
      number: 'N1',
      username: 'newone',
      email: 'new@example.com',
      password: 'Initial-pass-1!',
      college,
      batch,
      department: 'CSE',
      year: '2',
      semester: '3',
      courses: [asha.courses[0]],
      tutors: [tutor.id],
    }
    s = await call('people', pupil)
    assert.match(s.warning, /column is missing/)
    assert.equal(tables.studentprofile.length, 2)
    altered = true
    s = await call('legacy', {})
    assert.equal(s.summary.copied, 1)
    const row = tables.studentprofile.at(-1)
    assert.equal(row.reg_no, 'N1')
    assert.equal(row.batch, '2026 A')
    assert.equal(row.year_of_study, 2)
    assert.equal(row.assigned_tutors, 'Teacher')
    assert(!JSON.stringify(tables.studentprofile).includes('Initial-pass'))
    s = await call('people', { ...asha, batch, department: 'ECE', year: 1, semester: 1 })
    assert.equal(s.warning, undefined)
    assert.equal(tables.studentprofile[0].department, 'ECE')
    assert.equal(tables.studentprofile[0].district, 'Salem')
    await call('people', { ...asha, batch, number: 'REG77' }, 400)
    const coach = {
      role: 'Tutor',
      name: 'Priya',
      number: 'T1',
      username: 'priya.t',
      email: 'p@example.com',
      password: 'Priya@Test2026',
      colleges: [college],
      batches: [batch],
      courses: [asha.courses[0]],
    }
    s = await call('people', coach)
    assert.equal(s.warning, undefined)
    const priya = s.people.find((p) => p.username === 'priya.t')
    const listed = () => tables.login.find((x) => x.username === 'priya.t')
    assert.deepEqual(
      [listed().role, listed().mail_id, listed().user_name],
      ['Tutor', 'p@example.com', 'Priya'],
    )
    assert(tables.login.some((x) => x.username === 'newone' && x.role === 'Student'))
    assert(!JSON.stringify(tables.login).includes('Priya@Test'))
    assert(!('account' in priya))
    s = await call('people', { ...priya, name: 'Priya R', password: '' })
    assert.equal(listed().user_name, 'Priya R')
    assert.equal(tables.login.filter((x) => x.username === 'priya.t').length, 1)
    s = await call('legacy', {})
    assert(!s.summary.notes.join().includes('priya'))
    tables.login.push({ id: 50, username: 'taken', role: 'Tutor', mail_id: 'z@example.com' })
    s = await call('people', { ...coach, username: 'taken', email: 'other@example.com', number: 'T2' })
    assert.match(s.warning, /already exists/)
    await call('remove', { kind: 'people', id: s.people.find((p) => p.number === 'T2').id })
    await call('toggle', { id: priya.id })
    await call('login', { username: 'priya.t', password: listed().password, role: 'Tutor' }, 401)
    await call('toggle', { id: priya.id })
    await call('login', { username: 'priya.t', password: 'Priya@Test2026', role: 'Tutor' })
    await call('login', { username: 'Head', password: 'abc123', role: 'Admin' })
    await call('remove', { kind: 'people', id: priya.id })
    assert.equal(listed(), undefined)
    assert.equal(tables.login.filter((x) => x.username === 'taken').length, 1)
    const added = s.people.find((p) => p.number === 'N1').id,
      due = new Date(Date.now() + 9e8).toISOString()
    s = await call('tasks', { ...quiz, title: 'Changed', questions: [], due, targets: [added] })
    const edited = s.tasks.find((t) => t.id === quiz.id)
    assert.equal(edited.title, 'Module 2 quiz')
    assert.equal(edited.questions.length, 1)
    assert.equal(edited.due, due)
    assert.deepEqual(new Set(edited.targets), new Set([added, asha.id]))
    await call('login', { username: 'REG01', password: 'pupil1', role: 'Student' })
    const own = await call('state', {})
    assert.equal(own.work.length, 3)
    assert.equal(own.certs.length, 2)
    assert(!JSON.stringify(own.tasks).includes('"answer"'))
    await call('legacy', {}, 403)
    await call('login', { username: 'teach', password: 'tutor1', role: 'Tutor' })
    assert.equal((await call('state', {})).tasks.length, 2)
    await call('login', { username: 'Head', password: 'abc123', role: 'Admin' })
    s = await call('people', {
      ...pupil,
      name: 'Clash',
      number: 'X9',
      username: 'clash',
      email: 'c@example.com',
    })
    assert.match(s.warning, /another student/)
    assert.equal(tables.studentprofile[1].student_name, 'Nobody')
  } finally {
    await db.close()
  }
})
