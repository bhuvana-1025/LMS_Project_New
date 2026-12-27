import {
  uid,
  now,
  get,
  check,
  valid,
  fields,
  scope,
  automatic,
  certified,
  examsLeft,
  early,
  joinable,
} from './access.js'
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
        valid(
          !(old?.legacy && r.password),
          'This password is managed in the previous LMS. Change it there.',
        )
        valid(
          !(r.role === 'Student' && (old?.legacy || old?.mirror) && r.number !== old.number),
          'The register number is linked to the old LMS and cannot be changed.',
        )
        file(r.photo)
        const username = r.username.trim().toLowerCase()
        valid(
          /^[a-z0-9._-]{3,64}$/.test(username) || (old?.legacy && username === old.username),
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
            'name role email number department year semester mobile gender district university photo qualification specialisation experience',
          ),
          username,
          courses: list(r.courses || [], d.courses),
        }
        if (r.role === 'Student') {
          const same = old && JSON.stringify(old.courses) === JSON.stringify(data.courses)
          valid(same || data.courses.length <= 1, 'A student can take only one course at a time.')
          if (old && !same) {
            checkCourse(d, old, data.courses[0], true)
            keepHistory(d, old, data.courses[0])
          }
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
              t.courses.some((x) => data.courses.includes(x)),
              'Choose a tutor who teaches the course of this student.',
            )
          }
        }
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
    case 'assign': {
      check(A)
      const tutor = get(d.people, p.tutor)
      valid(
        !p.tutor || (tutor?.role === 'Tutor' && tutor.courses.includes(p.course)),
        'Choose a tutor who teaches this course.',
      )
      valid(get(d.courses, p.course)?.status === 'Published', 'Choose a published course.')
      const students = list(p.ids, d.people).map((x) => get(d.people, x))
      valid(
        students.length && students.every((s) => s.role === 'Student'),
        'Select one or more students.',
      )
      for (const s of students) {
        valid(
          !certified(d, s.id, p.course),
          s.name + ' has already completed ' + get(d.courses, p.course).name + '.',
        )
        // One student can still be corrected before starting. A group never changes course by mistake.
        checkCourse(d, s, p.course, students.length === 1 && !!p.replace)
      }
      const enrolled = students.filter((s) => !s.courses.includes(p.course))
      for (const s of students) {
        const kept =
          !p.replace && s.courses.includes(p.course)
            ? s.tutors.filter((x) => get(d.people, x)?.courses.includes(p.course))
            : []
        keepHistory(d, s, p.course)
        s.courses = [p.course]
        s.tutors = [...new Set([...kept, ...(tutor ? [tutor.id] : [])])]
      }
      if (enrolled.length)
        event(
          'New course enrolment',
          get(d.courses, p.course).name,
          enrolled.map((s) => s.id),
        )
      p.title = students.length + ' students to ' + (tutor?.name || get(d.courses, p.course).name)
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
    case 'removeRecording': {
      // Only the video goes. The class and its attendance stay.
      check(!S && get(v.classes, id))
      const item = get(d.classes, id),
        video = item.recording
      valid(video, 'This recording is already deleted.')
      delete item.recording
      forget(d, [video])
      break
    }
    case 'remove': {
      // Tutors can delete the classes they scheduled. Everything else is for the Admin.
      check(A || (T && p.kind === 'classes' && get(d.classes, id)?.author === u.id))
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
            [r.college, r.batch, r.course, ...(r.courses || [])].includes(id),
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
      if (p.kind === 'classes') {
        d.attendance = d.attendance.filter((a) => a.session !== id)
        if (rec.url && Date.parse(rec.at) + 60000 * rec.duration > Date.now() && rec.targets.length)
          event('Class cancelled', rec.title + ' • ' + get(d.courses, rec.course)?.name, rec.targets)
      }
      if (p.kind === 'tasks') d.work = d.work.filter((w) => w.task !== id)
      if (p.kind === 'lessons') for (const pr of d.progress) pr.done = pr.done.filter((x) => x !== id)
      d[p.kind] = d[p.kind].filter((r) => r.id !== id)
      forget(d, [rec.recording, rec.video, rec.attachment, rec.thumbnail])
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
            : 'name city code college',
        ),
      )
      break
    }
    case 'lessons': {
      check(A)
      course()
      valid(!p.url || /^https:\/\//i.test(p.url), 'Use an HTTPS link.')
      valid(p.kind !== 'Document' || p.attachment || p.url, 'Upload the PDF, or add a link to it.')
      valid(
        p.title &&
          p.module &&
          p.order > 0 &&
          !d.lessons.some((l) => l.id !== id && l.course === p.course && +l.order === +p.order),
        'Each lesson needs a unique position in its course.',
      )
      record(
        'lessons',
        fields(p, 'title kind chapter module order course description video url attachment download'),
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
      if (id)
        check(get(v[action], id) && (A || action === 'tasks' || get(d[action], id).author === u.id))
      // After the first attempt only the due date, extra attempts and extra students can change.
      const attempted =
        action === 'tasks' && id ? d.work.filter((w) => w.task === id).map((w) => w.user) : []
      const previous = get(d[action], id)?.targets || []
      if (attempted.length) {
        const old = get(d.tasks, id)
        p = {
          ...old,
          due: p.due,
          targets: p.targets,
          auto: p.auto,
          ...(old.type === 'Quiz' ? { limit: Math.max(+old.limit, Math.floor(+p.limit) || 0) } : {}),
        }
      }
      if (action !== 'news') course()
      const everyone = action !== 'news' && !!p.auto
      const enrolled = (x) => {
        const s = get(d.people, x)
        return s?.role === 'Student' && s.courses.includes(p.course)
      }
      // Students of other tutors stay on a shared assessment when this tutor edits it.
      const others =
        action === 'tasks' && T ? previous.filter((x) => enrolled(x) && !get(v.people, x)) : []
      const targets = everyone ? previous.filter(enrolled) : list(p.targets, v.people)
      valid(
        typeof p.title === 'string' &&
          p.title.trim() &&
          (targets.length || everyone) &&
          (everyone || targets.every((x) => (action === 'news' ? x !== u.id : target(x, p.course)))),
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
        valid(
          Date.parse(p.due) &&
            ['Assignment', 'Quiz'].includes(p.type) &&
            (!p.category || (p.category === 'Exam' && p.type === 'Quiz')),
        )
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
      }
      // A class that is moved to a later time takes its attendance again.
      const before = action === 'classes' && id && get(d.classes, id)
      if (before && Date.parse(p.at) + 60000 * p.duration > Date.now()) {
        const moved = Date.parse(p.at) - early > Date.now()
        d.attendance = d.attendance.filter(
          (a) => !(a.session === id && a.auto && (moved || a.status === 'Absent')),
        )
        before.closed = false
        if (moved) before.joined = {}
      }
      const saved = record(action, {
        ...fields(
          p,
          action === 'news'
            ? 'title message'
            : action === 'tasks'
              ? 'title type category auto course description attachment due minutes limit pass questions random module'
              : 'title course auto at duration recording url description',
        ),
        targets: [...new Set([...targets, ...others, ...attempted])],
        author: get(d[action], id)?.author || u.id,
      })
      if (action !== 'news') includeEveryone(d, [get(d[action], saved.id)])
      saved.targets = get(d[action], saved.id).targets
      const informed = attempted.length
        ? saved.targets.filter((x) => !previous.includes(x))
        : saved.targets
      if (action !== 'news' && informed.length)
        event(
          action === 'tasks' ? (p.category || p.type) + ' assigned' : 'Class scheduled',
          p.title,
          informed,
        )
      break
    }
    case 'start': {
      check(S)
      isTask()
      valid(!get(v.tasks, p.task).locked, 'Complete the earlier work in this course first.')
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
      valid(!get(v.tasks, p.task).locked, 'Complete the earlier work in this course first.')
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
      check(get(v.classes, id))
      const item = get(d.classes, id)
      valid(item.url, 'The meeting link is not added yet.')
      if (S) {
        valid(joinable(item), 'This class is not open. It opens 10 minutes before the start.')
        // The first click marks the student. The tutor can correct it later.
        if (!d.attendance.some((a) => a.session === id && a.user === u.id))
          d.attendance.push({
            id: uid(),
            session: id,
            user: u.id,
            status: Date.now() <= Date.parse(item.at) + early ? 'Present' : 'Late',
            auto: true,
            date: item.at.slice(0, 10),
            created: item.at,
            correction: null,
          })
      }
      if (!item.joined) item.joined = {}
      item.joined[u.id] ??= now()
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
          auto: false,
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
      // A tutor approves for their own students. Only an Admin reissues or revokes.
      check(A || (T && p.status === 'Approved'))
      check(Array.isArray(p.ids) && p.ids.every((i) => get(v.certs, i)))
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
          const exam = c.kind === 'Course Completion' && examsLeft(d, c.user, c.course)[0]
          valid(!exam, get(d.people, c.user)?.name + ' has not passed ' + exam?.title + ' yet.')
          c.status = 'Approved'
          c.issued = now()
          c.recipient = get(d.people, c.user)?.name
          c.title = get(d.courses, c.course)?.name
          // border: the outer frame uses the chosen colour. Earlier certificates keep the dark frame.
          c.template = { ...d.settings[0], border: true }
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
  if (['people', 'import', 'assign'].includes(action)) includeEveryone(d, [...d.tasks, ...d.classes])
  if (!['progress', 'saveAnswers'].includes(action))
    log(action, { detail: p.title || p.name || p.kind || p.id || p.task || '' })
  if (
    [
      'progress',
      'submit',
      'grade',
      'join',
      'mark',
      'decision',
      'settings',
      'lessons',
      'courses',
    ].includes(action)
  ) {
    const before = d.certs.length
    automatic(d)
    // Tell the student's tutors that a certificate is waiting for them.
    for (const c of d.certs.slice(before)) {
      const student = get(d.people, c.user)
      if (student?.role !== 'Student') continue
      const tutors = student.tutors.filter((i) => get(d.people, i)?.courses.includes(c.course))
      if (tutors.length)
        event('Certificate to approve', student.name + ' • ' + get(d.courses, c.course).name, tutors)
    }
  }
}
// Checks one course at a time: the next one opens after the certificate, and never twice.
function checkCourse(d, s, next, correction) {
  valid(
    !certified(d, s.id, next) || s.courses.includes(next),
    s.name + ' has already completed ' + get(d.courses, next)?.name + '.',
  )
  const current = s.courses.length === 1 && s.courses[0] !== next ? s.courses[0] : null
  if (!current || certified(d, s.id, current)) return
  const started =
    d.progress.some((p) => p.user === s.id && p.course === current && p.done.length) ||
    d.work.some((w) => w.user === s.id && get(d.tasks, w.task)?.course === current)
  valid(
    correction && !started,
    s.name +
      ' is still taking ' +
      get(d.courses, current)?.name +
      '. The next course opens after the completion certificate is approved.',
  )
}
// Keeps the completed course and its tutors in the student's profile.
function keepHistory(d, s, next) {
  for (const course of s.courses.filter((c) => c !== next && certified(d, s.id, c))) {
    const tutors = s.tutors.map((x) => get(d.people, x)).filter((t) => t?.courses.includes(course))
    s.history = [
      ...(s.history || []).filter((h) => h.course !== course),
      { course, tutor: tutors.map((t) => t.name).join(', '), tutors: tutors.map((t) => t.id) },
    ]
  }
}
// Work marked for the whole course also reaches students who join later.
// A tutor's class is only for that tutor's own students.
export function includeEveryone(d, items) {
  for (const t of items.filter((t) => t.auto)) {
    const tutor = t.at && get(d.people, t.author)?.role === 'Tutor' && t.author
    for (const s of d.people)
      if (
        s.role === 'Student' &&
        s.courses.includes(t.course) &&
        (!tutor || s.tutors.includes(tutor)) &&
        !t.targets.includes(s.id)
      )
        t.targets.push(s.id)
  }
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
  // When an online class ends, students who never joined are absent. If nobody joined, the class
  // probably did not happen, so nothing is marked.
  for (const c of d.classes) {
    const end = Date.parse(c.at) + 60000 * c.duration
    if (!c.url || c.closed || Date.now() < end || Date.now() > end + 7 * 864e5) continue
    if (!c.targets.some((x) => c.joined?.[x])) continue
    c.closed = true
    for (const user of c.targets) {
      if (!get(d.people, user)?.courses?.includes(c.course)) continue
      if (d.attendance.some((a) => a.session === c.id && a.user === user)) continue
      d.attendance.push({
        id: uid(),
        session: c.id,
        user,
        status: 'Absent',
        auto: true,
        date: c.at.slice(0, 10),
        created: c.at,
        correction: null,
      })
    }
  }
  for (let w of d.work.filter((w) => w.status === 'In progress')) {
    let t = get(d.tasks, w.task)
    if (t && Date.now() > Math.min(Date.parse(t.due), Date.parse(w.started) + 60000 * t.minutes) + 1500)
      gradeQuiz(t, w)
  }
}
// Drops uploaded files that nothing uses any more. The server then clears them from storage.
function forget(d, files) {
  for (const f of files)
    if (f?.key && !canRead(d, f.key)) d.files = d.files.filter((x) => x.id !== f.key)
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
