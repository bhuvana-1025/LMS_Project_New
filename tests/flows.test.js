import { test } from 'node:test'
import assert from 'node:assert/strict'
import { postgres } from '../server/node.js'
import { handle } from '../server/handler.js'
test('PostgreSQL • portal and workflow checks', async () => {
  const db = await postgres('memory://')
  try {
    let files = {}
    let io = { ...db, demo: true, put: (k, v) => (files[k] = v), get: (k) => files[k] }
    // Lets another save finish first, as happens when two people save together.
    let clashes = 0
    io.commit = async (rev, ...rest) => {
      if (clashes > 0) {
        clashes--
        await db.commit(rev, [], [])
      }
      return db.commit(rev, ...rest)
    }
    function client(role, username) {
      let cookie = ''
      const call = async (op, p = {}, status = 200) => {
        let r = await handle(
          new Request('http://localhost/api?op=' + op, {
            method: 'POST',
            body: p instanceof Uint8Array ? p : JSON.stringify(p),
            headers: { cookie, 'x-edu': '1' },
          }),
          io,
        )
        if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
        let data = op.startsWith('file') && status === 200 ? await r.text() : await r.json()
        assert.equal(r.status, status, op + ' ' + (data?.error || ''))
        return data
      }
      call.login = (pass = 'Learn@2026!', data = {}, status = 200) =>
        call(
          'login',
          {
            username,
            role,
            password: pass,
            number: '2026001',
            college: 'Chennai Institute of Technology',
            ...data,
          },
          status,
        )
      return call
    }
    let a = client('Admin', 'admin'),
      t = client('Tutor', 'priya'),
      s = client('Student', 'anil')
    await a.login()
    let instructor = await t.login()
    assert(!instructor.people.some((p) => p.id === 's19'))
    let student = await s.login()
    assert(!JSON.stringify(student).includes('"password"'))
    assert(!student.tasks.find((t) => t.id === 'quiz1').questions)
    await t('people', {}, 403)
    await s('progress', { lesson: 'c0l19', done: true }, 403)
    const assignment = {
      course: 'c0',
      type: 'Assignment',
      title: 'Test',
      due: new Date(Date.now() + 3600000).toISOString(),
      targets: ['s0'],
    }
    await t('tasks', { ...assignment, targets: ['s19'] }, 400)
    let task = (await t('tasks', assignment)).tasks.find((x) => x.title === 'Test').id
    assert((await s('state')).tasks.some((x) => x.id === task))
    let f = await s('upload', { name: 'sample.txt', size: 3 })
    await s('chunk&id=' + f.key + '&part=0', new Uint8Array([65, 66, 67]))
    await t('file&id=' + f.key, {}, 403)
    // Assessments stay closed until every video and PDF in the course is complete.
    const complete = async (client, course) => {
      for (const l of (await client('state')).lessons
        .filter((l) => l.course === course)
        .sort((x, y) => x.order - y.order))
        await client('progress', { lesson: l.id, done: true })
    }
    const closed = (await s('state')).tasks.find((x) => x.id === task)
    assert(closed.locked.videos > 0 && closed.description === undefined)
    await s('submit', { task, attachment: f }, 400)
    await complete(s, 'c0')
    assert.equal((await s('state')).tasks.find((x) => x.id === task).locked, undefined)
    await s('submit', { task, attachment: f })
    assert.equal(await t('file&id=' + f.key), 'ABC')
    let w = (await t('state')).work.find((x) => x.task === task)
    await t('grade', { id: w.id, status: 'Resubmit', feedback: 'please retry' })
    await s('submit', { task, notes: 'second' })
    await t('grade', { id: w.id, status: 'Graded', score: 97, feedback: 'Great' })
    assert.equal((await s('state')).work.find((x) => x.task === task).score, 97)
    const quizCourse = (await s('state')).tasks.find((x) => x.id === 'quiz1').course
    await complete(s, quizCourse)
    let quiz = (await s('start', { task: 'quiz1' })).tasks.find((x) => x.id === 'quiz1')
    assert(!quiz.questions[0].answer)
    assert.equal(
      (await s('submit', { task: 'quiz1', answers: { 0: '[]', 1: 'True' } })).work.find(
        (x) => x.task === 'quiz1',
      ).score,
      100,
    )
    let c = (
      await a('certs', {
        targets: ['s0'],
        kind: 'Achievement',
        course: 'c0',
        start: '2026-04-01',
        end: '2026-06-01',
      })
    ).certs.find((x) => x.kind === 'Achievement')
    assert(!(await s('state')).certs.some((x) => x.id === c.id))
    await a('certificate', { ids: [c.id], status: 'Approved' })
    assert((await s('state')).certs.some((x) => x.id === c.id))
    await a('certificate', { ids: [c.id], status: 'Revoked' })
    assert.equal((await s('verify&id=' + c.id)).status, 'Revoked')
    let person = {
      username: 'newuser',
      name: 'New Student',
      role: 'Student',
      college: 'cl1',
      number: '123',
      email: 'new@example.com',
      batch: 'b1',
      courses: ['c0'],
      tutors: ['t0'],
      password: 'Testpass789!',
    }
    const coach0 = (await a('state')).people.find((p) => p.id === 't0')
    let account = (await a('people', person)).people.find((p) => p.username === person.username)
    // Work for a whole course reaches students who join later, and PDFs never block videos.
    const course = coach0.courses[0]
    const later = {
      course,
      title: 'Final',
      type: 'Quiz',
      category: 'Exam',
      auto: true,
      targets: [],
      minutes: 5,
      limit: 1,
      pass: 50,
      due: new Date(Date.now() + 9e8).toISOString(),
      questions: [{ text: 'x', type: 'Descriptive' }],
    }
    await a('tasks', { ...later, auto: false }, 400)
    let exam = (await a('tasks', later)).tasks.find((x) => x.title === 'Final')
    assert.equal(exam.category, 'Exam')
    assert(exam.targets.includes('s0') || exam.targets.length > 0)
    const joined = (
      await a('people', {
        ...person,
        username: 'latecomer',
        number: '125',
        email: 'l@example.com',
        courses: [course],
        tutors: [],
      })
    ).people.find((p) => p.username === 'latecomer')
    exam = (await a('state')).tasks.find((x) => x.id === exam.id)
    assert(exam.targets.includes(joined.id))
    // Tutors see the administrator's exam for their own students, but cannot change it.
    const forTutor = await t('state')
    const shared = forTutor.tasks.find((x) => x.id === exam.id)
    assert(shared && shared.targets.length < exam.targets.length)
    assert(shared.targets.every((x) => forTutor.people.some((p) => p.id === x)))
    await t('tasks', { ...shared, title: 'Changed' })
    let whole = (await a('state')).tasks.find((x) => x.id === exam.id)
    assert.equal(whole.title, 'Changed')
    assert.deepEqual(new Set(whole.targets), new Set(exam.targets))
    // Choosing only some students must not drop the students of other tutors.
    await t('tasks', { ...shared, title: 'Changed', auto: false, targets: [shared.targets[0]] })
    whole = (await a('state')).tasks.find((x) => x.id === exam.id)
    assert(whole.targets.includes(joined.id) && !whole.targets.includes(shared.targets[1]))
    await a('tasks', { ...whole, auto: true })
    // A quiz made by one tutor reaches the whole course, including students of other tutors.
    const made = (await t('tasks', { ...later, title: 'By tutor', category: undefined })).tasks.find(
      (x) => x.title === 'By tutor',
    )
    assert((await a('state')).tasks.find((x) => x.id === made.id).targets.includes(joined.id))
    await a('lessons', { course, title: 'No file', module: 'M', order: 90, kind: 'Document' }, 400)
    await a(
      'lessons',
      {
        course,
        title: 'Notes',
        module: 'M',
        order: 91,
        kind: 'Document',
        url: 'http://x.example/a.pdf',
      },
      400,
    )
    await a('lessons', {
      course,
      title: 'Notes',
      module: 'M',
      order: 91,
      kind: 'Document',
      url: 'https://x.example/a.pdf',
      download: true,
    })
    // Work for one module opens after that module. Exams wait for the whole course.
    const extra = (
      await a('courses', { name: 'Modules', status: 'Published', threshold: 100, sequential: true })
    ).courses.find((c) => c.name === 'Modules').id
    for (const n of [1, 2])
      await a('lessons', { course: extra, title: 'V' + n, module: 'Module ' + n + ': Part', order: n })
    for (const n of [1, 2])
      await a('tasks', {
        ...later,
        course: extra,
        category: undefined,
        title: 'Q' + n,
        module: 'module ' + n,
      })
    await a('tasks', { ...later, course: extra, title: 'E', module: 'Module 1' })
    const step = (
      await a('people', {
        ...person,
        username: 'stepper',
        number: '126',
        email: 's@example.com',
        courses: [extra],
        tutors: [],
      })
    ).people.length
    assert(step)
    const pace = client('Student', 'stepper')
    const open = (d) => d.tasks.filter((x) => !x.locked).map((x) => x.title)
    let now = await pace.login(person.password, { number: '126' })
    assert.deepEqual(open(now), [])
    const [v1, v2] = now.lessons
    assert(v2.locked)
    now = await pace('progress', { lesson: v1.id, done: true })
    assert.deepEqual(open(now), ['Q1'])
    assert(!now.lessons[1].locked)
    await pace('start', { task: now.tasks.find((x) => x.title === 'E').id }, 400)
    // A save that meets another save starts again by itself, and is kept once.
    clashes = 3
    now = await pace('progress', { lesson: v2.id, done: true })
    assert.equal(clashes, 0)
    assert.equal(now.progress[0].done.filter((x) => x === v2.id).length, 1)
    clashes = 99
    await pace('progress', { lesson: v2.id, position: 1 }, 409)
    clashes = 0
    // Problems from every page reach the Admin, and only the Admin.
    await pace('problem', {
      page: 'Courses',
      action: 'open page',
      message: 'Broken',
      detail: 'x'.repeat(9000),
    })
    await pace.login('Wrong-password-1', { number: '126' }, 401)
    await pace('problems', {}, 403)
    const { problems } = await a('problems')
    const found = (text) => problems.find((x) => x.message.includes(text))
    assert.equal(found('very busy').kind, 'App error')
    assert.deepEqual([found('Broken').page, found('Broken').detail.length], ['Courses', 3000])
    assert.equal(found('Check your portal').detail, 'Wrong password.')
    assert.ok(!JSON.stringify(problems).includes('Wrong-password-1'))
    assert.deepEqual(open(now).sort(), ['Q1', 'Q2'])
    // The exam waits for every quiz and assignment too.
    const exam2 = () => now.tasks.find((x) => x.title === 'E')
    assert.deepEqual(exam2().locked, { videos: 0, pdfs: 0, quizzes: 2, assignments: 0, unchecked: 0 })
    await a('tasks', {
      ...later,
      course: extra,
      category: undefined,
      type: 'Assignment',
      title: 'A',
      questions: undefined,
      module: 'Module 1',
    })
    for (const n of ['Q1', 'Q2']) {
      await pace('start', { task: exam2().id }, 400)
      const task = now.tasks.find((x) => x.title === n).id
      await pace('start', { task })
      now = await pace('submit', { task, answers: { 0: 'text' } })
    }
    assert.deepEqual(exam2().locked, { videos: 0, pdfs: 0, quizzes: 0, assignments: 1, unchecked: 0 })
    now = await pace('submit', { task: now.tasks.find((x) => x.title === 'A').id, notes: 'Done' })
    assert.deepEqual(exam2().locked, { videos: 0, pdfs: 0, quizzes: 0, assignments: 0, unchecked: 1 })
    await pace('start', { task: exam2().id }, 400)
    const handed = now.work.find((w) => w.task === now.tasks.find((x) => x.title === 'A').id)
    await a('grade', { id: handed.id, status: 'Resubmit', feedback: 'Again' })
    now = await pace('state')
    assert.equal(exam2().locked.assignments, 1)
    now = await pace('submit', { task: handed.task, notes: 'Done again' })
    await a('grade', { id: handed.id, status: 'Graded', score: 70 })
    now = await pace('state')
    assert.equal(exam2().locked, undefined)
    // The next course opens after the certificate, and a completed course is never given again.
    const everyone = (await a('state')).people
    const stepper = everyone.find((p) => p.username === 'stepper')
    const guide = everyone.find((p) => p.id === 't0')
    const give = (course, code) => a('assign', { tutor: 't0', course, ids: [stepper.id] }, code)
    const edit = (p, code) => a('people', { ...p, password: undefined }, code)
    await edit({ ...guide, courses: [...guide.courses, extra] })
    assert.match((await give(guide.courses[0], 400)).error, /still taking Modules/)
    await edit({ ...stepper, courses: [guide.courses[0]] }, 400)
    // The certificate also needs a passed exam. A failed exam can be taken again.
    const draft = async () =>
      (await a('state')).certs.find((c) => c.user === stepper.id && c.course === extra)
    const final = now.tasks.find((x) => x.title === 'E')
    const sit = async (score) => {
      await pace('start', { task: final.id })
      await pace('submit', { task: final.id, answers: { 0: 'text' } })
      const paper = (await a('state')).work.find((w) => w.task === final.id && w.status === 'Submitted')
      await a('grade', { id: paper.id, status: 'Graded', score })
    }
    assert.equal(await draft(), undefined)
    await a('certs', {
      targets: [stepper.id],
      course: extra,
      kind: 'Course Completion',
      duration: '1',
      start: '2026-01-01',
      end: '2026-01-02',
    })
    const early = await draft()
    assert.match(
      (await a('certificate', { ids: [early.id], status: 'Approved' }, 400)).error,
      /not passed E/,
    )
    await sit(20)
    await pace('start', { task: final.id }, 400)
    const paper = (await a('state')).tasks.find((x) => x.id === final.id)
    await a('tasks', { ...paper, limit: 2, pass: 1 })
    assert.equal((await a('state')).tasks.find((x) => x.id === final.id).pass, 50)
    const taught = (await a('state')).people.find((p) => p.id === stepper.id)
    await edit({ ...taught, tutors: [guide.id] })
    await sit(80)
    const award = (await a('state')).certs.find((c) => c.user === stepper.id && c.course === extra)
    assert.equal(award.status, 'Pending')
    // The student's own tutor approves it. Other tutors cannot see it, and only an Admin revokes.
    assert.ok((await t('state')).news.some((n) => n.title === 'Certificate to approve'))
    await t('certificate', { ids: [award.id], status: 'Revoked' }, 403)
    const owner = (await a('state')).people.find((p) => p.id === stepper.id)
    await edit({ ...owner, tutors: [] })
    assert.ok(!(await t('state')).certs.some((c) => c.id === award.id))
    await t('certificate', { ids: [award.id], status: 'Approved' }, 403)
    await edit(owner)
    await t('certificate', { ids: [award.id], status: 'Approved' })
    assert.match((await give(extra, 400)).error, /already completed Modules/)
    await give(guide.courses[0])
    // A tutor needs only the course, whatever the student's college and batch are.
    const away = (await a('state')).batches.find((b) => b.id !== stepper.batch)
    await edit({
      ...guide,
      courses: [...guide.courses, extra],
      batches: [away.id],
      colleges: [away.college],
    })
    const linked = await a('assign', {
      ids: [stepper.id],
      course: guide.courses[0],
      tutor: guide.id,
      replace: true,
    })
    assert.deepEqual(linked.people.find((p) => p.id === stepper.id).tutors, [guide.id])
    assert.ok((await t('state')).people.some((p) => p.id === stepper.id))
    const moved = (await a('state')).people.find((p) => p.id === stepper.id)
    assert.deepEqual(moved.courses, [guide.courses[0]])
    assert.deepEqual(
      moved.history.map((h) => h.course),
      [extra],
    )
    await edit({ ...moved, courses: [extra] }, 400)
    // A wrong course can be corrected for one student until it is started. The tutor is optional.
    const single = (course, more, code) =>
      a('assign', { course, ids: [stepper.id], replace: true, ...more }, code)
    if (guide.courses[1]) {
      await single(guide.courses[1], { tutor: 't0' })
      await single(guide.courses[0], {})
      const plain = (await a('state')).people.find((p) => p.id === stepper.id)
      assert.deepEqual([plain.courses, plain.tutors], [[guide.courses[0]], []])
    }
    await single(extra, {}, 400)
    await single('missing', {}, 400)
    // A former student stays with the tutor, for the completed course only.
    await single(guide.courses[0], {})
    const kept = await t('state')
    const former = kept.people.find((p) => p.id === stepper.id)
    assert.deepEqual([former.former, former.past, former.courses], [true, [extra], []])
    assert.ok(kept.certs.some((c) => c.id === award.id))
    assert.ok(kept.work.some((w) => w.user === stepper.id && w.task === final.id))
    assert.ok(!kept.progress.some((r) => r.user === stepper.id && r.course !== extra))
    // The Admin can still edit a student who has a completed course.
    const again = (await a('state')).people.find((p) => p.id === stepper.id)
    await edit({ ...again, mobile: '9999999999' })
    assert.equal((await a('state')).people.find((p) => p.id === stepper.id).history.length, 1)
    await single(guide.courses[0], { tutor: 't0' })
    now = await pace('state')
    assert.equal(now.courses.length, 2)
    assert.equal(now.certs.length, 1)
    let late = client('Student', 'latecomer')
    let seen = await late.login(person.password, { number: '125' })
    assert.equal(seen.lessons.find((l) => l.title === 'Notes').locked, undefined)
    assert(seen.tasks.some((x) => x.id === exam.id && !x.questions))
    assert(seen.tasks.some((x) => x.title === 'By tutor'))
    await late('tasks', { ...later, title: 'No' }, 403)
    let fresh = client('Student', 'newuser')
    await fresh.login(person.password, { number: '123' })
    const coach = (await a('state')).people.find((p) => p.id === 't0')
    const mate = (
      await a('people', {
        ...person,
        username: 'mate',
        number: '124',
        email: 'm@example.com',
        courses: [],
        tutors: [],
      })
    ).people.find((p) => p.username === 'mate')
    await t('assign', { tutor: 't0', course: coach.courses[0], ids: [mate.id] }, 403)
    await a('assign', { tutor: 't0', course: 'missing', ids: [mate.id] }, 400)
    await a('assign', { tutor: 't0', course: coach.courses[0], ids: [] }, 400)
    let given = (await a('assign', { tutor: 't0', course: coach.courses[0], ids: [mate.id] })).people
    given = given.find((p) => p.id === mate.id)
    assert.deepEqual([given.tutors, given.courses], [['t0'], [coach.courses[0]]])
    // One course at a time.
    await a('people', { ...given, courses: coach.courses.slice(0, 2) }, 400)
    if (coach.courses[1])
      await a('assign', { tutor: 't0', course: coach.courses[1], ids: [mate.id] }, 400)
    await a('toggle', { id: account.id })
    await fresh('state', {}, 401)
  } finally {
    await db.close()
  }
})
