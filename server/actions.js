import { uid, now, get, check, valid, fields, scope, automatic } from './access.js'
export async function mutate(d, u, action, p, hash) {
  const A = u.role === 'Admin',
    T = u.role === 'Tutor',
    S = u.role === 'Student',
    v = scope(d, u),
    id = p.id
  const put = (list, rec) => {
    let old = get(list, rec.id)
    if (old) Object.assign(old, rec)
    else list.push(rec)
    return rec
  }
  const record = (key, values) => {
    let old = get(d[key], id)
    if (id) valid(old, 'Record no longer exists.')
    return put(d[key], { id: old?.id || uid(), created: old?.created || now(), ...values })
  }
  const target = (x, course) =>
    get(v.people, x)?.role === 'Student' && (!course || get(v.people, x).courses.includes(course))
  const task = get(d.tasks, p.task),
    isTask = () => check(get(v.tasks, p.task))
  const event = (title, message, targets) =>
    d.news.push({ id: uid(), author: u.id, title, message, targets, created: now() })
  const file = (f) => {
    if (f)
      valid(
        typeof f.key === 'string' &&
          d.files.some((x) => x.id === f.key && x.ready && (x.owner === u.id || canRead(v, f.key))),
        'Upload this file first.',
      )
  }
  const list = (arr, coll) => {
    valid(Array.isArray(arr) && arr.every((i) => get(coll, i)))
    return [...new Set(arr)]
  }
  const course = () => check(get(v.courses, p.course))
  const log = (action, extra = {}) =>
    d.log.push({ id: uid(), user: u.id, action, created: now(), ...extra })
  for (const k of ['attachment', 'photo', 'thumbnail', 'signature', 'video', 'recording'])
    if (p[k] && typeof p[k] !== 'string') file(p[k])
  switch (action) {
    case 'people':
    case 'import': {
      check(A)
      const rows = action === 'import' ? p.rows : [p]
      valid(
        Array.isArray(rows) && rows.length > 0 && rows.length <= 200,
        'Import 1 to 200 students at a time.',
      )
      for (const r of rows) {
        const old = get(d.people, r.id)
        valid(action !== 'import' || (!r.id && r.role === 'Student'))
        check(!r.id || (old && old.role === r.role))
        valid(
          typeof r.number === 'string' &&
            typeof r.name === 'string' &&
            typeof r.username === 'string' &&
            typeof r.email === 'string' &&
            ['Student', 'Tutor'].includes(r.role) &&
            r.name?.trim() &&
            r.username &&
            r.email?.includes('@') &&
            r.number,
        )
        file(r.photo)
        const username = r.username.trim().toLowerCase()
        valid(
          /^[a-z0-9._-]{3,64}$/.test(username),
          'Use 3–64 letters, digits, dots, hyphens or underscores for usernames.',
        )
        valid(
          !d.people.some(
            (x) =>
              x.id !== r.id &&
              (x.username === username ||
                x.email?.toLowerCase() === r.email.toLowerCase() ||
                (x.number === r.number && x.college === r.college && x.role === r.role)),
          ),
          'Duplicate username, email or registration ID for ' + r.name,
        )
        const data = {
          ...fields(
            r,
            'name role email number department year semester mobile photo qualification specialisation experience',
          ),
          username,
          courses: list(r.courses || [], d.courses),
        }
        if (r.role === 'Student') {
          valid(
            get(d.colleges, r.college) && get(d.batches, r.batch)?.college === r.college,
            'Choose a batch from the same college.',
          )
          Object.assign(data, {
            college: r.college,
            batch: r.batch,
            tutors: list(
              r.tutors || [],
              d.people.filter((t) => t.role === 'Tutor'),
            ),
          })
          for (const tid of data.tutors) {
            const t = get(d.people, tid)
            valid(
              (!t.batches.length || t.batches.includes(data.batch)) &&
                (!t.colleges.length || t.colleges.includes(data.college)) &&
                t.courses.some((x) => data.courses.includes(x)),
              'Tutor must share the college, batch and at least one course.',
            )
          }
        } else
          Object.assign(data, {
            batches: list(r.batches || [], d.batches),
            colleges: list(r.colleges || [], d.colleges),
          })
        if (!old || r.password) {
          data.password = await hash(r.password)
          d.tokens = d.tokens.filter((s) => s.user !== r.id)
          d.resets = d.resets.filter((s) => s.user !== r.id)
        }
        const added = data.courses.filter((c) => !old?.courses?.includes(c))
        let who = put(d.people, {
          id: old?.id || uid(),
          created: old?.created || now(),
          active: old?.active ?? true,
          ...data,
        })
        if (added.length)
          event('New course enrolment', added.map((x) => get(d.courses, x).name).join(', '), [who.id])
      }
      break
    }
    case 'toggle': {
      check(A)
      let target = get(d.people, id)
      check(target && target.role !== 'Admin')
      target.active = !target.active
      d.tokens = d.tokens.filter((t) => t.user !== id)
      break
    }
    case 'remove': {
      check(A)
      valid(
        ['people', 'colleges', 'batches', 'courses', 'lessons', 'classes', 'tasks', 'news'].includes(
          p.kind,
        ),
      )
      const rec = get(d[p.kind], id)
      valid(rec && rec.role !== 'Admin')
      if (['colleges', 'batches', 'courses'].includes(p.kind))
        valid(
          ![...d.people, ...d.batches, ...d.lessons, ...d.classes, ...d.tasks, ...d.certs].some((r) =>
            [r.college, r.batch, r.course, ...(r[p.kind] || [])].includes(id),
          ),
          'Reassign linked records first, or archive this course.',
        )
      if (p.kind === 'people') {
        d.people.forEach((r) => {
          if (r.tutors) r.tutors = r.tutors.filter((i) => i !== id)
        })
        for (const k of ['progress', 'tokens', 'resets', 'attendance', 'work', 'reads'])
          d[k] = d[k].filter((x) => x.user !== id)
        for (const c of d.certs) if (c.user === id) c.status = 'Revoked'
        for (const r of [...d.tasks, ...d.classes, ...d.news])
          r.targets = r.targets.filter((x) => x !== id)
      }
      if (p.kind === 'classes') d.attendance = d.attendance.filter((a) => a.session !== id)
      if (p.kind === 'tasks') d.work = d.work.filter((w) => w.task !== id)
      if (p.kind === 'lessons') for (const pr of d.progress) pr.done = pr.done.filter((x) => x !== id)
      d[p.kind] = d[p.kind].filter((r) => r.id !== id)
      break
    }
    case 'colleges':
    case 'batches':
    case 'courses': {
      check(A)
      valid(p.name?.trim())
      if (action === 'batches') valid(get(d.colleges, p.college))
      if (action === 'courses')
        valid(
          p.threshold >= 1 &&
            p.threshold <= 100 &&
            ['Published', 'Draft', 'Archived'].includes(p.status),
        )
      record(
        action,
        fields(
          p,
          action === 'courses'
            ? 'name description duration objectives thumbnail status sequential threshold'
            : 'name city college',
        ),
      )
      break
    }
    case 'lessons': {
      check(A)
      course()
      valid(
        p.title &&
          p.module &&
          p.order > 0 &&
          !d.lessons.some((l) => l.id !== id && l.course === p.course && +l.order === +p.order),
        'Each lesson needs a unique position in its course.',
      )
      record(
        'lessons',
        fields(p, 'title chapter module order course description video url attachment download'),
      )
      break
    }
    case 'progress': {
      check(S)
      const l = get(v.lessons, p.lesson)
      check(l && !l.locked)
      let pr = d.progress.find((a) => a.course === l.course && a.user === u.id)
      if (!pr) {
        pr = { id: uid(), user: u.id, course: l.course, positions: {}, done: [] }
        d.progress.push(pr)
      }
      pr.last = l.id
      pr.updated = now()
      if (p.done && !pr.done.includes(l.id)) pr.done.push(l.id)
      if (Number.isFinite(p.position)) pr.positions[l.id] = p.position
      if (p.seconds > 0) {
        let last = d.log.findLast((x) => x.user === u.id && x.action === 'Study')
        if (last && now().slice(0, 10) === last.created.slice(0, 10))
          last.seconds += Math.min(+p.seconds, 60)
        else log('Study', { seconds: Math.min(+p.seconds, 60) })
      }
      break
    }
    case 'classes':
    case 'tasks':
    case 'news': {
      check(A || T)
      if (id) check(get(v[action], id))
      if (action !== 'news') course()
      const targets = list(p.targets, v.people)
      valid(
        typeof p.title === 'string' &&
          p.title.trim() &&
          targets.length &&
          targets.every((x) => (action === 'news' ? x !== u.id : target(x, p.course))),
        'Select eligible recipients.',
      )
      if (action === 'classes')
        valid(
          (p.url ||
            Date.parse(p.at) <= Date.now() ||
            p.recording ||
            (id && get(d.classes, id)?.at === p.at)) &&
            Date.parse(p.at) &&
            p.duration > 0 &&
            (!p.url || /^https:\/\//i.test(p.url)),
          'Use a valid schedule and an HTTPS meeting link.',
        )
      if (action === 'tasks') {
        valid(Date.parse(p.due) && ['Assignment', 'Quiz'].includes(p.type))
        if (p.type === 'Quiz')
          valid(
            p.minutes > 0 &&
              p.pass >= 0 &&
              p.pass <= 100 &&
              p.limit > 0 &&
              p.questions?.length &&
              p.questions.every(
                (q) =>
                  q.text &&
                  (['Short answer', 'Descriptive'].includes(q.type) ||
                    (q.options?.length > 1 &&
                      q.answer &&
                      String(q.answer)
                        .split('|')
                        .every((a) => q.options.includes(a)))),
              ),
            'Check each question, choice and answer key.',
          )
        if (id)
          valid(!d.work.some((w) => w.task === id), 'Assessments are locked after the first attempt.')
      }
      record(action, {
        ...fields(
          p,
          action === 'news'
            ? 'title message'
            : action === 'tasks'
              ? 'title type course description attachment due minutes limit pass questions random module'
              : 'title course at duration recording url description',
        ),
        targets,
        author: get(d[action], id)?.author || u.id,
      })
      if (action !== 'news')
        event(action === 'tasks' ? p.type + ' assigned' : 'Class scheduled', p.title, targets)
      break
    }
    case 'start': {
      check(S)
      isTask()
      valid(task.type === 'Quiz' && new Date(task.due) > new Date(), 'Quiz closed.')
      let past = d.work.filter((w) => w.task === task.id && w.user === u.id)
      if (past.some((w) => w.status === 'In progress')) break
      valid(past.length < task.limit, 'All attempts used.')
      let order = task.questions.map((_, i) => i)
      if (task.random) order.sort(() => Math.random() - 0.5)
      d.work.push({
        id: uid(),
        task: p.task,
        user: u.id,
        status: 'In progress',
        order,
        created: now(),
        started: now(),
      })
      break
    }
    case 'submit':
    case 'saveAnswers': {
      check(S)
      isTask()
      let own = d.work.filter((w) => w.task === p.task && w.user === u.id)
      let w = own.at(-1)
      if (task.type === 'Quiz') {
        valid(w?.status === 'In progress', 'Start your quiz first.')
        let end = Math.min(+new Date(task.due), Date.parse(w.started) + 60000 * task.minutes)
        if (Date.now() <= end + 1500) w.answers = p.answers || {}
        if (action === 'saveAnswers' && Date.now() < end) return
        gradeQuiz(task, w)
        if (w.status === 'Graded') event('Quiz result', task.title + ' • ' + w.score + '%', [u.id])
      } else {
        valid(
          (!w && Date.parse(task.due) > Date.now()) || w?.status === 'Resubmit',
          'Submission is closed.',
        )
        valid(p.attachment || p.notes?.trim(), 'Attach a file or add an answer.')
        put(d.work, {
          id: w?.id || uid(),
          user: u.id,
          task: p.task,
          created: now(),
          notes: p.notes,
          attachment: p.attachment,
          status: 'Submitted',
          feedback: '',
          score: null,
        })
      }
      break
    }
    case 'grade': {
      check(A || T)
      const w = get(d.work, id)
      check(get(v.work, id) && w.status !== 'In progress')
      valid(
        (p.status === 'Resubmit' && get(d.tasks, w.task).type === 'Assignment') ||
          (p.status === 'Graded' && p.score !== '' && p.score >= 0 && p.score <= 100),
      )
      Object.assign(w, {
        score: p.status === 'Graded' ? +p.score : null,
        feedback: p.feedback,
        status: p.status,
      })
      event(
        p.status === 'Graded' ? 'Results published' : 'Resubmission requested',
        get(d.tasks, w.task).title,
        [w.user],
      )
      break
    }
    case 'join': {
      let cl = get(v.classes, id)
      check(cl && cl.url)
      const item = get(d.classes, id)
      if (!item.joined) item.joined = {}
      item.joined[u.id] = now()
      break
    }
    case 'mark': {
      check(A || T)
      let c = get(v.classes, p.session)
      valid(c || (!p.session && /^\d{4}-\d{2}-\d{2}$/.test(p.date)))
      for (const [user, status] of Object.entries(p.marks)) {
        check(
          get(v.people, user) &&
            (A || target(user)) &&
            (!c || c.targets.includes(user) || user === c.author),
        )
        valid(['Present', 'Absent', 'Late', 'On Leave'].includes(status))
        const date = c ? c.at.slice(0, 10) : p.date
        let old = d.attendance.find(
          (a) =>
            a.user === user &&
            (a.session || '') === (p.session || '') &&
            (a.date || a.created.slice(0, 10)) === date,
        )
        put(d.attendance, {
          id: old?.id || uid(),
          session: p.session,
          user,
          status,
          date,
          created: c?.at || date + 'T06:00:00Z',
          photo: p.photo,
          location: p.location,
          correction: null,
        })
      }
      break
    }
    case 'correction': {
      let a = get(d.attendance, id)
      check(a?.user === u.id)
      valid(p.reason && ['Present', 'Absent', 'Late', 'On Leave'].includes(p.status))
      a.correction = fields(p, 'reason status')
      break
    }
    case 'decision': {
      check(A)
      let a = get(d.attendance, id)
      valid(a?.correction)
      if (p.accept) a.status = a.correction.status
      a.correction = null
      break
    }
    case 'certs': {
      check(A)
      course()
      let recipients = list(p.targets, d.people)
      valid(
        recipients.every((x) => {
          let recipient = get(d.people, x)
          return (
            recipient.role === 'Tutor'
              ? ['Training Completion', 'Appreciation', 'Experience', 'Faculty Participation']
              : ['Course Completion', 'Internship', 'Participation', 'Achievement']
          ).includes(p.kind)
        }),
        'Choose a valid certificate type.',
      )
      valid(recipients.length && p.kind && Date.parse(p.end) >= Date.parse(p.start))
      if (id) valid(get(d.certs, id)?.status === 'Pending' && recipients.length === 1)
      for (const user of recipients) {
        valid(get(d.people, user).courses?.includes(p.course), 'Select enrolled recipients.')
        put(d.certs, {
          id: id || 'NGL-' + uid().toUpperCase(),
          user,
          ...fields(p, 'kind course duration start end'),
          created: now(),
          status: 'Pending',
        })
      }
      break
    }
    case 'certificate': {
      check(A)
      for (const key of list(p.ids, d.certs)) {
        let c = get(d.certs, key)
        if (p.status === 'Reissue') {
          c.status = 'Revoked'
          d.certs.push({
            ...c,
            id: 'NGL-' + uid().toUpperCase(),
            status: 'Pending',
            issued: null,
            created: now(),
          })
        } else if (p.status === 'Approved') {
          valid(c.status === 'Pending')
          c.status = 'Approved'
          c.issued = now()
          c.recipient = get(d.people, c.user)?.name
          c.title = get(d.courses, c.course)?.name
          c.template = { ...d.settings[0] }
          event('Certificate available', c.kind + ' • ' + c.title, [c.user])
        } else {
          valid(p.status === 'Revoked')
          c.status = 'Revoked'
        }
      }
      break
    }
    case 'settings':
      check(A)
      valid(/^#[a-f\d]{6}$/i.test(p.accent) && p.minimum >= 0 && p.minimum <= 100)
      Object.assign(d.settings[0], fields(p, 'heading accent signature signer minimum tutorMinimum'))
      break
    case 'profile':
      valid(typeof p.name === 'string' && p.name.trim())
      Object.assign(u, fields(p, A ? 'name mobile photo' : 'mobile photo'))
      break
    case 'read':
      for (const n of v.news.filter((n) => !id || id === n.id))
        if (!d.reads.some((r) => r.user === u.id && r.item === n.id))
          d.reads.push({ id: uid(), user: u.id, item: n.id })
      return
    default:
      valid(false, 'Unknown action.')
  }
  if (!['progress', 'saveAnswers'].includes(action))
    log(action, { detail: p.title || p.name || p.kind || p.id || p.task || '' })
  if (['progress', 'mark', 'decision', 'settings', 'lessons', 'courses'].includes(action)) automatic(d)
}
function gradeQuiz(t, w) {
  let correct = 0,
    manual = false
  for (let [i, q] of t.questions.entries()) {
    if (['Short answer', 'Descriptive'].includes(q.type)) manual = true
    else if (
      JSON.stringify(String(q.answer).split('|').sort()) ===
      JSON.stringify([w.answers?.[i] ?? ''].flat().sort())
    )
      correct++
  }
  Object.assign(w, {
    status: manual ? 'Submitted' : 'Graded',
    objective: correct,
    score: manual ? null : Math.round((correct * 100) / t.questions.length),
    created: now(),
  })
}
export function expire(d) {
  for (let w of d.work.filter((w) => w.status === 'In progress')) {
    let t = get(d.tasks, w.task)
    if (t && Date.now() > Math.min(Date.parse(t.due), Date.parse(w.started) + 60000 * t.minutes) + 1500)
      gradeQuiz(t, w)
  }
}
export function canRead(v, key) {
  return [
    ...v.people,
    ...v.courses,
    ...v.lessons,
    ...v.tasks,
    ...v.work,
    ...v.classes,
    ...v.attendance,
    ...v.settings,
    ...v.certs.map((c) => c.template || {}),
  ].some((x) =>
    ['attachment', 'photo', 'thumbnail', 'signature', 'recording', 'video'].some(
      (f) => x[f]?.key === key,
    ),
  )
}
