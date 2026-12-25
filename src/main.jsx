import React, { useState, useEffect, useRef } from 'react'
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
} from './ui'
import { Home, Courses, Classroom, Calendar, Posts } from './learning'
import { People, Groups, Attendance, Activity, Profile } from './management'
import { Tasks } from './tasks'
import { Certificates, Reports } from './reports'
import './style.css'
const defs = {
  Dashboard: [LayoutDashboard, Home],
  Students: [Users, People],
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
function Login({ demo, login, reset }) {
  const [role, choose] = useState('Student'),
    [mode, change] = useState(reset ? 'reset' : 'login'),
    [message, say] = useState(''),
    [busy, set] = useState(false)
  async function submit(e) {
    e.preventDefault()
    let data = Object.fromEntries(new FormData(e.target))
    set(true)
    try {
      if (mode === 'login') await login({ ...data, role })
      else {
        let r = await request(mode, { ...data, secret: reset })
        say(r.message)
        change('login')
        history.replaceState({}, '', location.pathname)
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
        <img className="authpic" src="/design-studio.png" alt="" />
        <h1>Edu Connect</h1>
        <p>Learn Today. Lead Tomorrow.</p>
      </div>
      <div className="login">
        <div>
          <div className="over">NEXTGEN LEARNERS</div>
          <h1>
            {mode === 'login'
              ? 'Welcome back'
              : mode === 'forgot'
                ? 'Recover access'
                : 'Choose a password'}
          </h1>
          {mode === 'login' && (
            <div className="tabs">
              {Object.keys(demos)
                .reverse()
                .map((r) => (
                  <button
                    className={r === role ? 'on' : ''}
                    key={r}
                    onClick={() => {
                      choose(r)
                      say('')
                    }}
                  >
                    {r}
                  </button>
                ))}
            </div>
          )}
          <form key={mode + role} onSubmit={submit}>
            {(mode === 'reset'
              ? ['password']
              : mode === 'forgot'
                ? ['username']
                : role === 'Student'
                  ? ['college', 'number', 'username', 'password']
                  : ['username', 'password']
            ).map((k) => (
              <label key={k}>
                {
                  {
                    college: 'College name',
                    number: 'Register number',
                    username: 'Username',
                    password: 'Password',
                  }[k]
                }
                <input
                  name={k}
                  required
                  type={k === 'password' ? 'password' : 'text'}
                  defaultValue={mode === 'login' && demo ? demoAccount(role)[k] || '' : ''}
                />
              </label>
            ))}
            {message && <p>{message}</p>}
            <button disabled={busy} className="btn primary">
              {mode === 'login'
                ? 'Sign in as ' + role
                : mode === 'forgot'
                  ? 'Request reset'
                  : 'Change password'}
            </button>
          </form>
          <button
            className="link"
            onClick={() => {
              say('')
              change(mode === 'login' ? 'forgot' : 'login')
            }}
          >
            {mode === 'login' ? 'Forgot password?' : 'Back to sign in'}
          </button>
          {demo && <p>Demo credentials are filled in. Choose a portal and sign in to explore.</p>}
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
function App() {
  const [d, set] = useState(null),
    [demo, setDemo] = useState(false),
    [page, jump] = useState('Dashboard'),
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
    reset = new URLSearchParams(location.search).get('reset')
  function tell(text, bad = false) {
    msg({ text, bad })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => msg(null), 4200)
  }
  const modal = (title, content, wide = false) => open({ title, content, wide })
  const close = () => open(null)
  const go = (name) => {
    jump(name)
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
        setDemo(e.demo)
        if (initial && e.demo && !sessionStorage.eduSignedOut) {
          try {
            await login(demoAccount('Student'))
          } catch (err) {
            if (err.status === 401) set(false)
            else throw err
          }
        } else {
          close()
          set(false)
        }
      } else if (initial) error(e.message)
    }
  }
  async function login(data) {
    version.current++
    let value = await request('login', data)
    sessionStorage.removeItem('eduSignedOut')
    set(value)
    go('Dashboard')
  }
  useEffect(() => {
    if (reset) set(false)
    else refresh(true).catch((e) => error(e.message))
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
      return value
    } catch (e) {
      tell(e.message, true)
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
  if (!d) return <Login {...{ demo, login, reset }} />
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
      !d.work.some((w) => w.task === t.id && w.status !== 'Resubmit') &&
      new Date(t.due) > new Date(),
  )
  const [I, Page] = defs[page]
  const options = [
    ...groups.flatMap((g) => g.slice(1).map((x) => [display(x, R), x])),
    ...d.courses.map((c) => [c.name, 'Courses']),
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
      sessionStorage.eduSignedOut = '1'
      setDemo(d.demo)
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
                    </button>
                  )
                })}
              </div>
            ))}
          </nav>
          <div className="footnav">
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
                  if (e.key === 'Enter' && options.length) go(options[0][1])
                  if (e.key === 'Escape') ref.current.blur()
                }}
                placeholder="Search courses, assignments…"
              />
              <kbd>Ctrl K</kbd>
              {focus && (
                <div className="results panel">
                  {options.map(([l, x], i) => (
                    <button key={i} onClick={() => go(x)}>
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
            <Page key={page + m.id} />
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
