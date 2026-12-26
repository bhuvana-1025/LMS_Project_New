export const uid = () => crypto.randomUUID()
export const now = () => new Date().toISOString()
export const get = (list, id) => list?.find((x) => x.id === id)
export const check = (ok, msg = 'You do not have permission for this action.', status = 403) => {
  if (!ok) throw Object.assign(new Error(msg), { status })
}
export const valid = (ok, msg = 'Check the required fields and try again.') => check(ok, msg, 400)
export const fields = (source, list) =>
  Object.fromEntries(
    list
      .split(' ')
      .filter((k) => Object.hasOwn(source, k))
      .map((k) => [k, source[k]]),
  )
// "Module 2" and "Module 2: Charts" are the same module.
const moduleKey = (x) => {
  const name = String(x || '')
    .trim()
    .toLowerCase()
  return name.match(/^module\s*\d+/)?.[0].replace(/\s+/g, ' ') || name
}
// The videos and PDFs that a student must still finish before starting an assessment.
// Work for a module needs that module. Exams need the whole course, with its quizzes and assignments.
export function remaining(d, user, task) {
  const all = d.lessons.filter((l) => l.course === task.course),
    key = task.category === 'Exam' ? '' : moduleKey(task.module),
    own = key ? all.filter((l) => moduleKey(l.module) === key) : []
  const done = d.progress.find((p) => p.user === user && p.course === task.course)?.done || []
  const left = (own.length ? own : all).filter((l) => !done.includes(l.id))
  const pdfs = left.filter((l) => l.kind === 'Document').length
  // An assignment counts after the tutor has marked it. A quiz counts once it is submitted.
  // An exam that the student has already started stays open.
  const state = (t) => d.work.find((w) => w.task === t.id && w.user === user)?.status
  const undone =
    task.category === 'Exam' && !state(task)
      ? d.tasks.filter(
          (t) =>
            t.course === task.course &&
            t.category !== 'Exam' &&
            t.targets.includes(user) &&
            !d.work.some(
              (w) =>
                w.task === t.id &&
                w.user === user &&
                (w.status === 'Graded' || (w.status === 'Submitted' && t.type === 'Quiz')),
            ),
        )
      : []
  const quizzes = undone.filter((t) => t.type === 'Quiz').length
  const unchecked = undone.filter((t) => t.type !== 'Quiz' && state(t) === 'Submitted').length
  return {
    videos: left.length - pdfs,
    pdfs,
    quizzes,
    assignments: undone.length - quizzes - unchecked,
    unchecked,
  }
}
// The exams of a course that a student has not passed yet. The best attempt counts.
export const examsLeft = (d, user, course) =>
  d.tasks.filter(
    (t) =>
      t.category === 'Exam' &&
      t.course === course &&
      t.targets.includes(user) &&
      !d.work.some(
        (w) => w.task === t.id && w.user === user && w.status === 'Graded' && w.score >= t.pass,
      ),
  )
// A course is completed when its completion certificate is approved.
export const certified = (d, user, course) =>
  d.certs.some(
    (c) =>
      c.user === user &&
      c.course === course &&
      c.kind === 'Course Completion' &&
      c.status === 'Approved',
  )
// A student studies one course at a time. If older records hold several, the furthest one is
// current and the others wait until its certificate is approved.
export function currentCourse(d, s) {
  const done = (id) => d.progress.find((p) => p.user === s.id && p.course === id)?.done.length || 0
  return s.courses
    .filter((id) => get(d.courses, id)?.status === 'Published' && !certified(d, s.id, id))
    .reduce((best, id) => (best === undefined || done(id) > done(best) ? id : best), undefined)
}
// A class opens 10 minutes early. Joining later than 10 minutes after the start is late.
export const early = 600000
export const joinable = (c, time = Date.now()) =>
  !!c.url && time >= Date.parse(c.at) - early && time < Date.parse(c.at) + 60000 * c.duration
// Courses that a student completed with this tutor before moving on to another tutor.
const taught = (s, tutor) =>
  (s.history || [])
    .filter((h) =>
      h.tutors
        ? h.tutors.includes(tutor.id)
        : tutor.courses.includes(h.course) && h.tutor?.split(', ').includes(tutor.name),
    )
    .map((h) => h.course)
export function scope(d, u) {
  const A = u.role === 'Admin',
    T = u.role === 'Tutor',
    S = u.role === 'Student',
    self = (p) => p.id === u.id
  const roster = (p) => A || self(p) || (T && p.role === 'Student' && p.tutors.includes(u.id))
  const current = S && currentCourse(d, u),
    demo = !!d.settings[0]?.demo
  const courses = d.courses.filter(
    (c) =>
      A ||
      (u.courses.includes(c.id) && (!S || c.id === current || (demo && c.status === 'Published'))) ||
      // Completed courses stay in the student's profile.
      (S && certified(d, u.id, c.id)),
  )
  const course = (id) => !!get(courses, id)
  const people = d.people
    .filter(
      (p) =>
        roster(p) ||
        (S && u.tutors.includes(p.id) && p.role === 'Tutor') ||
        (T && p.role === 'Student' && taught(p, u).length),
    )
    .map((p) => {
      if (!A && !self(p) && p.role === 'Tutor')
        return fields(p, 'id name role photo specialisation courses')
      let { password, mirror, seen, account, listed, ...person } = p
      if (T && !self(p)) {
        const past = taught(p, u)
        // A former student stays visible, but only for the courses completed with this tutor.
        if (!roster(p))
          return {
            ...person,
            courses: [],
            tutors: [],
            history: person.history.filter((h) => past.includes(h.course)),
            past,
            former: true,
          }
        return { ...person, courses: person.courses.filter(course), tutors: [u.id], past }
      }
      if (A && p.role === 'Student') return { ...person, past: (p.history || []).map((h) => h.course) }
      return S && self(p) ? { ...person, courses: person.courses.filter(course) } : person
    })
  const user = (id) => !!get(people, id) && (T || A || id === u.id)
  // For a former student, a tutor sees only the courses they completed together.
  const seen = (id, course) =>
    user(id) && (!get(people, id).former || get(people, id).past.includes(course))
  const targets = (r) =>
    A ||
    (course(r.course) &&
      (T
        ? r.author === u.id
        : r.targets.includes(u.id) &&
          (u.tutors.includes(r.author) || get(d.people, r.author)?.role === 'Admin')))
  const audience = (r) =>
    A
      ? r
      : {
          ...r,
          joined: Object.fromEntries(
            Object.entries(r.joined || {}).filter(([id]) => seen(id, r.course)),
          ),
          targets: r.targets.filter((id) => seen(id, r.course)),
        }
  // Assessments belong to the course: every tutor of the course shares them.
  const assessment = (t) => A || (course(t.course) && (T || t.targets.includes(u.id)))
  const tasks = d.tasks.filter(assessment).map(audience),
    classes = d.classes.filter(targets).map(audience)
  const groups = (key) =>
    d[key].filter((g) => A || people.some((p) => p[key === 'batches' ? 'batch' : 'college'] === g.id))
  const progress = d.progress.filter((r) => seen(r.user, r.course) && course(r.course))
  const work = d.work
    .filter((r) => get(tasks, r.task) && seen(r.user, get(tasks, r.task).course))
    .map((w) =>
      S && w.status !== 'Graded'
        ? fields(w, 'id task user status notes attachment created started answers order')
        : w,
    )
  return {
    me: get(people, u.id),
    people,
    colleges: groups('colleges'),
    batches: groups('batches'),
    courses,
    lessons: d.lessons
      .filter((r) => course(r.course))
      .map((l) => {
        if (!S) return l
        // Only videos follow an order. PDFs are always open.
        const video = (v) => v.kind !== 'Document'
        const prev = d.lessons.filter((v) => v.course === l.course && v.order < l.order && video(v))
        if (
          video(l) &&
          get(courses, l.course).sequential &&
          prev.some((v) => !progress.find((p) => p.course === l.course)?.done.includes(v.id))
        )
          return { ...fields(l, 'id title course chapter module order'), locked: true }
        if (!l.download) {
          const { attachment, ...copy } = l
          return copy
        }
        return l
      }),
    // Students get the meeting link when the class opens.
    classes: S
      ? classes.map((c) => (joinable(c) ? c : { ...c, url: undefined, linked: !!c.url }))
      : classes,
    tasks: S
      ? tasks.map((t) => {
          if (work.some((w) => w.task === t.id))
            return { ...t, questions: t.questions?.map((q) => fields(q, 'text type options')) }
          // Work that has not been started opens after its videos and PDFs are done.
          const locked = remaining(d, u.id, t)
          if (Object.values(locked).some(Boolean))
            return {
              ...fields(
                t,
                'id type category title course module due targets minutes limit pass created',
              ),
              locked,
            }
          return { ...t, questions: undefined }
        })
      : tasks,
    work,
    progress,
    attendance: d.attendance.filter(
      (r) => seen(r.user, get(classes, r.session)?.course) && (!r.session || get(classes, r.session)),
    ),
    // Tutors also see the certificates of their own students, to approve them.
    certs: d.certs.filter(
      (c) =>
        A ||
        (c.user === u.id && c.status === 'Approved') ||
        (T && c.user !== u.id && seen(c.user, c.course) && course(c.course)),
    ),
    news: d.news.filter((n) => A || n.author === u.id || n.targets.includes(u.id)).map(audience),
    reads: d.reads.filter((x) => x.user === u.id),
    log: d.log.filter((x) => A || (x.user === u.id && x.action === 'Study')).slice(-1000),
    settings: d.settings,
  }
}
export function automatic(d) {
  const cfg = d.settings[0]
  if (Number(cfg.tutorMinimum) > 0) {
    for (const p of d.people.filter((p) => p.role === 'Tutor'))
      for (const course of p.courses) {
        let sessions = d.classes
          .filter(
            (x) =>
              x.author === p.id &&
              x.course === course &&
              Date.parse(x.at) + 60000 * x.duration < Date.now() &&
              d.attendance.some(
                (a) => a.session === x.id && a.user === p.id && ['Present', 'Late'].includes(a.status),
              ),
          )
          .sort((a, b) => a.at.localeCompare(b.at))
        if (
          sessions.length < cfg.tutorMinimum ||
          !sessions.length ||
          d.certs.some(
            (x) => x.user === p.id && x.course === course && x.kind === 'Training Completion',
          )
        )
          continue
        d.certs.push({
          id: 'NGL-' + uid().toUpperCase(),
          user: p.id,
          course,
          kind: 'Training Completion',
          status: 'Pending',
          duration: sessions.reduce((sum, x) => sum + Number(x.duration), 0) + ' minutes',
          start: sessions[0].at,
          end: sessions.at(-1).at,
          created: now(),
        })
      }
  }
  for (const p of d.progress) {
    const c = get(d.courses, p.course),
      person = get(d.people, p.user)
    if (!c || !person?.courses?.includes(c.id) || c.status !== 'Published') continue
    const list = d.lessons.filter((l) => l.course === c.id),
      att = d.attendance.filter((a) => a.user === p.user && get(d.classes, a.session)?.course === c.id)
    if (
      !list.length ||
      (100 * list.filter((l) => p.done.includes(l.id)).length) / list.length < c.threshold
    )
      continue
    if (examsLeft(d, p.user, p.course).length) continue
    if (
      att.length &&
      (100 * att.filter((a) => ['Present', 'Late'].includes(a.status)).length) / att.length <
        cfg.minimum
    )
      continue
    if (
      d.certs.some((x) => x.user === p.user && x.course === p.course && x.kind === 'Course Completion')
    )
      continue
    d.certs.push({
      id: 'NGL-' + uid().toUpperCase(),
      user: p.user,
      course: p.course,
      kind: 'Course Completion',
      status: 'Pending',
      duration: c.duration,
      start: person.created,
      end: now(),
      created: now(),
    })
  }
}
