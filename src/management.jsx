import React, { useState } from 'react'
import {
  Plus,
  Edit3,
  Trash2,
  UserRoundPlus,
  UserRoundCheck,
  UserRoundX,
  Upload,
  Download,
  MapPin,
  Check,
  Eye,
  ClipboardCheck,
  Settings,
  CalendarDays,
  LockKeyhole,
} from 'lucide-react'
import {
  useApp,
  get,
  one,
  name,
  fileURL,
  sorted,
  date,
  today,
  local,
  stamp,
  progress,
  average,
  attend,
  pct,
  Select,
  Form,
  Resource,
  Table,
  Title,
  Badge,
  IconBtn,
  Avatar,
  Filters,
  row,
  download,
} from './ui'
const generate = () => crypto.randomUUID().slice(0, 15) + 'A!'
function PersonForm({ person, student }) {
  const { d, act } = useApp()
  let optional = ['photo', 'Profile photo', 'file', 'image/png,image/jpeg,image/webp', true]
  return (
    <Form
      initial={
        person
          ? { ...person, password: '' }
          : { role: student ? 'Student' : 'Tutor', password: generate() }
      }
      fields={(v) => [
        ['name', 'Full name'],
        ['number', student ? 'Register number' : 'Tutor ID'],
        ['email', 'Email address', 'email'],
        ['mobile', 'Mobile number', 'tel', {}, true],
        ...(student
          ? [
              ['college', 'College', 'select', one(d.colleges)],
              ['batch', 'Batch', 'select', one(d.batches.filter((b) => b.college === v.college))],
              ['department', 'Department'],
              ['year', 'Year of study', 'number', { min: 1, max: 8 }],
              ['semester', 'Semester', 'number', { min: 1, max: 16 }],
            ]
          : [
              ['qualification', 'Qualification'],
              ['specialisation', 'Specialisation'],
              ['experience', 'Experience', 'text', {}, true],
              ['colleges', 'Colleges', 'multi', one(d.colleges), true],
              ['batches', 'Batches', 'multi', one(d.batches), true],
            ]),
        ['courses', 'Courses', 'multi', one(d.courses), true],
        student && [
          'tutors',
          'Assigned tutors',
          'multi',
          one(
            d.people.filter(
              (p) =>
                p.role === 'Tutor' &&
                (!p.batches.length || p.batches.includes(v.batch)) &&
                (!p.colleges.length || p.colleges.includes(v.college)) &&
                p.courses.some((c) => v.courses?.includes(c)),
            ),
          ),
          true,
        ],
        optional,
        ['username', 'Username'],
        [
          'password',
          person ? 'Reset password (optional)' : 'Initial password',
          person ? 'password' : 'text',
          { minLength: 10, autoComplete: 'new-password' },
          !!person,
        ],
      ]}
      extra={(v, change) => (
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
      )}
      onSave={(x) => act('people', x, 'Account saved')}
      submit={person ? 'Update account' : 'Create account'}
    />
  )
}
function Importer() {
  const { d, act, tell } = useApp(),
    [rows, set] = useState([])
  const columns =
    'name,number,email,mobile,username,password,college,batch,department,year,semester,courses,tutors'
  async function parse(e) {
    let f = e.target.files[0]
    if (!f) return
    try {
      let records = []
      if (f.name.toLowerCase().endsWith('.xlsx')) {
        let excel = (await import('exceljs')).default,
          wb = new excel.Workbook()
        await wb.xlsx.load(await f.arrayBuffer())
        let sheet = wb.worksheets[0],
          heads
        sheet.eachRow((r, n) => {
          if (n === 1) heads = r.values.slice(1)
          else
            records.push(
              Object.fromEntries(heads.map((k, i) => [String(k).trim(), r.getCell(i + 1).text.trim()])),
            )
        })
      } else
        records = (await import('papaparse')).default.parse(await f.text(), {
          header: true,
          skipEmptyLines: 'greedy',
        }).data
      const lookup = (list, s, field = 'name') => {
        let item = list.find((x) => x[field] === s)
        if (!item) throw Error('Unknown value: ' + s)
        return item.id
      }
      set(
        records.map((r) => {
          let c = lookup(d.colleges, r.college)
          return {
            ...r,
            id: undefined,
            role: 'Student',
            number: String(r.number),
            college: c,
            batch: lookup(
              d.batches.filter((b) => b.college === c),
              r.batch,
            ),
            courses: (r.courses || '')
              .split('|')
              .filter(Boolean)
              .map((s) => lookup(d.courses, s.trim())),
            tutors: (r.tutors || '')
              .split('|')
              .filter(Boolean)
              .map((s) => lookup(d.people, s.trim(), 'username')),
          }
        }),
      )
    } catch (e) {
      set([])
      tell(e.message, true)
    }
  }
  return (
    <div className="stack">
      <p>
        Use the first worksheet or CSV. Enter college, batch and course names exactly as listed. Use
        tutor usernames. Separate multiple courses or tutors with |. Provide one unique password of 10
        or more characters per student.
      </p>
      <button
        className="btn"
        onClick={() =>
          download(new Blob([columns + '\n'], { type: 'text/csv' }), 'student-template.csv')
        }
      >
        <Download />
        CSV template
      </button>
      <input type="file" accept=".csv,.xlsx" onChange={parse} />
      {rows.length > 0 && (
        <>
          <Table
            heads={['Student', 'Register no.', 'Username']}
            rows={rows.map((x) => [x.name, x.number, x.username])}
          />
          <button className="btn primary" onClick={() => act('import', { rows }, 'Students imported')}>
            Import {rows.length} students
          </button>
        </>
      )}
    </div>
  )
}
function Details({ id }) {
  const { d } = useApp(),
    p = get(d.people, id)
  return (
    <div className="stack">
      <div className="person">
        <Avatar person={p} />
        <div>
          <h2>{p.name}</h2>
          <small>
            {p.number} · {p.role} · @{p.username}
          </small>
        </div>
      </div>
      <p>
        {[p.email, p.mobile, p.department, p.qualification, p.specialisation, p.experience]
          .filter(Boolean)
          .join(' · ')}
      </p>
      {p.role === 'Student' && (
        <p>
          {name(d.colleges, p.college)} · {name(d.batches, p.batch)} · Year {p.year} · Semester{' '}
          {p.semester}
        </p>
      )}
      <h3>Attendance · {attend(d.attendance.filter((a) => a.user === id))}%</h3>
      <Table
        heads={['Course', p.role === 'Student' ? 'Progress' : 'Sessions completed']}
        rows={p.courses.map((c) => [
          name(d.courses, c),
          p.role === 'Student'
            ? progress(d, c, p.id).percent + '%'
            : d.classes.filter(
                (x) =>
                  x.author === p.id &&
                  x.course === c &&
                  Date.parse(x.at) + x.duration * 60000 < Date.now(),
              ).length,
        ])}
      />
      {p.role === 'Student' && (
        <Table
          heads={['Task', 'Status', 'Marks']}
          rows={d.work
            .filter((w) => w.user === id)
            .map((w) => [get(d.tasks, w.task)?.title, w.status, w.score])}
        />
      )}
      {d.certs
        .filter((c) => c.user === id)
        .map((c) => (
          <p key={c.id}>
            {c.kind} · {c.status}
          </p>
        ))}
    </div>
  )
}
export function People() {
  const { d, A, page, modal, act, remove, confirm } = useApp(),
    [f, set] = useState({})
  const student = page === 'Students',
    role = student ? 'Student' : 'Tutor'
  const people = d.people.filter(
    (p) =>
      p.role === role &&
      Object.entries(f).every(([k, v]) => !v || (Array.isArray(p[k]) ? p[k].includes(v) : p[k] === v)),
  )
  const filters = [
    ['courses', 'All courses', one(d.courses)],
    ...(student
      ? [
          ['college', 'All colleges', one(d.colleges)],
          [
            'department',
            'Departments',
            [...new Set(d.people.map((p) => p.department).filter(Boolean))],
          ],
          ['batch', 'All batches', one(d.batches)],
          ...(A ? [['tutors', 'All tutors', one(d.people.filter((p) => p.role === 'Tutor'))]] : []),
        ]
      : []),
  ]
  const edit = (p) =>
    modal(
      (p ? 'Edit ' : 'Add ') + role.toLowerCase(),
      <PersonForm person={p} student={student} />,
      true,
    )
  return (
    <>
      <Title title={(A ? '' : 'My ') + page} sub={people.length + ' matching accounts'}>
        {A && (
          <>
            {student && (
              <button className="btn" onClick={() => modal('Import students', <Importer />)}>
                <Upload />
                Bulk import
              </button>
            )}
            <button className="btn primary" onClick={() => edit()}>
              <UserRoundPlus />
              Add {role.toLowerCase()}
            </button>
          </>
        )}
      </Title>
      <Filters options={filters} data={f} set={set} />
      <Table
        search
        placeholder="Name, username, ID…"
        heads={[
          role,
          student ? 'Register no.' : 'Tutor ID',
          student ? 'College' : 'Specialisation',
          student ? 'Batch' : 'Courses',
          'Status',
          'Actions',
        ]}
        rows={people.map((p) =>
          row(
            [p.name, p.email, p.number, p.username].join(' '),
            <button className="person" onClick={() => modal(p.name, <Details id={p.id} />)}>
              <Avatar person={p} />
              <span>
                <b>{p.name}</b>
                <small>@{p.username}</small>
              </span>
            </button>,
            p.number,
            student ? name(d.colleges, p.college) : p.specialisation,
            student ? name(d.batches, p.batch) : p.courses.length,
            <Badge>{p.active ? 'Active' : 'Suspended'}</Badge>,
            <div className="actions">
              <IconBtn
                icon={Eye}
                label="Profile"
                onClick={() => modal(p.name, <Details id={p.id} />)}
              />
              {A && (
                <>
                  <IconBtn icon={Edit3} label="Edit" onClick={() => edit(p)} />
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
                </>
              )}
            </div>,
          ),
        )}
      />
    </>
  )
}
export function Groups() {
  const { d, A, page, act, modal, remove } = useApp(),
    b = page === 'Batches',
    kind = b ? 'batches' : 'colleges',
    word = b ? 'batch' : 'college'
  const edit = (x) =>
    modal(
      (x ? 'Edit ' : 'Add ') + word,
      <Form
        initial={x}
        fields={[
          ['name', 'Name'],
          b ? ['college', 'College', 'select', one(d.colleges)] : ['city', 'City'],
        ]}
        onSave={(v) => act(kind, v)}
      />,
    )
  return (
    <>
      <Title title={page}>
        {A && (
          <button className="btn primary" onClick={() => edit()}>
            <Plus />
            Add {word}
          </button>
        )}
      </Title>
      <Table
        search
        heads={['Name', b ? 'College' : 'City', 'Students', 'Actions']}
        rows={d[kind].map((x) => {
          let people = d.people.filter((p) => p[word] === x.id)
          return [
            x.name,
            b ? name(d.colleges, x.college) : x.city,
            people.length,
            <div className="actions">
              <button
                className="link"
                onClick={() =>
                  modal(
                    x.name,
                    <Table
                      search
                      heads={['Student', 'Registration']}
                      rows={people.map((p) => [p.name, p.number])}
                    />,
                  )
                }
              >
                View roster
              </button>
              {A && (
                <>
                  <IconBtn icon={Edit3} label="Edit" onClick={() => edit(x)} />
                  <IconBtn icon={Trash2} label="Delete" onClick={() => remove(kind, x.id)} />
                </>
              )}
            </div>,
          ]
        })}
      />
    </>
  )
}
const states = ['Present', 'Absent', 'Late', 'On Leave']
function Mark() {
  const { d, A, act, tell } = useApp(),
    [session, set] = useState(''),
    [day, pick] = useState(today()),
    [marks, mark] = useState({}),
    [location, locate] = useState(''),
    [batch, choose] = useState('')
  let c = get(d.classes, session)
  let users = d.people.filter(
    (p) =>
      p.role !== 'Admin' &&
      (A || p.role === 'Student') &&
      (!batch || p.batch === batch) &&
      (!session || c.targets.includes(p.id) || c.author === p.id),
  )
  const status = (p) =>
    marks[p.id] ||
    d.attendance.find(
      (a) => a.user === p.id && (session ? session === a.session : !a.session && a.date === day),
    )?.status ||
    'Present'
  return (
    <Form
      fields={[
        ['photo', 'Classroom photo (optional)', 'file', 'image/jpeg,image/png,image/webp', true],
      ]}
      onSave={(v) =>
        act(
          'mark',
          {
            ...v,
            session,
            date: day,
            location,
            marks: Object.fromEntries(users.map((p) => [p.id, status(p)])),
          },
          'Attendance saved',
        )
      }
    >
      <div className="wide stack">
        <button
          type="button"
          className="link"
          onClick={() =>
            navigator.geolocation
              ? navigator.geolocation.getCurrentPosition(
                  (p) => locate(p.coords.latitude.toFixed(5) + ', ' + p.coords.longitude.toFixed(5)),
                  () => tell('Location permission unavailable.', true),
                )
              : tell('No location service.', true)
          }
        >
          <MapPin />
          {location || 'Attach current location'}
        </button>
        <Select
          value={session}
          onChange={(s) => {
            set(s)
            mark({})
          }}
          placeholder="Daily roll call"
          options={d.classes.map((c) => [c.id, c.title + ' · ' + stamp(c.at)])}
        />
        {!session && (
          <input
            type="date"
            required
            value={day}
            onChange={(e) => {
              pick(e.target.value)
              mark({})
            }}
          />
        )}
        <Select placeholder="All batches" options={one(d.batches)} value={batch} onChange={choose} />
        {users.map((p) => (
          <div className="sectionhead" key={p.id}>
            <span>
              {p.name}
              <small> · {p.role}</small>
            </span>
            <Select
              options={states}
              value={status(p)}
              onChange={(v) => mark({ ...marks, [p.id]: v })}
            />
          </div>
        ))}
        {!users.length && <p>No matching attendees</p>}
      </div>
    </Form>
  )
}
export function Attendance() {
  const { d, A, S, m, modal, act, go } = useApp(),
    [q, set] = useState('')
  let arr = sorted(d.attendance).filter((a) => !q || a.created.startsWith(q))
  return (
    <>
      <Title title="Attendance" sub={attend(arr) + '% attendance across ' + arr.length + ' entries'}>
        <button className="btn" onClick={() => go('Calendar')}>
          <CalendarDays />
          Calendar
        </button>
        {!S && (
          <button className="btn primary" onClick={() => modal('Mark attendance', <Mark />)}>
            <ClipboardCheck />
            Mark attendance
          </button>
        )}
      </Title>
      <Table
        search
        tools={<input type="month" value={q} onChange={(e) => set(e.target.value)} />}
        heads={['Name', 'Date', 'Session', 'Status', 'Evidence', 'Correction']}
        rows={arr.map((a) => [
          name(d.people, a.user),
          date(a.created),
          get(d.classes, a.session)?.title || 'Daily',
          <Badge>{a.status}</Badge>,
          <div>
            <Resource file={a.photo} label="Photo" />
            {a.location}
          </div>,
          a.correction ? (
            <div>
              <small>
                {a.correction.status} · {a.correction.reason}
              </small>
              {A && (
                <div className="actions">
                  {['Approve', 'Decline'].map((x, i) => (
                    <button
                      key={x}
                      className="link"
                      onClick={() => act('decision', { id: a.id, accept: !i })}
                    >
                      {x}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : a.user === m.id ? (
            <button
              className="link"
              onClick={() =>
                modal(
                  'Request correction',
                  <Form
                    initial={{ id: a.id }}
                    fields={[
                      ['status', 'Requested status', 'select', states],
                      ['reason', 'Reason', 'textarea'],
                    ]}
                    onSave={(v) => act('correction', v, 'Sent for admin review')}
                  />,
                )
              }
            >
              Request change
            </button>
          ) : (
            '—'
          ),
        ])}
      />
    </>
  )
}
export function Profile() {
  const { act, m, d, A, modal } = useApp()
  return (
    <>
      <Title title="My profile" sub={m.role + ' · @' + m.username}>
        <button
          className="btn"
          onClick={() =>
            modal(
              'Change password',
              <Form
                fields={[
                  ['current', 'Current password', 'password'],
                  ['password', 'New password', 'password', { minLength: 10 }],
                ]}
                onSave={(v) => act('password', v, 'Password updated')}
              />,
            )
          }
        >
          <LockKeyhole />
          Change password
        </button>
      </Title>
      <div className="panel pad stack">
        <div className="person">
          <Avatar person={m} />
          {m.email}
        </div>
        <Form
          initial={m}
          fields={[
            ['name', 'Full name', 'text', { readOnly: !A }],
            ['mobile', 'Mobile', 'tel', {}, true],
            ['photo', 'Profile photo', 'file', 'image/jpeg,image/png,image/webp', true],
          ]}
          onSave={(v) => act('profile', v)}
        />
      </div>
      {A && (
        <div className="panel pad stack spaced">
          <h2>Certificate and report settings</h2>
          <Form
            initial={d.settings[0]}
            fields={[
              ['heading', 'Institution name'],
              ['signer', 'Authorised signatory'],
              ['accent', 'Certificate colour', 'color'],
              [
                'minimum',
                'Minimum attendance for automatic drafts (%)',
                'number',
                { min: 0, max: 100 },
              ],
              [
                'tutorMinimum',
                'Completed sessions for a tutor draft (0 disables)',
                'number',
                { min: 0, max: 10000 },
                true,
                true,
              ],
              ['signature', 'Authorised signature image', 'file', 'image/jpeg,image/png', true],
            ]}
            onSave={(v) => act('settings', v)}
          />
        </div>
      )}
    </>
  )
}
export function Activity() {
  const { d } = useApp()
  return (
    <>
      <Title title="Activity log" />
      <Table
        search
        heads={['Date', 'Account', 'Action', 'Details']}
        rows={sorted(d.log).map((l) => [
          stamp(l.created),
          name(d.people, l.user),
          l.action,
          l.detail || '—',
        ])}
      />
    </>
  )
}
