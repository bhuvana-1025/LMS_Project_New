import React, { useState } from 'react'
import {
  Award,
  BookOpen,
  CheckCircle2,
  Edit3,
  Eye,
  LockKeyhole,
  Trash2,
  Upload,
  UserRoundCheck,
  UserRoundPlus,
  UserRoundX,
} from 'lucide-react'
import {
  useApp,
  get,
  one,
  name,
  date,
  progress,
  certified,
  currentCourse,
  courseTutors,
  Avatar,
  Badge,
  Filters,
  Form,
  IconBtn,
  Meter,
  Select,
  Table,
  Title,
  row,
} from './ui'
import { AssignTutor, Details, Importer, People, generate } from './management'
const completion = (d, user, status) =>
  d.certs.filter((c) => c.user === user && c.kind === 'Course Completion' && c.status === status)
// One place decides where a student stands, so the tabs, table and course window always agree.
function standing(d, s) {
  const current = currentCourse(d, s),
    completed = completion(d, s.id, 'Approved')
  if (!current) return { state: completed.length ? 'ready' : 'none', completed }
  const waiting = completion(d, s.id, 'Pending').some((c) => c.course === current)
  return { state: waiting ? 'certificate' : 'taking', current, completed }
}
const started = (d, s, course) =>
  d.progress.some((p) => p.user === s.id && p.course === course && p.done.length) ||
  d.work.some((w) => w.user === s.id && get(d.tasks, w.task)?.course === course)
function CoursePicker({ id }) {
  const { d, act, close, go } = useApp(),
    s = get(d.people, id),
    { state, current, completed } = standing(d, s),
    busy = current && started(d, s, current),
    [course, choose] = useState(current || ''),
    [tutor, pick] = useState(courseTutors(d, current, s)[0]?.id || ''),
    [saving, wait] = useState(false)
  const teaches = (c) => d.people.filter((t) => t.role === 'Tutor' && t.active && t.courses.includes(c))
  // The only tutor of a course is chosen already. Otherwise the Admin chooses one.
  const suggest = (c) => (teaches(c).length === 1 ? teaches(c)[0].id : '')
  const load = (t) => d.people.filter((p) => p.role === 'Student' && p.tutors.includes(t.id)).length
  const describe = (c) => {
    const award = completed.find((x) => x.course === c.id)
    if (award) return { off: true, icon: CheckCircle2, text: 'Completed ' + date(award.issued) }
    if (c.id === current)
      return {
        icon: BookOpen,
        text: busy
          ? 'Current course · ' + progress(d, c.id, s.id).percent + '% done'
          : 'Current course · not started yet',
      }
    if (busy)
      return {
        off: true,
        icon: LockKeyhole,
        text: 'After ' + name(d.courses, current) + ' is completed',
      }
    return { text: 'Available' }
  }
  const listed = d.courses.filter(
      (c) => c.status === 'Published' || completed.some((x) => x.course === c.id),
    ),
    tutors = course ? teaches(course) : [],
    unchanged = course === current && tutor === (courseTutors(d, current, s)[0]?.id || '')
  async function save() {
    wait(true)
    await act(
      'assign',
      { ids: [id], course, tutor: tutor || undefined, replace: true },
      name(d.courses, course) + ' assigned to ' + s.name,
    )
    wait(false)
  }
  return (
    <div className="stack">
      <div className="person">
        <Avatar person={s} />
        <span>
          <b>{s.name}</b>
          <small>
            {[s.number, get(d.colleges, s.college)?.name, get(d.batches, s.batch)?.name]
              .filter(Boolean)
              .join(' · ')}
          </small>
        </span>
      </div>
      {state === 'certificate' && (
        <div className="panel pad lockednote">
          <Award />
          <p>
            <b>{name(d.courses, current)} is finished.</b> The tutor must approve the certificate to
            open the next course. You can approve it too.
          </p>
          <button className="btn soft" onClick={() => go('Certificates')}>
            Open certificates
          </button>
        </div>
      )}
      <fieldset className="coursepick">
        <legend>Choose one course</legend>
        {listed.map((c) => {
          const { off, icon: Icon, text } = describe(c)
          return (
            <label key={c.id} className={off ? 'off' : ''}>
              <input
                type="radio"
                name="course"
                disabled={off}
                checked={course === c.id}
                onChange={() => {
                  choose(c.id)
                  pick(c.id === current ? courseTutors(d, current, s)[0]?.id || '' : suggest(c.id))
                }}
              />
              <span>
                <b>{c.name}</b>
                <small>
                  {Icon && <Icon size={14} />}
                  {text}
                </small>
              </span>
            </label>
          )
        })}
        {!listed.length && <p>No course is published yet.</p>}
      </fieldset>
      {course &&
        (tutors.length ? (
          <label className="stack">
            <b>Tutor</b>
            <Select
              options={tutors.map((t) => [
                t.id,
                t.name + ' · ' + load(t) + (load(t) === 1 ? ' student' : ' students'),
              ])}
              value={tutor}
              onChange={pick}
              placeholder="Choose a tutor"
            />
            {!tutor && <small>Choose a tutor from the list.</small>}
          </label>
        ) : (
          <p>
            No tutor teaches this course yet. Add the course to a tutor on the Tutors page. You can
            still assign the course now.
          </p>
        ))}
      <div className="end">
        <button className="btn" onClick={close}>
          {current ? 'Close' : 'Do this later'}
        </button>
        <button
          className="btn primary"
          disabled={!course || unchanged || saving || (tutors.length > 0 && !tutor)}
          onClick={save}
        >
          <UserRoundCheck />
          {course && course === current ? 'Save tutor' : 'Assign course'}
        </button>
      </div>
    </div>
  )
}
function StudentForm({ person }) {
  const { d, act, modal } = useApp()
  const registered = (v) =>
    !person &&
    d.people.find(
      (p) =>
        p.role === 'Student' &&
        ((v.email && p.email?.toLowerCase() === v.email.trim().toLowerCase()) ||
          (v.number &&
            p.number?.toLowerCase() === v.number.trim().toLowerCase() &&
            (!v.college || p.college === v.college))),
    )
  const courses = (p) => modal('Assign course', <CoursePicker id={p.id} />, true)
  return (
    <Form
      initial={person ? { ...person, password: '' } : { role: 'Student', password: generate() }}
      fields={(v) => [
        ['name', 'Full name'],
        ['number', 'Register number'],
        ['email', 'Email address', 'email'],
        ['mobile', 'Mobile number', 'tel', {}, true],
        ['college', 'College', 'select', one(d.colleges)],
        ['batch', 'Batch', 'select', one(d.batches.filter((b) => b.college === v.college))],
        ['department', 'Department'],
        ['year', 'Year of study', 'number', { min: 1, max: 8 }],
        ['semester', 'Semester', 'number', { min: 1, max: 16 }],
        ['gender', 'Gender', 'select', ['Male', 'Female', 'Other'].map((x) => [x, x]), true],
        ['district', 'District', 'text', {}, true],
        ['university', 'University', 'text', {}, true],
        ['photo', 'Profile photo', 'file', 'image/png,image/jpeg,image/webp', true],
        ['username', 'Username'],
        [
          'password',
          person ? 'Reset password (optional)' : 'Initial password',
          person ? 'password' : 'text',
          { minLength: 10, autoComplete: 'new-password' },
          !!person,
        ],
      ]}
      extra={(v, change) => {
        const match = registered(v)
        return (
          <>
            {match && (
              <div className="wide panel pad lockednote first">
                <UserRoundCheck />
                <p>
                  <b>
                    {match.name} ({match.number}) is already registered.
                  </b>{' '}
                  There is no need to register again. Only choose the course.
                </p>
                <button type="button" className="btn primary" onClick={() => courses(match)}>
                  Assign course
                </button>
              </div>
            )}
            <div className="wide">
              <button type="button" className="link" onClick={() => change('password', generate())}>
                Generate password
              </button>
              {v.password && (
                <p>
                  Copy before saving · <code>{v.password}</code>
                </p>
              )}
            </div>
          </>
        )
      }}
      onSave={async (v) => {
        // Only tutors who still teach the student's course stay.
        const tutors = (person?.tutors || []).filter((x) =>
          get(d.people, x)?.courses.some((c) => person.courses.includes(c)),
        )
        const value = await act(
          'people',
          { ...v, courses: person?.courses || [], tutors },
          person ? 'Student details saved' : 'Student registered',
          !!person,
        )
        const added =
          !person && value?.people.find((p) => p.username === v.username.trim().toLowerCase())
        if (added) courses(added)
      }}
      submit={person ? 'Save details' : 'Register and choose course'}
    />
  )
}
const tabs = [
  ['all', 'All students'],
  ['none', 'No course yet'],
  ['taking', 'Taking a course'],
  ['certificate', 'Waiting for certificate'],
  ['ready', 'Ready for next course'],
]
export function Students() {
  const { d, A, modal, act, remove, confirm } = useApp(),
    [tab, open] = useState('all'),
    [f, set] = useState({})
  if (!A) return <People />
  const students = d.people.filter((p) => p.role === 'Student').map((p) => ({ p, ...standing(d, p) }))
  const shown = students.filter(
    ({ p, state, current }) =>
      (tab === 'all' || state === tab) &&
      (!f.college || p.college === f.college) &&
      (!f.batch || p.batch === f.batch) &&
      (!f.course || current === f.course) &&
      (!f.tutor || p.tutors.includes(f.tutor)),
  )
  const profile = (p) => modal(p.name, <Details id={p.id} />, true)
  return (
    <>
      <Title title="Students" sub="Register each student once, then assign one course at a time.">
        <button className="btn" onClick={() => modal('Import students', <Importer />)}>
          <Upload />
          Bulk import
        </button>
        <button className="btn" onClick={() => modal('Assign many students', <AssignTutor />, true)}>
          <UserRoundCheck />
          Assign many
        </button>
        <button
          className="btn primary"
          onClick={() => modal('Register student', <StudentForm />, true)}
        >
          <UserRoundPlus />
          Register student
        </button>
      </Title>
      <div className="tabs coursetabs" role="tablist">
        {tabs.map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            className={tab === k ? 'on' : ''}
            onClick={() => open(k)}
          >
            {label}
            <i>{k === 'all' ? students.length : students.filter((x) => x.state === k).length}</i>
          </button>
        ))}
      </div>
      <Filters
        options={[
          ['college', 'All colleges', one(d.colleges)],
          ['batch', 'All batches', one(d.batches.filter((b) => !f.college || b.college === f.college))],
          ['course', 'All courses', one(d.courses)],
          ['tutor', 'All tutors', one(d.people.filter((p) => p.role === 'Tutor'))],
        ]}
        data={f}
        set={set}
      />
      <Table
        key={tab}
        search
        placeholder="Name, register number, email…"
        heads={['Student', 'College and batch', 'Course', 'Tutor', 'Completed', 'Actions']}
        rows={shown.map(({ p, state, current, completed }) =>
          row(
            [p.name, p.email, p.number, p.username].join(' '),
            <button className="person" onClick={() => profile(p)}>
              <Avatar person={p} />
              <span>
                <b>{p.name}</b>
                <small>{p.number}</small>
                {!p.active && <Badge>Suspended</Badge>}
              </span>
            </button>,
            <span>
              {name(d.colleges, p.college)}
              <small className="block">{name(d.batches, p.batch)}</small>
            </span>,
            current ? (
              <div className="coursecell">
                <b>{name(d.courses, current)}</b>
                {state === 'certificate' ? (
                  <Badge>Waiting for certificate</Badge>
                ) : (
                  <>
                    <Meter value={progress(d, current, p.id).percent} />
                    <small>{progress(d, current, p.id).percent}% done</small>
                  </>
                )}
              </div>
            ) : (
              <Badge>{state === 'ready' ? 'Ready for next course' : 'No course yet'}</Badge>
            ),
            (current &&
              courseTutors(d, current, p)
                .map((t) => t.name)
                .join(', ')) ||
              '—',
            completed.length || '—',
            <div className="actions">
              <button
                className={'btn small ' + (current ? 'soft' : 'primary')}
                onClick={() => modal('Assign course', <CoursePicker id={p.id} />, true)}
              >
                {current ? 'Courses' : 'Assign course'}
              </button>
              <IconBtn icon={Eye} label="Profile" onClick={() => profile(p)} />
              <IconBtn
                icon={Edit3}
                label="Edit details"
                onClick={() => modal('Edit student details', <StudentForm person={p} />, true)}
              />
              <IconBtn
                icon={p.active ? UserRoundX : UserRoundCheck}
                label={p.active ? 'Suspend' : 'Activate'}
                onClick={() =>
                  confirm(
                    'Change access?',
                    p.name +
                      ' will be ' +
                      (p.active ? 'signed out and suspended.' : 'able to sign in again.'),
                    () => act('toggle', { id: p.id }),
                  )
                }
              />
              <IconBtn icon={Trash2} label="Delete" onClick={() => remove('people', p.id)} />
            </div>,
          ),
        )}
      />
    </>
  )
}
