import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scope } from '../server/access.js'
import { empty } from '../server/seed.js'
test('A student with several old courses can open only the current one and completed ones', () => {
  const student = {
    id: 's',
    role: 'Student',
    courses: ['a', 'b', 'x'],
    tutors: [],
    batches: [],
    colleges: [],
  }
  const d = {
    ...empty(),
    settings: [{ id: 'design' }],
    people: [student],
    courses: ['a', 'b', 'x', 'z'].map((id) => ({ id, name: id, status: 'Published' })),
    lessons: ['a', 'b', 'x'].map((course) => ({ id: 'l' + course, course, order: 1, download: true })),
    progress: [{ id: 'p', user: 's', course: 'b', done: ['lb'], positions: {} }],
    certs: [{ id: 'c', user: 's', course: 'x', kind: 'Course Completion', status: 'Approved' }],
  }
  const seen = () => scope(d, student)
  assert.deepEqual(
    seen().courses.map((c) => c.id),
    ['b', 'x'],
  )
  assert.deepEqual(
    seen().lessons.map((l) => l.id),
    ['lb', 'lx'],
  )
  assert.deepEqual(seen().me.courses, ['b', 'x'])
  d.certs.push({ id: 'c2', user: 's', course: 'b', kind: 'Course Completion', status: 'Approved' })
  assert.deepEqual(
    seen().courses.map((c) => c.id),
    ['a', 'b', 'x'],
  )
})
