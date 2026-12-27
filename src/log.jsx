import React, { useEffect, useState } from 'react'
import { Copy, RefreshCw } from 'lucide-react'
import {
  useApp,
  get,
  name,
  request,
  sorted,
  stamp,
  Badge,
  Empty,
  Filters,
  Table,
  Title,
  row,
} from './ui'
// Plain words for what a person was doing.
const words = {
  state: 'Open the app',
  login: 'Sign in',
  logout: 'Sign out',
  forgot: 'Forgot password',
  reset: 'Set a new password',
  password: 'Change password',
  people: 'Save a student or tutor',
  import: 'Import students',
  assign: 'Assign a course',
  toggle: 'Activate or suspend',
  remove: 'Delete',
  removeRecording: 'Delete a recording',
  colleges: 'Save a college',
  batches: 'Save a batch',
  courses: 'Save a course',
  lessons: 'Save a video or PDF',
  progress: 'Watch a lesson',
  classes: 'Save a live class',
  tasks: 'Save a quiz, exam or assignment',
  news: 'Send an announcement',
  start: 'Start a quiz or exam',
  saveAnswers: 'Save answers',
  submit: 'Submit work',
  grade: 'Give marks',
  join: 'Join a live class',
  mark: 'Mark attendance',
  certs: 'Create a certificate',
  certificate: 'Decide on a certificate',
  settings: 'Save settings',
  profile: 'Save profile',
  upload: 'Upload a file',
  chunk: 'Upload a file',
  file: 'Open a file',
  Study: 'Study time',
}
const plain = (action) => words[action] || (action ? action[0].toUpperCase() + action.slice(1) : '—')
const who = (d, p) => get(d.people, p.person)?.name || (p.person ? 'Deleted account' : 'Not signed in')
const time = (at) => new Date(at).toLocaleString()
const text = (d, p) =>
  [
    'Problem: ' + p.message,
    'Time: ' + time(p.at),
    'Person: ' + who(d, p) + (p.role ? ' (' + p.role + ')' : ''),
    'Page: ' + p.page,
    'Doing: ' + plain(p.action) + ' [' + p.action + ']',
    'Code: ' + p.status,
    'Browser: ' + p.browser,
    p.detail && 'Details: ' + p.detail,
  ]
    .filter(Boolean)
    .join('\n')
function Problem({ p }) {
  const { d, tell } = useApp()
  return (
    <div className="stack">
      <pre className="problem">{text(d, p)}</pre>
      <div className="end">
        <button
          className="btn primary"
          onClick={() =>
            navigator.clipboard.writeText(text(d, p)).then(
              () => tell('Copied'),
              () => tell('Select the text and copy it.', true),
            )
          }
        >
          <Copy />
          Copy details
        </button>
      </div>
    </div>
  )
}
function Problems() {
  const { d, modal } = useApp(),
    [list, set] = useState(null),
    [error, fail] = useState(''),
    [f, filter] = useState({})
  const load = () => {
    fail('')
    request('problems', {})
      .then((x) => set(x.problems))
      .catch((e) => fail(e.message))
  }
  useEffect(load, [])
  if (error) return <p className="notice">{error}</p>
  if (!list) return <Empty text="Loading…" />
  const shown = list.filter((p) => Object.entries(f).every(([k, v]) => !v || p[k] === v)),
    pages = [...new Set(list.map((p) => p.page))].sort()
  return (
    <>
      <div className="logbar">
        <Filters
          data={f}
          set={filter}
          options={[
            [
              'kind',
              'All types',
              [
                ['App error', 'App errors'],
                ['Message', 'Messages shown'],
              ],
            ],
            ['page', 'All pages', pages.map((x) => [x, x])],
            ['role', 'Everyone', ['Student', 'Tutor', 'Admin'].map((x) => [x, x])],
          ]}
        />
        <button className="btn" onClick={load}>
          <RefreshCw />
          Refresh
        </button>
      </div>
      <Table
        search
        heads={['Time', 'Person', 'Page', 'Doing', 'Problem', 'Type', '']}
        rows={shown.map((p) =>
          row(
            [who(d, p), p.role, p.page, plain(p.action), p.message, p.kind].join(' '),
            stamp(p.at),
            <>
              {who(d, p)}
              <small className="block">{p.role}</small>
            </>,
            p.page,
            plain(p.action),
            p.message,
            <Badge>{p.kind}</Badge>,
            <button className="link" onClick={() => modal('Problem details', <Problem p={p} />, true)}>
              Details
            </button>,
          ),
        )}
      />
    </>
  )
}
export function Activity() {
  const { d } = useApp(),
    [tab, set] = useState('Problems')
  return (
    <>
      <Title
        title="Activity log"
        sub={
          tab === 'Problems'
            ? 'Every error and red message, from every page and every person. Kept for 60 days.'
            : 'Every change that was saved, and who made it.'
        }
      />
      <div className="tabs coursetabs" role="tablist">
        {['Problems', 'Activity'].map((x) => (
          <button
            key={x}
            role="tab"
            aria-selected={tab === x}
            className={tab === x ? 'on' : ''}
            onClick={() => set(x)}
          >
            {x}
          </button>
        ))}
      </div>
      {tab === 'Problems' ? (
        <Problems />
      ) : (
        <Table
          search
          heads={['Date', 'Account', 'Page', 'Action', 'Details']}
          rows={sorted(d.log).map((l) => [
            stamp(l.created),
            name(d.people, l.user),
            l.page || '—',
            plain(l.action),
            l.detail || '—',
          ])}
        />
      )}
    </>
  )
}
