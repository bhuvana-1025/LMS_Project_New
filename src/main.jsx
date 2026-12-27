import React, { useState, useEffect, useRef } from 'react'
import { Features } from './scene'
import { InstallApp } from './install'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  School,
  Library,
  BookOpen,
  CalendarDays,
  ChartNoAxesCombined,
  Video,
  MonitorPlay,
  ClipboardList,
  ClipboardCheck,
  FileQuestion,
  FolderOpen,
  Award,
  MessageSquareText,
  History,
  Settings,
  LogOut,
  Bell,
  Moon,
  Sun,
  Search,
  ChevronDown,
  Menu,
  X,
  UserRound,
  Layers,
  NotebookTabs,
  ChartPie,
  BookOpenCheck,
  LockKeyhole,
  CheckCircle,
  AlertCircle,
  LoaderCircle,
  PanelLeft,
  ChevronsUpDown,
  Play,
  FileChartColumn,
  ShieldCheck,
  Eye,
  EyeOff,
} from 'lucide-react'
import {
  Context,
  useApp,
  request,
  Brand,
  Avatar,
  Form,
  Modal,
  IconBtn,
  Empty,
  sorted,
  stamp,
  date,
  certified,
  report,
  trail,
} from './ui'
import { Home, Courses, Classroom, Calendar, Posts } from './learning'
import { People, Groups, Attendance, Profile } from './management'
import { Activity } from './log'
import { Students } from './students'
import { Tasks } from './tasks'
import { Certificates, Reports } from './reports'
import './style.css'
const defs = {
  Dashboard: [LayoutDashboard, Home],
  Students: [Users, Students],
  Tutors: [GraduationCap, People],
  Colleges: [School, Groups],
  Batches: [Layers, Groups],
  Courses: [BookOpen, Courses],
  'Study materials': [FolderOpen, Courses],
  'Live classes': [Video, Classroom],
  Recordings: [MonitorPlay, Classroom],
  Assignments: [ClipboardList, Tasks],
  'Quizzes & exams': [FileQuestion, Tasks],
  Evaluations: [BookOpenCheck, Tasks],
  Attendance: [ClipboardCheck, Attendance],
  Results: [ChartNoAxesCombined, Tasks],
  Certificates: [Award, Certificates],
  Reports: [FileChartColumn, Reports],
  Calendar: [CalendarDays, Calendar],
  Announcements: [MessageSquareText, Posts],
  Notifications: [Bell, Posts],
  'Activity log': [History, Activity],
  Settings: [Settings, Profile],
  'My profile': [UserRound, Profile],
}
const layouts = {
  Admin: [
    ['Workspace', 'Dashboard', 'Students', 'Tutors', 'Colleges', 'Batches'],
    [
      'Academics',
      'Courses',
      'Study materials',
      'Live classes',
      'Recordings',
      'Assignments',
      'Quizzes & exams',
      'Attendance',
    ],
    ['Management', 'Certificates', 'Reports', 'Announcements', 'Activity log', 'Settings'],
  ],
  Tutor: [
    ['Workspace', 'Dashboard', 'Students', 'Batches', 'Courses', 'Live classes', 'Recordings'],
    ['Assessment', 'Assignments', 'Quizzes & exams', 'Evaluations', 'Attendance', 'Reports'],
    ['Personal', 'Certificates', 'Announcements', 'My profile'],
  ],
  Student: [
    [
      'Learning',
      'Dashboard',
      'Courses',
      'Live classes',
      'Recordings',
      'Study materials',
      'Assignments',
      'Quizzes & exams',
    ],
    ['Progress', 'Attendance', 'Results', 'Certificates', 'Reports'],
    ['Personal', 'Calendar', 'Announcements', 'My profile'],
  ],
}
const display = (x, r) =>
  r !== 'Admin' && ['Courses', 'Students', 'Batches'].includes(x) ? 'My ' + x.toLowerCase() : x
const demos = {
  Admin: { username: 'admin' },
  Tutor: { username: 'priya' },
  Student: { username: 'anil', number: '2026001', college: 'Chennai Institute of Technology' },
}
const demoAccount = (role) => ({ role, ...demos[role], password: 'Learn@2026!' })
const portals = [
  ['Student', GraduationCap],
  ['Tutor', Users],
  ['Admin', ShieldCheck],
]
// Every role has its own login page: /student, /tutor and /admin. The home page links to them.
const portal = portals.find(
  ([name]) => location.pathname.toLowerCase().replace(/\/+$/, '') === '/' + name.toLowerCase(),
)?.[0]
function Login({ demo, legacy, login, reset }) {
  const role = portal || 'Student'
  const [mode, change] = useState(reset ? 'reset' : 'login'),
    [message, say] = useState(''),
    [visible, reveal] = useState(false),
    [fine, good] = useState(false),
    [busy, set] = useState(false)
  const signing = mode === 'login',
    choosing = signing && !portal,
    filled = signing && demo ? demoAccount(role) : {}
  async function submit(e) {
    e.preventDefault()
    let data = Object.fromEntries(new FormData(e.target))
    set(true)
    say('')
    good(false)
    try {
      if (signing) await login(data)
      else {
        if (mode === 'reset' && data.password !== data.again)
          throw Error('The two passwords are different.')
        const { again, ...sent } = data
        let r = await request(mode, mode === 'reset' ? { ...sent, secret: reset } : sent)
        change(mode === 'forgot' ? 'sent' : 'login')
        reveal(false)
        say(r.message)
        good(true)
      }
    } catch (e) {
      say(e.message)
    } finally {
      set(false)
    }
  }
  return (
    <div className="auth">
      <div className="authart">
        <Brand />
        <div className="authtext">
          <h2>
            Learn Today.
            <br />
            Lead Tomorrow.
          </h2>
          <p>Edu Connect is the learning platform for students, tutors and colleges.</p>
          <Features />
        </div>
        <small>© {new Date().getFullYear()} NextGen Learners</small>
      </div>
      <div className="login">
        <div>
          <h1>
            {
              {
                login: portal ? portal + ' login' : 'Welcome',
                forgot: 'Forgot password',
                sent: 'Check your email',
                reset: 'Choose a new password',
              }[mode]
            }
          </h1>
          {signing && (
            <p>
              {choosing ? 'Choose your login page.' : 'Sign in to continue to your learning portal.'}
            </p>
          )}
          {choosing && message && <p className="notice fine">{message}</p>}
          {choosing && (
            <>
              <nav className="portals" aria-label="Login pages">
                {portals
                  .filter(([name]) => name !== 'Admin')
                  .map(([name, Icon]) => (
                    <a key={name} className={name.toLowerCase()} href={'/' + name.toLowerCase()}>
                      <Icon />
                      <span>{name} login</span>
                    </a>
                  ))}
              </nav>
              <p className="authhelp">
                <a href="/admin">Administrator login</a>
              </p>
            </>
          )}
          {mode === 'forgot' && (
            <p>For tutors and students. We send a link to your registered email address.</p>
          )}
          {!choosing && (
            <form key={mode} onSubmit={submit}>
              {signing && <input type="hidden" name="role" value={role} />}
              {['login', 'forgot'].includes(mode) && (
                <label>
                  {signing ? 'Username' : 'Username or registered email'}
                  <input
                    key={'username' + (demo ? role : '')}
                    name="username"
                    autoComplete="username"
                    autoCapitalize="none"
                    required
                    defaultValue={filled.username || ''}
                  />
                </label>
              )}
              {['login', 'reset'].includes(mode) && (
                <div className="field">
                  <div className="secrethead">
                    <label htmlFor="secret">
                      {signing ? 'Password' : 'New password (10–128 characters)'}
                    </label>
                    {signing && !legacy && role !== 'Admin' && (
                      <button
                        type="button"
                        className="link"
                        onClick={() => {
                          say('')
                          good(false)
                          change('forgot')
                        }}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="secret">
                    <input
                      key={'password' + (demo ? role : '')}
                      name="password"
                      id="secret"
                      autoComplete={signing ? 'current-password' : 'new-password'}
                      type={visible ? 'text' : 'password'}
                      required
                      defaultValue={filled.password || ''}
                    />
                    <button
                      type="button"
                      aria-label={visible ? 'Hide password' : 'Show password'}
                      onClick={() => reveal(!visible)}
                    >
                      {visible ? <EyeOff /> : <Eye />}
                    </button>
                  </div>
                </div>
              )}
              {mode === 'reset' && (
                <label>
                  Type the new password again
                  <input
                    name="again"
                    type={visible ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                  />
                </label>
              )}
              {message && (
                <p className={fine ? 'notice fine' : 'notice'} role="alert">
                  {message}
                </p>
              )}
              {mode !== 'sent' && (
                <button disabled={busy} className="btn primary">
                  {signing
                    ? busy
                      ? 'Signing in…'
                      : 'Sign in as ' + role
                    : mode === 'forgot'
                      ? busy
                        ? 'Sending…'
                        : 'Send reset link'
                      : 'Change password'}
                </button>
              )}
            </form>
          )}
          {mode === 'reset' && (
            <button
              className="link"
              onClick={() => {
                say('')
                change('forgot')
              }}
            >
              Request a new link
            </button>
          )}
          {!signing && (
            <button
              className="link"
              onClick={() => {
                say('')
                good(false)
                change('login')
              }}
            >
              Back to sign in
            </button>
          )}
          {signing && portal && (
            <div className="authhelp">
              {demo && <p>Demo credentials are filled in.</p>}
              {!demo && portal !== 'Admin' && <p>Cannot sign in? Contact your administrator.</p>}
              <a href={{ Student: '/tutor', Tutor: '/student', Admin: '/' }[portal]}>
                {
                  {
                    Student: 'Go to tutor login',
                    Tutor: 'Go to student login',
                    Admin: 'Student and tutor login',
                  }[portal]
                }
              </a>
            </div>
          )}
          {signing && portal !== 'Admin' && <InstallApp />}
        </div>
      </div>
    </div>
  )
}
function Verify({ id }) {
  const [v, set] = useState(null)
  useEffect(() => {
    request('verify&id=' + encodeURIComponent(id))
      .then(set)
      .catch(() => set({ status: 'Unable to check' }))
  }, [])
  return (
    <div className="verify">
      <div className="panel">
        <Brand />
        <Award size={48} />
        <h1>{v?.status || 'Verifying…'}</h1>
        {v?.name && (
          <>
            <h2>{v.name}</h2>
            <p>
              {v.kind} • {v.course}
            </p>
            <p>Issued {date(v.issued)}</p>
          </>
        )}
        <code>{id}</code>
        <a href="/" className="btn primary">
          Open Edu Connect
        </a>
      </div>
    </div>
  )
}
function Switcher({ login }) {
  const { d, tell } = useApp()
  return (
    <div className="stack">
      <p>Explore the same classroom from each portal. Changes carry over when you switch.</p>
      {Object.keys(demos).map((role) => (
        <button
          key={role}
          className="switcher"
          onClick={() => login(demoAccount(role)).catch((e) => tell(e.message, true))}
        >
          <span className="tile tone0">
            {role === 'Student' ? <GraduationCap /> : role === 'Admin' ? <Settings /> : <Users />}
          </span>
          <span>
            <b>{role}</b>
            <small>@{demos[role].username}</small>
          </span>
          {role === d.me.role && <CheckCircle />}
        </button>
      ))}
    </div>
  )
}
// One broken page shows this message, and the rest of the app keeps working.
class Guard extends React.Component {
  state = { broken: false }
  static getDerivedStateFromError() {
    return { broken: true }
  }
  componentDidCatch(e, info) {
    report('The page could not be shown.', (e?.stack || e) + '\n' + info.componentStack, 'open page')
  }
  render() {
    return this.state.broken ? (
      <div className="panel pad stack">
        <h2>This page had a problem</h2>
        <p>It was reported to the Admin. Open another page, or load this one again.</p>
        <button className="btn primary" onClick={() => location.reload()}>
          Load again
        </button>
      </div>
    ) : (
      this.props.children
    )
  }
}
window.addEventListener('error', (e) => {
  if (e.error) report('Something on the page failed.', e.error.stack || e.message, 'use page')
})
window.addEventListener('unhandledrejection', (e) => {
  if (!e.reason?.status)
    report('Something on the page failed.', e.reason?.stack || e.reason, 'use page')
})
function App() {
  const [d, set] = useState(null),
    [{ demo, legacy }, setMode] = useState({}),
    [page, jump] = useState('Dashboard'),
    [entry, enter] = useState(null),
    [nav, show] = useState(false),
    [box, open] = useState(null),
    [toast, msg] = useState(null),
    [query, search] = useState(''),
    [focus, searching] = useState(false),
    [dark, theme] = useState(localStorage.eduTheme === 'dark'),
    [collapsed, collapse] = useState(false),
    [fatal, error] = useState('')
  const ref = useRef(),
    timer = useRef(),
    version = useRef(0),
    [reset] = useState(() => new URLSearchParams(location.hash.slice(1)).get('reset'))
  function tell(text, bad = false) {
    msg({ text, bad })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => msg(null), 4200)
  }
  const modal = (title, content, wide = false) => open({ title, content, wide })
  const close = () => open(null)
  const go = (name, item = null) => {
    jump(name)
    enter(item)
    close()
    show(false)
    search('')
    searching(false)
    window.scrollTo(0, 0)
  }
  async function refresh(initial = false) {
    let n = ++version.current
    try {
      let data = await request('state')
      if (n === version.current) set(data)
    } catch (e) {
      if (e.status === 401) {
        setMode({ demo: e.demo, legacy: e.legacy })
        close()
        set(false)
      } else if (initial) error(e.message)
    }
  }
  async function login(data) {
    version.current++
    let value = await request('login', data)
    set(value)
    go('Dashboard')
  }
  useEffect(() => {
    if (reset) {
      // The secret does not stay in the address bar or the browser history.
      history.replaceState({}, '', location.pathname)
      set(false)
    } else refresh(true).catch((e) => error(e.message))
    const key = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault()
        ref.current?.focus()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  useEffect(() => {
    if (!d?.me) return
    const t = setInterval(() => {
      if (!document.hidden) refresh()
    }, 8000)
    return () => clearInterval(t)
  }, [d?.me?.id])
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    localStorage.eduTheme = dark ? 'dark' : 'light'
  }, [dark])
  async function act(op, p = {}, message = 'Changes saved', dismiss = true) {
    try {
      let value = await request(op, p)
      version.current++
      set(value)
      if (dismiss) close()
      if (message) tell(message)
      if (value.warning)
        modal('Saved here, but not copied to the old LMS', <p className="lines">{value.warning}</p>)
      return value
    } catch (e) {
      // Watch time and quiz answers save in the background, and the next save includes them.
      const background = op === 'saveAnswers' || (op === 'progress' && !p.done)
      if (!(background && e.status === 409)) tell(e.message, true)
      if (e.status === 401) refresh()
      return null
    }
  }
  function confirm(title, text, fn) {
    modal(
      title,
      <div className="stack">
        <p>{text}</p>
        <div className="end">
          <button className="btn" onClick={close}>
            Cancel
          </button>
          <button className="btn danger" onClick={fn}>
            Confirm
          </button>
        </div>
      </div>,
    )
  }
  function remove(kind, id) {
    confirm(
      'Delete record?',
      'This permanently removes the record and its linked activity. This action cannot be undone.',
      () => act('remove', { kind, id }, 'Record deleted'),
    )
  }
  trail.page = d ? page : 'Login'
  trail.signed = !!d
  if (fatal)
    return (
      <div className="loading">
        {fatal}
        <button className="btn" onClick={() => location.reload()}>
          Try again
        </button>
      </div>
    )
  if (d === null)
    return (
      <div className="loading">
        <LoaderCircle className="spin" /> Opening Edu Connect…
      </div>
    )
  // Someone signed in with another role still gets the login page they opened.
  if (!d || (portal && !demo && d.me.role !== portal))
    return <Login {...{ demo, legacy, login, reset }} />
  let m = d.me,
    R = m.role,
    A = R === 'Admin',
    T = R === 'Tutor',
    S = R === 'Student',
    groups = layouts[R],
    unread = d.news.filter((n) => n.targets.includes(m.id) && !d.reads.some((r) => r.item === n.id))
  const pending = d.tasks.filter(
    (t) =>
      t.type === 'Assignment' &&
      !certified(d, m.id, t.course) &&
      !d.work.some((w) => w.task === t.id && w.status !== 'Resubmit') &&
      new Date(t.due) > new Date(),
  )
  const toApprove = d.certs.filter((c) => c.status === 'Pending').length
  const [I, Page] = defs[page]
  const options = [
    ...groups.flatMap((g) => g.slice(1).map((x) => [display(x, R), x])),
    ...d.courses.map((c) => [c.name, 'Courses', c.id]),
    ...d.tasks.map((t) => [t.title, t.type === 'Quiz' ? 'Quizzes & exams' : 'Assignments']),
    ...d.classes.map((c) => [c.title, 'Live classes']),
    ...d.people
      .filter((p) => !S && p.role !== 'Admin' && p.id !== m.id)
      .map((p) => [p.name, p.role + 's']),
  ]
    .filter(([l]) => l.toLowerCase().includes(query.toLowerCase()))
    .slice(0, 7)
  async function logout() {
    try {
      await request('logout', {})
      version.current++
      setMode({ demo: d.demo, legacy: d.legacy })
      set(false)
      go('Dashboard')
    } catch (e) {
      tell(e.message, true)
    }
  }
  return (
    <Context.Provider
      value={{
        d,
        m,
        A,
        T,
        S,
        page,
        entry,
        go,
        unread,
        pending,
        act,
        tell,
        modal,
        confirm,
        close,
        remove,
        refresh,
      }}
    >
      <div className={'shell ' + (collapsed ? 'compact ' : '') + (nav ? 'opened' : '')}>
        {nav && <button className="veil" onClick={() => show(false)} aria-label="Close menu" />}
        <aside>
          <button className="branding" onClick={() => go('Dashboard')}>
            <Brand />
            <div className="brandline">EDU CONNECT</div>
          </button>
          <nav>
            {groups.map(([section, ...items]) => (
              <div key={section}>
                <small>{section}</small>
                {items.map((x) => {
                  const [Icon] = defs[x]
                  return (
                    <button key={x} className={page === x ? 'active' : ''} onClick={() => go(x)}>
                      <Icon />
                      {display(x, R)}
                      {S && x === 'Assignments' && pending.length > 0 && <span>{pending.length}</span>}
                      {!S && x === 'Certificates' && toApprove > 0 && <span>{toApprove}</span>}
                    </button>
                  )
                })}
              </div>
            ))}
          </nav>
          <div className="footnav">
            {d.me.role !== 'Admin' && <InstallApp />}
            <button onClick={logout}>
              <LogOut />
              Sign out
            </button>
          </div>
        </aside>
        <div className="workspace">
          <header>
            <div className="left">
              <button className="icon mobile" onClick={() => show(true)} aria-label="Menu">
                <Menu />
              </button>
              <button
                className="icon desktop"
                aria-label="Toggle sidebar"
                onClick={() => collapse(!collapsed)}
              >
                <PanelLeft />
              </button>
              <b>{display(page, R)}</b>
            </div>
            <div className="search global">
              <Search />
              <input
                ref={ref}
                value={query}
                onChange={(e) => search(e.target.value)}
                onFocus={() => searching(true)}
                onBlur={() => setTimeout(() => searching(false), 200)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && options.length) go(options[0][1], options[0][2])
                  if (e.key === 'Escape') ref.current.blur()
                }}
                placeholder="Search courses, assignments…"
              />
              <kbd>Ctrl K</kbd>
              {focus && (
                <div className="results panel">
                  {options.map(([l, x, item], i) => (
                    <button key={i} onClick={() => go(x, item)}>
                      {l}
                    </button>
                  ))}
                  {!options.length && <Empty text="No matches" />}
                </div>
              )}
            </div>
            <div className="right">
              <IconBtn icon={dark ? Sun : Moon} label="Switch theme" onClick={() => theme(!dark)} />
              <div className="bell">
                <IconBtn icon={Bell} label="Notifications" onClick={() => go('Notifications')} />
                {unread.length > 0 && <i />}
              </div>
              <button
                className="account"
                onClick={() =>
                  d.demo ? modal('Switch demo portal', <Switcher login={login} />) : go('My profile')
                }
              >
                <Avatar person={m} />
                <span>
                  <b>{m.name}</b>
                  <small>
                    {R}
                    {d.demo ? ' · Demo' : ''}
                  </small>
                </span>
                <ChevronDown size={16} />
              </button>
            </div>
          </header>
          <main>
            <Guard key={page + m.id + (entry || '')}>
              <Page />
            </Guard>
          </main>
        </div>
      </div>
      <Modal box={box} close={close} />
      {toast && (
        <div className={'toast ' + (toast.bad ? 'error' : '')}>
          {toast.bad ? <AlertCircle /> : <CheckCircle />}
          {toast.text}
        </div>
      )}
    </Context.Provider>
  )
}
const verification = new URLSearchParams(location.search).get('verify')
createRoot(document.getElementById('root')).render(
  verification ? <Verify id={verification} /> : <App />,
)
