// Clears the course data of every student, keeps their accounts, then gives each student one course.
// Colleges and batches belong to students only, so they are also removed from tutors.
// npm run reset:students             clears and assigns
// npm run reset:students -- empty    clears only, so courses can be assigned in the app
import { mkdir, writeFile } from 'node:fs/promises'
import { createInterface } from 'node:readline/promises'
import { postgres } from '../server/node.js'
import { includeEveryone } from '../server/actions.js'
import { collections, empty } from '../server/seed.js'
const stop = (message) => {
  console.error('\nNothing was changed: ' + message + '\n')
  process.exit(1)
}
if (!process.env.DATABASE_URL) stop('DATABASE_URL is empty in the .env file.')
const assigning = !process.argv.includes('empty')
const automatic =
  /^(New course enrolment|Quiz result|Certificate available|Results published|Resubmission requested)$| assigned$/
let db
try {
  db = await postgres()
  const { rev, rows } = await db.load(),
    d = empty(),
    before = new Map(rows.map((r) => [r.id, r.data]))
  for (const r of rows) d[r.id.split(':')[0]].push(JSON.parse(r.data))
  const students = d.people
      .filter((p) => p.role === 'Student')
      .sort((a, b) => String(a.number).localeCompare(String(b.number), 'en', { numeric: true })),
    ids = new Set(students.map((s) => s.id)),
    belongs = (r) => ids.has(r.user)
  if (!students.length) stop('there are no students.')
  const count = (k) => d[k].filter(belongs).length
  console.log(
    '\nThis clears, for all ' +
      students.length +
      ' students:\n  course and tutor assignments\n  ' +
      count('progress') +
      ' course progress records\n  ' +
      count('work') +
      ' quiz, exam and assignment results\n  ' +
      count('certs') +
      ' certificates\n  ' +
      count('attendance') +
      ' attendance records\nand the college and batch of every tutor.\n\nKept: student logins and details, tutors, colleges, batches, courses, videos, PDFs,\nquizzes, exams and assignments.\n',
  )
  const input = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await input.question('Type yes to continue: ')
  input.close()
  if (answer.trim().toLowerCase() !== 'yes') stop('you did not type yes.')
  await mkdir('.local', { recursive: true })
  const copy = '.local/before-reset-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json'
  await writeFile(copy, JSON.stringify(rows.filter((r) => !/^(tokens|resets|attempts):/.test(r.id))))
  for (const k of ['progress', 'work', 'certs', 'attendance']) d[k] = d[k].filter((r) => !belongs(r))
  d.log = d.log.filter((r) => !(belongs(r) && r.action === 'Study'))
  d.news = d.news.filter(
    (n) =>
      n.title !== 'Certificate to approve' &&
      !(automatic.test(n.title) && n.targets.every((t) => ids.has(t))),
  )
  for (const s of students) {
    s.courses = []
    s.tutors = []
    delete s.history
  }
  for (const t of d.people.filter((p) => p.role === 'Tutor')) {
    delete t.colleges
    delete t.batches
  }
  // Assessments belong to the whole course.
  for (const t of d.tasks) {
    t.targets = []
    t.auto = true
  }
  for (const c of d.classes) {
    c.joined = {}
    c.targets = []
    c.auto = true
  }
  const total = new Map(),
    left = []
  if (assigning)
    for (const s of students) {
      const choices = d.people
        .filter((t) => t.role === 'Tutor' && t.active)
        .flatMap((t) =>
          t.courses
            .map((id) => d.courses.find((c) => c.id === id))
            .filter((c) => c?.status === 'Published')
            .map((c) => ({ t, c, key: c.name + '\t' + t.name })),
        )
      if (!choices.length) {
        left.push(s.name + ' (' + s.number + ')')
        continue
      }
      // Share the students evenly between the courses their tutors teach.
      const pick = choices.reduce((a, b) => ((total.get(b.key) || 0) < (total.get(a.key) || 0) ? b : a))
      total.set(pick.key, (total.get(pick.key) || 0) + 1)
      s.courses = [pick.c.id]
      s.tutors = [pick.t.id]
    }
  includeEveryone(d, [...d.tasks, ...d.classes])
  const after = new Map(
    collections.flatMap((k) => d[k].map((r) => [k + ':' + r.id, JSON.stringify(r)])),
  )
  await db.commit(
    rev,
    [...after].filter(([id, data]) => before.get(id) !== data),
    [...before.keys()].filter((id) => !after.has(id)),
  )
  console.log('\nDone. A backup of the earlier data is in ' + copy)
  if (total.size)
    console.table(
      [...total].map(([key, n]) => {
        const [course, tutor] = key.split('\t')
        return { Course: course, Tutor: tutor, Students: n }
      }),
    )
  if (left.length)
    console.log(
      left.length +
        ' students have no course yet, because no tutor teaches a published course:\n  ' +
        left.join(', '),
    )
  if (!assigning) console.log('Assign courses in the app: Students > Assign course.')
  console.log()
} catch (e) {
  stop(e.code === '23505' ? 'the app was saving at the same moment. Run this again.' : e.message)
} finally {
  await db?.close()
}
