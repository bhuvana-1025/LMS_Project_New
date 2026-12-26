import { Button } from './components/ui/button'
import React, { createContext, useContext, useEffect, useState } from 'react'
import * as D from '@radix-ui/react-dialog'
import {
  X,
  Check,
  ChevronDown,
  Search,
  FileUp,
  Download,
  ArrowDownToLine,
  Info,
  LoaderCircle,
} from 'lucide-react'
export const Context = createContext(null),
  useApp = () => useContext(Context)
export const get = (arr, id) => arr?.find((x) => x.id === id)
export const name = (arr, id) => get(arr, id)?.name || '—'
// The tutors of a course. With a student, only the tutors assigned to that student.
export const courseTutors = (d, course, student) =>
  d.people.filter(
    (t) =>
      t.role === 'Tutor' &&
      t.courses?.includes(course) &&
      (!student || (student.courses.includes(course) && student.tutors.includes(t.id))),
  )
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
// Course completions to show: all for the Admin, and for a tutor only those of their own students.
export const completions = (d) =>
  d.certs
    .filter((c) => c.kind === 'Course Completion' && c.status === 'Approved')
    .map((c) => ({ c, p: get(d.people, c.user) }))
    .filter(
      ({ c, p }) =>
        p &&
        (d.me.role === 'Admin' ||
          p.past?.includes(c.course) ||
          (p.tutors?.includes(d.me.id) && p.courses.includes(c.course))),
    )
    .sort((a, b) => String(b.c.issued).localeCompare(String(a.c.issued)))
// The best final exam mark of a student in a course.
export const examMark = (d, user, course) => {
  const marks = d.work
    .filter((w) => w.user === user && w.status === 'Graded')
    .filter((w) => {
      const t = get(d.tasks, w.task)
      return t?.course === course && t.category === 'Exam'
    })
    .map((w) => Number(w.score))
  return marks.length ? Math.max(...marks) + '%' : '—'
}
// Matches the server: the furthest unfinished course is current, and any others wait.
export function currentCourse(d, s) {
  const done = (id) => d.progress.find((p) => p.user === s.id && p.course === id)?.done.length || 0
  return s.courses
    .filter((id) => get(d.courses, id)?.status === 'Published' && !certified(d, s.id, id))
    .reduce((best, id) => (best === undefined || done(id) > done(best) ? id : best), undefined)
}
export const tutorNames = (list) =>
  list.length
    ? (list.length === 1 ? 'Tutor: ' : 'Tutors: ') + list.map((t) => t.name).join(', ')
    : 'Tutor not assigned yet'
export const one = (arr) => arr.map((x) => [x.id, x.name || x.title])
export const choices = (a) => a.map((x) => (Array.isArray(x) ? x : [x, x]))
export const date = (s, options = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  !s ? '—' : new Date(s).toLocaleDateString('en-IN', options)
export const clock = (s) =>
  new Date(s)
    .toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
    .toUpperCase()
// The year is shown only when it is not the current one.
export const stamp = (s) =>
  date(s, {
    day: 'numeric',
    month: 'short',
    ...(new Date(s).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }),
  }) +
  ' · ' +
  clock(s)
export const local = (s) => {
  let t = new Date(s || Date.now())
  return new Date(+t - t.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
export const today = () => local().slice(0, 10)
export const pct = (n, t) => (t ? Math.round((100 * n) / t) : 0)
export const average = (arr) =>
  arr.length ? Math.round(arr.reduce((n, x) => n + Number(x), 0) / arr.length) : 0
export const attend = (arr) =>
  pct(arr.filter((x) => ['Present', 'Late'].includes(x.status)).length, arr.length)
export const lessons = (d, c) =>
  d.lessons.filter((l) => l.course === c).sort((a, b) => a.order - b.order)
export const isDocument = (l) => l.kind === 'Document'
export const progress = (d, c, user = d.me.id) => {
  let p = d.progress.find((r) => r.user === user && r.course === c) || { done: [], positions: {} },
    ls = lessons(d, c),
    videos = ls.filter((l) => !isDocument(l)),
    n = ls.filter((l) => p.done.includes(l.id)).length
  return {
    ...p,
    n,
    total: ls.length,
    percent: pct(n, ls.length),
    resume:
      videos.find((l) => l.id === p.last && !p.done.includes(l.id) && !l.locked) ||
      videos.find((l) => !p.done.includes(l.id)) ||
      videos[0],
  }
}
export const fileURL = (f) =>
  typeof f === 'string'
    ? f === '/wireframe.mp4' || f.startsWith('https://')
      ? f
      : ''
    : f?.key
      ? '/api?op=file&id=' + encodeURIComponent(f.key)
      : ''
export const sorted = (arr) => [...arr].sort((a, b) => new Date(b.created) - new Date(a.created))
export const download = (b, n) => {
  let a = document.createElement('a')
  a.href = URL.createObjectURL(b)
  a.download = n
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 20000)
}
// Sends problems of the browser to the Admin's problem log. The same problem is sent once per visit.
export const trail = { page: 'Login', signed: false }
const waiting = [],
  sent = new Set()
export function report(message, detail, action) {
  const key = message + action + trail.page
  if (sent.has(key) || sent.size > 30) return
  sent.add(key)
  waiting.push({ page: trail.page, action, message, detail: String(detail || '').slice(0, 3000) })
  flush()
}
async function flush() {
  if (!trail.signed) return
  while (waiting.length) {
    const item = waiting.shift()
    try {
      const r = await fetch('/api?op=problem', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-edu': '1' },
        body: JSON.stringify(item),
      })
      if (r.status === 401) return
    } catch {
      // No connection. It is sent with the next request that works.
      waiting.unshift(item)
      return
    }
  }
}
export async function request(op, p, raw = false) {
  try {
    const out = await send(op, p, raw)
    if (waiting.length) flush()
    return out
  } catch (e) {
    // The server records its own answers. This is for no answer at all.
    if (!e.status) {
      report('The server did not answer.', e.message, op.split('&')[0])
      throw Error('The server did not answer. Check the connection and try again.')
    }
    throw e
  }
}
async function send(op, p, raw) {
  let r = await fetch(
    '/api?op=' + op,
    p !== undefined
      ? {
          method: 'POST',
          headers: {
            'content-type': raw ? 'application/octet-stream' : 'application/json',
            'x-edu': '1',
            'x-page': trail.page,
          },
          body: raw ? p : JSON.stringify(p),
        }
      : { cache: 'no-store', headers: { 'x-page': trail.page } },
  )
  let out = await r.json()
  if (!r.ok)
    throw Object.assign(Error(out.error || 'Request failed.'), {
      status: r.status,
      demo: out.demo,
      legacy: out.legacy,
    })
  return out
}
export function Brand() {
  return (
    <div className="brand">
      <div className="mark">
        <img src="/nextgen.webp" alt="" />
      </div>
      <div>
        <b>
          <em>Next</em>Gen
        </b>
        <small>LEARNERS</small>
      </div>
    </div>
  )
}
export function Avatar({ person }) {
  return person?.photo ? (
    <img className="avatar" src={fileURL(person.photo)} />
  ) : (
    <span className="avatar">
      {person?.name
        .split(' ')
        .slice(0, 2)
        .map((a) => a[0])
        .join('')
        .toUpperCase()}
    </span>
  )
}
export function Select({ options, value, onChange, placeholder, ...other }) {
  return (
    <div className="select">
      <select {...other} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
        {placeholder && <option value="">{placeholder}</option>}
        {choices(options).map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
      <ChevronDown size={15} />
    </div>
  )
}
export function Upload({ value, onChange, accept }) {
  const [percent, set] = useState(null),
    { tell } = useApp()
  async function change(e) {
    let f = e.target.files[0]
    if (!f) return
    set(0)
    try {
      let info = await request('upload', { name: f.name, size: f.size })
      for (let i = 0; i < f.size; i += 3000000) {
        await request('chunk&id=' + info.key + '&part=' + i / 3000000, f.slice(i, i + 3000000), true)
        set(Math.min(100, Math.ceil(((i + 3000000) / f.size) * 100)))
      }
      onChange(info)
    } catch (e) {
      tell(e.message, true)
    } finally {
      set(null)
      e.target.value = ''
    }
  }
  return (
    <div className="flex items-center gap-2">
      <label className="upload">
        <FileUp size={18} />
        {percent !== null ? 'Uploading ' + percent + '%' : value?.name || 'Choose file'}
        <input type="file" hidden accept={accept} onChange={change} disabled={percent !== null} />
        {percent !== null && <input className="uploading" required value="" onChange={() => {}} />}
      </label>
      {value && (
        <button type="button" className="icon" onClick={() => onChange(null)}>
          <X />
        </button>
      )}
    </div>
  )
}
export function Resource({ file, label }) {
  return file ? (
    <a className="btn soft" href={fileURL(file)} download={file.name || ''}>
      <Download />
      {label || file.name || 'Download'}
    </a>
  ) : null
}
export function Form({ fields, initial = {}, onSave, submit = 'Save changes', children, extra }) {
  const [v, set] = useState(initial),
    [busy, waiting] = useState(false)
  const { tell } = useApp()
  const change = (k, x) => set((v) => ({ ...v, [k]: x }))
  return (
    <form
      className="fields"
      onSubmit={async (e) => {
        e.preventDefault()
        waiting(true)
        try {
          await onSave(v)
        } catch (e) {
          tell(e.message, true)
        } finally {
          waiting(false)
        }
      }}
    >
      {(typeof fields === 'function' ? fields(v) : fields)
        .filter(Boolean)
        .map(([k, l, t = 'text', options, optional, wide]) => {
          let val = v[k],
            fn = (x) => change(k, x),
            elem = {
              value: val ?? '',
              required: !optional,
              onChange: (e) => fn(e.target.value),
              'aria-label': l,
            }
          return (
            <div
              className={wide || ['textarea', 'file', 'multi'].includes(t) ? 'wide field' : 'field'}
              key={k}
            >
              <label>
                {l}
                {!optional && t !== 'checkbox' && <span className="req"> *</span>}
              </label>
              {t === 'select' ? (
                <Select {...elem} options={options} placeholder={'Choose…'} onChange={fn} />
              ) : t === 'multi' ? (
                <div className="checklist">
                  {choices(options).map(([x, label]) => (
                    <label key={x}>
                      <input
                        type="checkbox"
                        checked={val?.includes(x) || false}
                        onChange={(e) =>
                          fn(e.target.checked ? [...(val || []), x] : val.filter((a) => a !== x))
                        }
                      />
                      {label}
                    </label>
                  ))}
                  {!options.length && <span>No eligible options</span>}
                </div>
              ) : t === 'file' ? (
                <Upload value={val} onChange={fn} accept={options} />
              ) : t === 'checkbox' ? (
                <label className="check">
                  <input type="checkbox" checked={!!val} onChange={(e) => fn(e.target.checked)} />
                  Enabled
                </label>
              ) : t === 'textarea' ? (
                <textarea rows={3} {...elem} />
              ) : (
                <input type={t} {...elem} {...options} />
              )}
            </div>
          )
        })}
      {extra?.(v, change)}
      {children}
      <div className="wide end">
        <Button disabled={busy}>
          {busy ? <LoaderCircle className="spin" /> : <Check />}
          {submit}
        </Button>
      </div>
    </form>
  )
}
export function Modal({ box, close }) {
  return (
    <D.Root open={!!box} onOpenChange={(x) => !x && close()}>
      <D.Portal>
        <D.Overlay className="overlay" />
        <D.Content className={'modal ' + (box?.wide ? 'big' : '')} aria-describedby={undefined}>
          <div className="modhead">
            <D.Title>{box?.title}</D.Title>
            <D.Close className="icon" aria-label="Close">
              <X />
            </D.Close>
          </div>
          <div className="modbody">{box?.content}</div>
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}
export function Badge({ children }) {
  return (
    <span
      className={
        'badge ' +
        ([
          'Present',
          'Published',
          'Active',
          'Approved',
          'Graded',
          'Completed',
          'Passed',
          'Joined',
        ].includes(children)
          ? 'green'
          : ['Revoked', 'Absent', 'Suspended', 'Overdue', 'Failed', 'App error'].includes(children)
            ? 'red'
            : ['Pending', 'Submitted', 'Resubmit', 'On Leave', 'Message'].includes(children)
              ? 'orange'
              : '')
      }
    >
      {children}
    </span>
  )
}
export function Title({ title, sub, children }) {
  return (
    <div className="title">
      <div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}
export function Empty({ text = 'No records yet.' }) {
  return (
    <div className="empty">
      <Info size={21} />
      {text}
    </div>
  )
}
export function Table({ heads, rows, search = false, pageSize = 10, placeholder = 'Search…', tools }) {
  let [q, set] = useState(''),
    [n, page] = useState(0)
  let matches = rows.filter(
      (r) =>
        !q ||
        String(r.search || r.flat().join(' '))
          .toLowerCase()
          .includes(q.toLowerCase()),
    ),
    pages = Math.ceil(matches.length / pageSize),
    i = Math.min(n, Math.max(0, pages - 1))
  return (
    <section className="panel tablepanel">
      {(search || tools) && (
        <div className="tools">
          {search && (
            <div className="search">
              <Search />
              <input
                placeholder={placeholder}
                value={q}
                onChange={(e) => {
                  set(e.target.value)
                  page(0)
                }}
              />
            </div>
          )}
          {tools}
        </div>
      )}
      <div className="scroller">
        <table>
          <thead>
            <tr>
              {heads.map((x) => (
                <th key={x}>{x}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matches.slice(i * pageSize, i * pageSize + pageSize).map((r, j) => (
              <tr key={j}>
                {r.map((v, k) => (
                  <td key={k}>{v ?? '—'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!matches.length && <Empty text={q ? 'No matches. Try another search.' : undefined} />}
      {pages > 1 && (
        <div className="pager">
          <button disabled={!i} onClick={() => page(i - 1)}>
            Previous
          </button>
          Page {i + 1} of {pages}
          <button disabled={i >= pages - 1} onClick={() => page(i + 1)}>
            Next
          </button>
        </div>
      )}
    </section>
  )
}
export const row = (search, ...cells) => Object.assign(cells, { search })
export function Stats({ items }) {
  return (
    <div className="stats">
      {items.map(([title, value, I, fn], i) => (
        <button key={title} disabled={!fn} onClick={fn} className="panel">
          <span className={'tile tone' + (i % 4)}>
            <I />
          </span>
          <span>
            {title}
            <b>{value}</b>
          </span>
        </button>
      ))}
    </div>
  )
}
export function Meter({ value }) {
  return (
    <div className="meter">
      <i style={{ width: value + '%' }} />
    </div>
  )
}
export function IconBtn({ icon: Icon, label, onClick }) {
  return (
    <Button type="button" variant="ghost" aria-label={label} title={label} onClick={onClick}>
      <Icon />
    </Button>
  )
}
export function Filters({ data, options, set }) {
  return (
    <div className="tools">
      {options.map(([k, l, o]) => (
        <Select
          key={k}
          aria-label={l}
          placeholder={l}
          options={o}
          value={data[k]}
          onChange={(x) => set({ ...data, [k]: x })}
        />
      ))}
    </div>
  )
}
