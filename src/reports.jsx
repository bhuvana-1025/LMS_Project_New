import React, { useState, useEffect } from 'react'
import {
  Download,
  Eye,
  Check,
  Plus,
  Edit3,
  RotateCcw,
  FileText,
  FileSpreadsheet,
  Ban,
  ShieldCheck,
  Search,
} from 'lucide-react'
import {
  get,
  one,
  sorted,
  name,
  useApp,
  local,
  date,
  today,
  stamp,
  Select,
  Form,
  Resource,
  Title,
  Table,
  Badge,
  IconBtn,
  Empty,
  attend,
  progress,
  average,
  pct,
  download,
  Filters,
  fileURL,
  certified,
} from './ui'
const kinds = {
  Student: ['Course Completion', 'Internship', 'Participation', 'Achievement'],
  Tutor: ['Training Completion', 'Appreciation', 'Experience', 'Faculty Participation'],
}
const url = (c) => location.origin + '/?verify=' + encodeURIComponent(c.id)
function Draft({ c }) {
  const { d, act } = useApp()
  return (
    <Form
      initial={
        c
          ? {
              ...c,
              role: get(d.people, c.user)?.role,
              targets: [c.user],
              start: c.start.slice(0, 10),
              end: c.end.slice(0, 10),
            }
          : { role: 'Student', end: today() }
      }
      fields={(v) => [
        ['role', 'Recipient type', 'select', ['Student', 'Tutor']],
        ['kind', 'Certificate type', 'select', kinds[v.role]],
        ['course', 'Course', 'select', one(d.courses)],
        ['duration', 'Duration'],
        ['start', 'Start date', 'date'],
        ['end', 'End date', 'date'],
        [
          'targets',
          'Recipients',
          'multi',
          one(d.people.filter((p) => p.role === v.role && p.courses.includes(v.course))),
        ],
      ]}
      submit="Save for approval"
      onSave={(v) => act('certs', v, 'Draft saved')}
    />
  )
}
async function certFile(d, c) {
  return (await import('./export')).certificate(d, c, url(c))
}
function Preview({ c }) {
  const { d } = useApp(),
    [src, set] = useState(''),
    [err, error] = useState('')
  useEffect(() => {
    let s
    certFile(d, c)
      .then((b) => {
        s = URL.createObjectURL(b)
        set(s)
      })
      .catch((e) => error(e.message))
    return () => s && URL.revokeObjectURL(s)
  }, [])
  return src ? (
    <div className="stack">
      <iframe title="Certificate preview" className="preview" src={src} />
      {c.status === 'Approved' && (
        <a className="btn primary" href={src} download={c.id + '.pdf'}>
          Download PDF
        </a>
      )}
    </div>
  ) : (
    <p>{err || 'Preparing preview…'}</p>
  )
}
export function Certificates() {
  const { d, A, T, modal, act, confirm, tell } = useApp()
  let list = sorted(d.certs),
    pending = list.filter((c) => c.status === 'Pending')
  const decision = (status, ids) =>
    confirm(
      status === 'Approved'
        ? 'Approve certificates?'
        : status === 'Reissue'
          ? 'Reissue as a new draft?'
          : 'Revoke certificate?',
      status === 'Approved'
        ? 'The selected certificates will be available to recipients.'
        : 'The current certificate will no longer verify.',
      () => act('certificate', { status, ids }, 'Certificates updated'),
    )
  return (
    <>
      <Title
        title={A || T ? 'Certificates' : 'My certificates'}
        sub={
          A
            ? 'Review drafts before making them available to recipients.'
            : T
              ? 'Approve the certificates of your students. Your own certificates are here too.'
              : 'Download your verified certificates.'
        }
      >
        {(A || T) && (
          <>
            {pending.length > 0 && (
              <button
                className="btn"
                onClick={() =>
                  decision(
                    'Approved',
                    pending.map((c) => c.id),
                  )
                }
              >
                Approve all ({pending.length})
              </button>
            )}
            {A && (
              <button className="btn primary" onClick={() => modal('Generate certificates', <Draft />)}>
                <Plus />
                Generate
              </button>
            )}
          </>
        )}
      </Title>
      <Table
        search
        heads={['Recipient', 'Certificate', 'Course', 'Status', 'Actions']}
        rows={list.map((c) => [
          c.recipient || name(d.people, c.user),
          c.kind,
          c.title || name(d.courses, c.course),
          <Badge>{c.status}</Badge>,
          <div className="actions">
            <IconBtn
              label="Preview"
              icon={Eye}
              onClick={() => modal('Certificate preview', <Preview c={c} />, true)}
            />
            {c.status === 'Approved' && (
              <>
                <button
                  className="link"
                  onClick={async () => {
                    try {
                      download(await certFile(d, c), c.id + '.pdf')
                    } catch (e) {
                      tell(e.message, true)
                    }
                  }}
                >
                  <Download />
                  PDF
                </button>
                <a href={url(c)} className="icon" target="_blank" rel="noreferrer" title="Verify">
                  <ShieldCheck />
                </a>
              </>
            )}
            {T && c.status === 'Pending' && (
              <button className="link" onClick={() => decision('Approved', [c.id])}>
                Approve
              </button>
            )}
            {A &&
              (c.status === 'Pending' ? (
                <>
                  <IconBtn
                    icon={Edit3}
                    label="Edit"
                    onClick={() => modal('Edit draft', <Draft c={c} />)}
                  />
                  <button className="link" onClick={() => decision('Approved', [c.id])}>
                    Approve
                  </button>
                </>
              ) : (
                <IconBtn icon={RotateCcw} label="Reissue" onClick={() => decision('Reissue', [c.id])} />
              ))}
            {A && c.status !== 'Revoked' && (
              <IconBtn icon={Ban} label="Revoke" onClick={() => decision('Revoked', [c.id])} />
            )}
          </div>,
        ])}
      />
    </>
  )
}
// Current courses and the ones completed before.
const learned = (p) => [...new Set([...p.courses, ...(p.past || [])])]
const types = [
  'Student performance',
  'Individual student',
  'College summary',
  'Department summary',
  'Batch summary',
  'Course completion',
  'Attendance',
  'Assignment submissions',
  'Quiz and examination',
  'Tutor performance',
  'Live classes',
  'Certificate issuance',
  'Monthly report',
  'Annual report',
]
export function report(d, f, type) {
  const inRange = (t) => (!f.from || t?.slice(0, 10) >= f.from) && (!f.to || t?.slice(0, 10) <= f.to)
  let pupils = d.people.filter(
    (p) =>
      p.role === 'Student' &&
      (!f.student || p.id === f.student) &&
      (!f.tutor || p.tutors.includes(f.tutor)) &&
      (!f.college || f.college === p.college) &&
      (!f.department || f.department === p.department) &&
      (!f.batch || f.batch === p.batch) &&
      (!f.course || learned(p).includes(f.course)),
  )
  const course = (id) => !f.course || id === f.course
  const eligible = (x) =>
    get(pupils, x) ||
    (get(d.people, x)?.role === 'Tutor' &&
      (!f.tutor || x === f.tutor) &&
      !f.student &&
      !f.college &&
      !f.department &&
      !f.batch)
  let marks = d.work.filter((w) => {
    let t = get(d.tasks, w.task)
    return (
      get(pupils, w.user) &&
      inRange(w.created) &&
      t &&
      course(t.course) &&
      (!f.tutor || t.author === f.tutor)
    )
  })
  let sessions = d.classes.filter(
    (c) =>
      inRange(c.at) &&
      course(c.course) &&
      (!f.tutor || f.tutor === c.author) &&
      c.targets.some((id) => get(pupils, id)),
  )
  let roll = d.attendance.filter(
    (a) => eligible(a.user) && inRange(a.created) && (a.session ? get(sessions, a.session) : !f.course),
  )
  let details = pupils.map((p) => [
    p.name,
    p.number,
    name(d.colleges, p.college),
    average(
      learned(p)
        .filter(course)
        .map((c) => progress(d, c, p.id).percent),
    ) + '%',
    attend(roll.filter((a) => a.user === p.id)) + '%',
    average(marks.filter((w) => w.user === p.id && w.status === 'Graded').map((w) => w.score)) + '%',
  ])
  let i = types.indexOf(type)
  if ([2, 3, 4].includes(i)) {
    const key = (p) => [name(d.colleges, p.college), p.department, name(d.batches, p.batch)][i - 2]
    return [
      [type, 'Learners', 'Progress', 'Attendance', 'Grade'],
      [...new Set(pupils.map(key))].map((k) => {
        let group = details.filter((r, j) => key(pupils[j]) === k)
        return [
          k,
          group.length,
          ...[3, 4, 5].map((n) => average(group.map((r) => parseInt(r[n]))) + '%'),
        ]
      }),
    ]
  }
  if (i === 1 && pupils.length === 1) {
    const person = pupils[0]
    return [
      ['Learner', 'Course', 'Progress', 'Attendance', 'Graded work', 'Avg. score'],
      learned(person)
        .filter(course)
        .map((c) => {
          const grades = marks.filter(
            (w) => w.status === 'Graded' && w.user === person.id && get(d.tasks, w.task)?.course === c,
          )
          const records = roll.filter(
            (a) => a.user === person.id && get(d.classes, a.session)?.course === c,
          )
          return [
            person.name,
            name(d.courses, c),
            progress(d, c, person.id).percent + '%',
            records.length ? attend(records) + '%' : '—',
            grades.length,
            grades.length ? average(grades.map((w) => w.score)) + '%' : '—',
          ]
        }),
    ]
  }
  if (i === 5)
    return [
      ['Student', 'Course', 'Lessons', 'Progress', 'Status'],
      pupils.flatMap((p) =>
        learned(p)
          .filter(course)
          .map((c) => {
            let pr = progress(d, c, p.id)
            return [
              p.name,
              name(d.courses, c),
              pr.n + '/' + pr.total,
              pr.percent + '%',
              certified(d, p.id, c) ? 'Completed' : 'In progress',
            ]
          }),
      ),
    ]
  if (i === 6)
    return [
      ['Name', 'Date', 'Session', 'Status'],
      roll.map((a) => [
        name(d.people, a.user),
        date(a.created),
        get(d.classes, a.session)?.title || 'Daily',
        a.status,
      ]),
    ]
  if (i === 7 || i === 8)
    return [
      ['Student', 'Assessment', 'Submitted', 'Status', 'Score', 'Feedback'],
      marks
        .filter((w) => get(d.tasks, w.task)?.type === (i === 7 ? 'Assignment' : 'Quiz'))
        .map((w) => [
          name(d.people, w.user),
          get(d.tasks, w.task).title,
          stamp(w.created),
          w.status,
          w.score ?? '—',
          w.feedback || '—',
        ]),
    ]
  if (i === 9)
    return [
      ['Tutor', 'Students', 'Sessions', 'Attendance', 'Reviews'],
      d.people
        .filter((t) => t.role === 'Tutor' && eligible(t.id))
        .map((t) => [
          t.name,
          pupils.filter((p) => p.tutors.includes(t.id)).length,
          sessions.filter((c) => c.author === t.id).length,
          attend(roll.filter((a) => a.user === t.id)) + '%',
          marks.filter((w) => get(d.tasks, w.task).author === t.id && w.status === 'Graded').length,
        ]),
    ]
  if (i === 10)
    return [
      ['Session', 'Course', 'Date', 'Minutes', 'Invited'],
      sessions.map((c) => [
        c.title,
        name(d.courses, c.course),
        stamp(c.at),
        c.duration,
        c.targets.filter((id) => get(pupils, id)).length,
      ]),
    ]
  if (i === 11)
    return [
      ['Recipient', 'Type', 'Course', 'Issue date', 'Status'],
      d.certs
        .filter((c) => eligible(c.user) && course(c.course) && inRange(c.issued || c.created))
        .map((c) => [
          name(d.people, c.user),
          c.kind,
          name(d.courses, c.course),
          date(c.issued),
          c.status,
        ]),
    ]
  if (i >= 12) {
    let key = (s) => s.slice(0, i === 12 ? 7 : 4)
    let months = [
      ...new Set(
        [...marks, ...roll, ...pupils.filter((p) => inRange(p.created))].map((x) => key(x.created)),
      ),
    ].sort()
    return [
      ['Period', 'Enrolments', 'Submissions', 'Attendance', 'Sessions'],
      months.map((k) => [
        k,
        pupils.filter((x) => key(x.created) === k).length,
        marks.filter((x) => key(x.created) === k).length,
        attend(roll.filter((x) => key(x.created) === k)) + '%',
        sessions.filter((x) => key(x.at) === k).length,
      ]),
    ]
  }
  return [['Student', 'Register no.', 'College', 'Progress', 'Attendance', 'Grade'], details]
}
export function Reports() {
  let { d, S, T, A, tell } = useApp(),
    [type, choose] = useState(types[0]),
    [f, set] = useState({})
  const students = one(d.people.filter((p) => p.role === 'Student')),
    options = types.filter(
      (t, i) => A || (T && ![9, 11].includes(i)) || (S && ![2, 3, 4, 9].includes(i)),
    )
  let [heads, rows] = report(d, f, type)
  async function save(ext) {
    try {
      let b = await (await import('./export')).makeReport(d, type, heads, rows, ext, f)
      download(b, 'NextGen-' + type.replaceAll(' ', '-') + '.' + ext)
    } catch (e) {
      tell(e.message, true)
    }
  }
  return (
    <>
      <Title title="Reports & analytics" sub="Export the records in your current selection.">
        {['pdf', 'xlsx', 'csv'].map((e) => (
          <button className={'btn ' + (e === 'pdf' ? 'primary' : '')} key={e} onClick={() => save(e)}>
            <Download />
            {e === 'xlsx' ? 'Excel' : e.toUpperCase()}
          </button>
        ))}
      </Title>
      <div className="panel pad filterpanel">
        <div className="tools">
          <Select
            options={options}
            value={type}
            onChange={(x) => {
              choose(x)
              if (x === types[1]) set({ ...f, student: f.student || students[0]?.[0] })
            }}
          />
          {['from', 'to'].map((k) => (
            <label key={k}>
              {k}
              <input
                type="date"
                value={f[k] || ''}
                onChange={(e) => set({ ...f, [k]: e.target.value })}
              />
            </label>
          ))}
          <button
            className="link"
            onClick={() => {
              set({})
              choose(types[0])
            }}
          >
            Clear
          </button>
        </div>
        <Filters
          data={f}
          set={set}
          options={[
            ['course', 'All courses', one(d.courses)],
            ...(!S
              ? [
                  ['college', 'All colleges', one(d.colleges)],
                  [
                    'department',
                    'All departments',
                    [...new Set(d.people.map((p) => p.department).filter(Boolean))],
                  ],
                  ['batch', 'All batches', one(d.batches)],
                  ['student', 'All students', students],
                ]
              : []),
            ...(A ? [['tutor', 'All tutors', one(d.people.filter((p) => p.role === 'Tutor'))]] : []),
          ]}
        />
      </div>
      <div className="sectionhead spaced">
        <h2>{type}</h2>
        <small>
          {rows.length} {rows.length === 1 ? 'record' : 'records'}
        </small>
      </div>
      <Table heads={heads} rows={rows} />
    </>
  )
}
