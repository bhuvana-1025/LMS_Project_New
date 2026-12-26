import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handle } from '../server/handler.js'
import { postgres } from '../server/node.js'
test('Fresh production installation, invitations, timed assessment, attendance, reset and automatic award', async () => {
  let db = await postgres('memory://'),
    mail = [],
    io = {
      ...db,
      demo: false,
      origin: 'https://edu.example',
      secure: true,
      admin: {
        name: 'Head',
        email: 'admin@example.com',
        username: 'director',
        password: 'example-123-password',
      },
      send: async (...args) => {
        mail.push(args)
      },
    }
  try {
    function client() {
      let cookie = ''
      return async (op, p = {}, code = 200) => {
        const r = await handle(
          new Request(io.origin + '/api?op=' + op, {
            method: 'POST',
            body: JSON.stringify(p),
            headers: { 'x-edu': '1', cookie },
          }),
          io,
        )
        if (r.headers.has('set-cookie')) cookie = r.headers.get('set-cookie').split(';')[0]
        const data = await r.json()
        assert.equal(r.status, code, op + ' ' + (data.error || ''))
        return data
      }
    }
    let a = client(),
      t = client(),
      s = client()
    assert.equal((await a('state', {}, 401)).demo, false)
    assert.equal((await a('login', { ...io.admin, role: 'Admin' })).people.length, 1)
    let college = (await a('colleges', { name: 'NGL School' })).colleges[0].id
    let batch = (await a('batches', { name: 'One', college })).batches[0].id
    let course = (
      await a('courses', {
        name: 'Design',
        status: 'Published',
        duration: '3 days',
        threshold: 100,
        sequential: true,
      })
    ).courses[0].id
    let lesson = (await a('lessons', { course, title: 'Design practice', module: 'Start', order: 1 }))
      .lessons[0].id
    let tutor = {
      name: 'Teaching Assistant',
      username: 'assistant',
      email: 'teacher@example.com',
      password: 'teacher-123-password',
      role: 'Tutor',
      batches: [batch],
      colleges: [college],
      courses: [course],
      number: 'T01',
    }
    let teacher = (await a('people', tutor)).people.find((r) => r.role === 'Tutor').id
    let pupil = {
      username: 'student123',
      password: 'student-123-password',
      name: 'Learner',
      email: 'learner@example.com',
      number: 'R01',
      college,
      batch,
      courses: [course],
      tutors: [teacher],
      role: 'Student',
    }
    let user = (await a('import', { rows: [pupil] })).people.find((r) => r.role === 'Student').id
    await t('login', tutor)
    await s('login', { ...pupil, college: 'NGL School' })
    let quiz = {
      course,
      title: 'Quick test',
      type: 'Quiz',
      questions: [{ text: 'Why?', type: 'Short answer' }],
      targets: [user],
      minutes: 1,
      pass: 60,
      limit: 1,
      due: new Date(Date.now() + 3600000).toISOString(),
    }
    let task = (await t('tasks', quiz)).tasks[0].id
    await s('start', { task }, 400)
    let session = (
      await t('classes', {
        course,
        title: 'Meet',
        targets: [user],
        at: new Date().toISOString(),
        duration: 60,
        url: 'https://meet.example.com/class',
      })
    ).classes[0].id
    await s('join', { id: session })
    const own = (x) => x.attendance.find((r) => r.session === session && r.user === user)
    assert.equal(own(await a('state')).status, 'Present')
    // Whole-course classes: the link stays hidden until 10 minutes before the start.
    const meet = async (minutes) =>
      (
        await t('classes', {
          course,
          title: 'In ' + minutes,
          auto: true,
          targets: [],
          at: new Date(Date.now() + minutes * 60000).toISOString(),
          duration: 60,
          url: 'https://meet.example.com/class',
        })
      ).classes.find((c) => c.title === 'In ' + minutes)
    const [distant, soon, late] = [await meet(30), await meet(9), await meet(-20)]
    assert.deepEqual(distant.targets, [user])
    const seen = (await s('state')).classes
    assert.deepEqual(
      [seen.find((c) => c.id === distant.id).url, seen.find((c) => c.id === distant.id).linked],
      [undefined, true],
    )
    assert.ok(seen.find((c) => c.id === soon.id).url)
    await s('join', { id: distant.id }, 400)
    await s('join', { id: soon.id })
    await s('join', { id: late.id })
    const status = (await a('state')).attendance
    assert.equal(status.find((r) => r.session === soon.id).status, 'Present')
    assert.equal(status.find((r) => r.session === late.id).status, 'Late')
    // When a class ends, whoever did not join is absent. A class nobody joined is left alone.
    const twin = (await a('state')).people.find((x) => x.id === user)
    const absentee = (
      await a('people', {
        ...twin,
        id: undefined,
        name: 'Second Student',
        username: 'second',
        number: 'S-2',
        email: 'second@example.com',
        password: 'Second-pass-1',
      })
    ).people.find((x) => x.username === 'second').id
    const live = (await a('state')).classes.find((c) => c.id === late.id)
    assert.ok(live.targets.includes(absentee))
    const of = async (id, who) =>
      (await a('state')).attendance.find((r) => r.session === id && r.user === who)?.status
    assert.equal(await of(late.id, absentee), undefined)
    const { url, course: sameCourse, title, at } = live
    await t('classes', {
      id: late.id,
      url,
      course: sameCourse,
      title,
      at,
      auto: true,
      targets: [],
      duration: 15,
    })
    assert.equal(await of(late.id, absentee), 'Absent')
    assert.equal(await of(late.id, user), 'Late')
    const quiet = await meet(-90)
    assert.equal(await of(quiet.id, absentee), undefined)
    await t('mark', { session: late.id, marks: { [absentee]: 'Present' } })
    assert.equal(await of(late.id, absentee), 'Present')
    await a('remove', { kind: 'people', id: absentee })
    await a('remove', { kind: 'classes', id: quiet.id })
    for (const c of [distant, soon, late]) await a('remove', { kind: 'classes', id: c.id })
    let record = (await t('mark', { session, marks: { [user]: 'Absent' } })).attendance[0]
    assert.equal(record.status, 'Absent')
    await s('progress', { lesson, done: true })
    await s('start', { task })
    await s('submit', { task, answers: { 0: 'Example' } })
    let work = (await t('state')).work[0]
    assert.equal(work.status, 'Submitted')
    await t('grade', { id: work.id, status: 'Graded', score: 74 })
    await s('start', { task }, 400)
    assert.equal((await a('state')).certs.length, 0)
    await s('correction', { id: record.id, reason: 'Checked in', status: 'Present' })
    await a('decision', { id: record.id, accept: true })
    let award = (await a('state')).certs[0]
    assert.equal(award.status, 'Pending')
    await a('certificate', { ids: [award.id], status: 'Approved' })
    assert.equal((await s('state')).certs.length, 1)
    await s('forgot', { username: pupil.username })
    let secret = new URL(mail.at(-1)[2]).searchParams.get('reset')
    await s('reset', { secret, password: 'Replacement-456!' })
    await s('state', {}, 401)
    await s('reset', { secret, password: 'Replacement-789!' }, 403)
    await s('login', { ...pupil, college: 'NGL School', password: 'Replacement-456!' })
  } finally {
    await db.close()
  }
})
