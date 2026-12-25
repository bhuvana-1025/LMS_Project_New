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
export function scope(d, u) {
  const A = u.role === 'Admin',
    T = u.role === 'Tutor',
    S = u.role === 'Student',
    self = (p) => p.id === u.id
  const roster = (p) =>
    A ||
    self(p) ||
    (T &&
      p.role === 'Student' &&
      p.tutors.includes(u.id) &&
      (!u.batches.length || u.batches.includes(p.batch)) &&
      (!u.colleges.length || u.colleges.includes(p.college)))
  const courses = d.courses.filter(
    (c) => A || (u.courses.includes(c.id) && (!S || c.status === 'Published')),
  )
  const course = (id) => !!get(courses, id)
  const people = d.people
    .filter((p) => roster(p) || (S && u.tutors.includes(p.id) && p.role === 'Tutor'))
    .map((p) => {
      if (!A && !self(p) && p.role === 'Tutor')
        return fields(p, 'id name role photo specialisation courses')
      let { password, ...person } = p
      if (T && !self(p)) return { ...person, courses: person.courses.filter(course), tutors: [u.id] }
      return person
    })
  const user = (id) => !!get(people, id) && (T || A || id === u.id)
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
          joined: Object.fromEntries(Object.entries(r.joined || {}).filter(([id]) => user(id))),
          targets: r.targets.filter(user),
        }
  const tasks = d.tasks.filter(targets).map(audience),
    classes = d.classes.filter(targets).map(audience)
  const groups = (key) =>
    d[key].filter(
      (g) =>
        A ||
        u[key]?.includes(g.id) ||
        people.some((p) => p[key === 'batches' ? 'batch' : 'college'] === g.id),
    )
  const progress = d.progress.filter((r) => user(r.user) && course(r.course))
  const work = d.work
    .filter((r) => get(tasks, r.task) && user(r.user))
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
        const prev = d.lessons.filter((v) => v.course === l.course && v.order < l.order)
        if (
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
    classes,
    tasks: S
      ? tasks.map((t) => ({
          ...t,
          questions: work.some((w) => w.task === t.id)
            ? t.questions?.map((q) => fields(q, 'text type options'))
            : undefined,
        }))
      : tasks,
    work,
    progress,
    attendance: d.attendance.filter((r) => user(r.user) && (!r.session || get(classes, r.session))),
    certs: d.certs.filter((c) => A || (c.user === u.id && c.status === 'Approved')),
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
