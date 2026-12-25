import { test } from 'node:test'
import assert from 'node:assert/strict'
import { postgres } from '../server/node.js'
import { handle } from '../server/handler.js'
test('PostgreSQL • portal and workflow checks', async () => {
  const db = await postgres('memory://')
  try {
    let files = {}
    let io = { ...db, demo: true, put: (k, v) => (files[k] = v), get: (k) => files[k] }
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
    await s('submit', { task, attachment: f })
    assert.equal(await t('file&id=' + f.key), 'ABC')
    let w = (await t('state')).work.find((x) => x.task === task)
    await t('grade', { id: w.id, status: 'Resubmit', feedback: 'please retry' })
    await s('submit', { task, notes: 'second' })
    await t('grade', { id: w.id, status: 'Graded', score: 97, feedback: 'Great' })
    assert.equal((await s('state')).work.find((x) => x.task === task).score, 97)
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
    let account = (await a('people', person)).people.find((p) => p.username === person.username)
    let fresh = client('Student', 'newuser')
    await fresh.login(person.password, { number: '123' })
    await a('toggle', { id: account.id })
    await fresh('state', {}, 401)
  } finally {
    await db.close()
  }
})
