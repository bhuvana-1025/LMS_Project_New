import React, { useEffect, useState, useRef } from 'react'
import {
  BarChart,
  Bar,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Cell,
  AreaChart,
  Area,
} from 'recharts'
import {
  Users,
  Video,
  CalendarDays,
  BookOpen,
  BookOpenCheck,
  GraduationCap,
  School,
  Award,
  CheckCircle2,
  Clock,
  ClipboardList,
  ListChecks,
  FileQuestion,
  MonitorPlay,
  Play,
  ChevronRight,
  ChevronLeft,
  Layers,
  Plus,
  Edit3,
  Trash2,
  Archive,
  Lock,
  Pause,
  BookOpenText,
  FileText,
  Radio,
  Download,
  Paperclip,
  BarChart3,
  CheckCheck,
  CalendarPlus,
  MessageSquare,
  FileUp,
  AlarmClock,
} from 'lucide-react'
import {
  useApp,
  one,
  get,
  choices,
  date,
  today,
  stamp,
  clock,
  local,
  name,
  sorted,
  progress,
  lessons,
  attend,
  pct,
  average,
  fileURL,
  Select,
  Form,
  Resource,
  Empty,
  Title,
  Stats,
  Meter,
  IconBtn,
  Badge,
  Table,
  row,
} from './ui'
const art = ['Design', 'Development', 'Analytics', 'Marketing']
const theme = (c) => Math.max(0, ['c0', 'c1', 'c2', 'c3'].indexOf(c.id))
function Artwork({ c }) {
  const t = theme(c)
  if (c.thumbnail) return <img className="art" src={fileURL(c.thumbnail)} alt="" />
  return (
    <div className={'art art' + t}>
      <div className="orbits" />
      <div className="dots" />
      {t === 0 ? (
        <div className="fig">
          <i />
          <i />
          <i />
          <i />
          <i />
        </div>
      ) : t === 1 ? (
        <div className="editor">
          <div>● ● ●</div>
          <b>&lt;/&gt;</b>
        </div>
      ) : t === 2 ? (
        <div className="bars">
          <i />
          <i />
          <i />
          <svg viewBox="0 0 110 55">
            <path
              d="M6 49L37 24L56 34L100 4M80 3L102 3L99 23"
              fill="none"
              stroke="white"
              strokeWidth="6"
              strokeLinecap="round"
            />
          </svg>
        </div>
      ) : (
        <div className="fig meg">
          <Radio />
        </div>
      )}
    </div>
  )
}
function LearningChart() {
  const { d, m } = useApp(),
    [week, set] = useState('0')
  let data = Array.from({ length: 7 }, (_, i) => {
    let t = new Date()
    t.setDate(t.getDate() - 6 + i - 7 * week)
    return {
      label: date(t, { weekday: 'short' }),
      Hours: +(
        d.log
          .filter(
            (x) => x.action === 'Study' && local(x.created).slice(0, 10) === local(t).slice(0, 10),
          )
          .reduce((s, l) => s + l.seconds, 0) / 3600
      ).toFixed(2),
    }
  })
  let minutes = Math.round(data.reduce((s, x) => s + x.Hours, 0) * 60)
  return (
    <section className="panel chart">
      <div className="sectionhead">
        <h2>Learning activity</h2>
        <Select
          options={[
            [0, 'Last 7 days'],
            [1, 'Prior 7 days'],
          ]}
          value={week}
          onChange={set}
        />
      </div>
      <div className="hours">
        {Math.floor(minutes / 60)}h {minutes % 60}m <small>total study time</small>
      </div>
      <div className="chartbox">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, left: -24, right: 0, bottom: -5 }}>
            <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--line)" />
            <XAxis
              dataKey="label"
              axisLine={false}
              tickLine={false}
              tickMargin={9}
              tick={{ fill: 'var(--muted)', fontSize: 12 }}
            />
            <YAxis
              tick={{ fill: 'var(--muted)', fontSize: 12 }}
              tickLine={false}
              axisLine={false}
              tickFormatter={(x) => x + 'h'}
              allowDecimals={false}
              interval={0}
            />
            <Tooltip
              contentStyle={{
                background: 'var(--panel)',
                borderRadius: 12,
                borderColor: 'var(--line)',
              }}
              cursor={{ fill: 'transparent' }}
            />
            <Bar dataKey="Hours" radius={[5, 5, 2, 2]} barSize={20}>
              {data.map((x, i) => (
                <Cell
                  key={i}
                  fill={x.Hours === Math.max(...data.map((y) => y.Hours)) ? '#6544f4' : '#c9bfff'}
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}
function UpNext() {
  const { d, S, go } = useApp()
  const arr = [
    ...d.classes
      .filter((c) => new Date(c.at).getTime() + 60000 * c.duration > Date.now())
      .map((c) => ({ ...c, where: 'Live classes', type: 'Live class' })),
    ...d.tasks
      .filter(
        (t) =>
          new Date(t.due) > new Date() &&
          (!S || !d.work.some((w) => w.task === t.id && ['Graded', 'Submitted'].includes(w.status))),
      )
      .map((t) => ({ ...t, at: t.due, where: t.type === 'Quiz' ? 'Quizzes & exams' : 'Assignments' })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
  return (
    <section className="panel up">
      <div className="sectionhead">
        <h2>Up next</h2>
        <button className="link" onClick={() => go('Calendar')}>
          <CalendarDays size={17} />
          Calendar
        </button>
      </div>
      {arr.slice(0, 4).map((c) => {
        let I = c.type === 'Quiz' ? FileQuestion : c.type === 'Assignment' ? ClipboardList : Video
        return (
          <button key={c.id} className="event" onClick={() => go(c.where)}>
            <span className={'tile tone' + (c.type === 'Quiz' ? 2 : c.type === 'Assignment' ? 1 : 0)}>
              <I />
            </span>
            <span>
              <small>{c.type}</small>
              <b>{c.title}</b>
              <small>{stamp(c.at)}</small>
            </span>
            <ChevronRight />
          </button>
        )
      })}
      {!arr.length && <Empty text="Your schedule is clear." />}
    </section>
  )
}
function LearningHero({ c }) {
  const { d, modal, go } = useApp()
  const p = c && progress(d, c.id)
  return (
    <div className="hero">
      <div className="rings" />
      <img src="/design-studio.png" alt="A laptop with a design canvas and stylus" />
      <div className="herotext">
        <div className="over">
          <span />
          Continue learning
        </div>
        <h2>{c?.name || 'Your classroom'}</h2>
        {p?.resume ? (
          <>
            <p>
              Lesson {p.resume.order} &nbsp; · &nbsp; {p.resume.title}
            </p>
            <div className="heroprogress">
              <Meter value={p.percent} />
              <strong>{p.percent}%</strong>
            </div>
            <button
              className="btn gold"
              onClick={() => modal(c.name, <Player course={c.id} start={p.resume.id} />, true)}
            >
              <Play size={15} fill="currentColor" />
              Resume lesson
            </button>
          </>
        ) : (
          <button className="btn gold" onClick={() => go('Courses')}>
            View courses
          </button>
        )}
      </div>
    </div>
  )
}
function CourseCard({ c }) {
  const { d, S, A, modal, remove } = useApp(),
    p = progress(d, c.id)
  const open = () => modal(c.name, <Player course={c.id} start={p.resume?.id} />, true)
  const tutors = d.people.filter((x) => x.role === 'Tutor' && x.courses?.includes(c.id))
  return (
    <article className="panel coursecard">
      <button className="coursebutton" onClick={open}>
        <Artwork c={c} />
        <div className="cardbody">
          <h3>{c.name}</h3>
          <small>{tutors[0]?.name || 'NextGen Learners'}</small>
          {S ? (
            <>
              <Meter value={p.percent} />
              <div className="count">
                <span>
                  {p.n} of {p.total} lessons
                </span>
                <b>{p.percent}%</b>
              </div>
            </>
          ) : (
            <div className="count">
              <Badge>{c.status}</Badge>
              <span>{p.total} lessons</span>
            </div>
          )}
        </div>
      </button>
      {A && (
        <div className="actions bottom">
          <button className="link" onClick={() => modal('Edit course', <CourseForm c={c} />)}>
            Edit course
          </button>
          <IconBtn label="Delete course" icon={Trash2} onClick={() => remove('courses', c.id)} />
        </div>
      )}
    </article>
  )
}
function Staff() {
  const { A, T, d, m, go, modal } = useApp()
  let students = d.people.filter((p) => p.role === 'Student'),
    tutors = d.people.filter((p) => p.role === 'Tutor'),
    waiting = d.work.filter((w) => w.status === 'Submitted'),
    grades = d.work.filter((w) => w.status === 'Graded')
  let counts = [
    ['Students', students.length, Users],
    ['Courses', d.courses.length, BookOpen],
    ...(A
      ? [
          ['Tutors', tutors.length, GraduationCap],
          ['Colleges', d.colleges.length, School],
        ]
      : [
          ['To evaluate', waiting.length, ListChecks],
          ['Avg. score', average(grades.map((w) => w.score)) + '%', Award],
        ]),
  ]
  const data = Array.from({ length: 6 }, (_, i) => {
    let t = new Date()
    t.setDate(1)
    t.setMonth(t.getMonth() - 5 + i)
    return {
      month: date(t, { month: 'short' }),
      Students: students.filter((s) => s.created.slice(0, 7) === local(t).slice(0, 7)).length,
    }
  })
  const list = [
    ['Active courses', d.courses.filter((c) => c.status === 'Published').length, 'Courses'],
    [
      'Course completions',
      d.progress.filter((p) => progress(d, p.course, p.user).percent === 100).length,
      'Reports',
    ],
    ['Upcoming classes', d.classes.filter((c) => Date.parse(c.at) > Date.now()).length, 'Live classes'],
    [
      'Sessions completed',
      d.classes.filter((c) => Date.parse(c.at) + c.duration * 60000 < Date.now()).length,
      'Recordings',
    ],
    ['Pending evaluations', waiting.length, A ? 'Assignments' : 'Evaluations'],
    ['Submitted work', d.work.filter((w) => w.status !== 'In progress').length, 'Assignments'],
    ['Attendance', attend(d.attendance) + '%', 'Attendance'],
    ['Average grade', average(grades.map((w) => w.score)) + '%', 'Reports'],
    ['Certificates issued', d.certs.filter((c) => c.status === 'Approved').length, 'Certificates'],
  ]
  return (
    <>
      <Stats
        items={counts.map(([l, n, I]) => [
          l,
          n,
          I,
          () => go(l === 'To evaluate' ? 'Evaluations' : l === 'Avg. score' ? 'Reports' : l),
        ])}
      />
      <div className="homegrid">
        <div className="stack">
          <section className="panel pad">
            <div className="sectionhead">
              <h2>Student enrolment</h2>
              <small>Last 6 months</small>
            </div>
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={data} margin={{ left: -26, top: 18, right: 15 }}>
                <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 4" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} />
                <Area
                  type="monotone"
                  dataKey="Students"
                  stroke="#6745ef"
                  strokeWidth={3}
                  fill="#c7bcff"
                  fillOpacity={0.46}
                />
                <Tooltip contentStyle={{ background: 'var(--panel)' }} />
              </AreaChart>
            </ResponsiveContainer>
          </section>
          <section className="panel pad">
            <h2>Academic overview</h2>
            <div className="summary">
              {list.map(([l, n, where]) => (
                <button key={l} onClick={() => go(where)}>
                  {l}
                  <b>{n}</b>
                </button>
              ))}
            </div>
          </section>
        </div>
        <div className="stack">
          <UpNext />
          <section className="panel pad stack">
            <h2>Quick actions</h2>
            {(A
              ? ['Students', 'Tutors', 'Courses', 'Certificates']
              : ['Assignments', 'Quizzes & exams', 'Evaluations', 'Attendance']
            ).map((l) => (
              <button key={l} className="btn soft" onClick={() => go(l)}>
                {l}
              </button>
            ))}
          </section>
        </div>
      </div>
    </>
  )
}
export function Home() {
  const { d, S, T, m, go } = useApp()
  const courses = [...d.courses].sort((a, b) =>
    String(progress(d, b.id).updated || '').localeCompare(progress(d, a.id).updated || ''),
  )
  let c = courses.find((c) => progress(d, c.id).percent < 100) || courses[0]
  return (
    <>
      <Title
        title={'Welcome back, ' + m.name.split(' ')[0] + '!'}
        sub={
          S
            ? 'Pick up where you left off and see what’s ahead.'
            : T
              ? 'Review submissions and plan your upcoming classes.'
              : 'Here’s what’s happening across your learning programmes.'
        }
      >
        <button className="date" onClick={() => go('Calendar')}>
          <CalendarDays />
          {date(new Date(), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
        </button>
      </Title>
      {S ? (
        <>
          <div className="homegrid top">
            <LearningHero c={c} />
            <LearningChart />
          </div>
          <div className="homegrid lower">
            <div>
              <div className="sectionhead">
                <h2>My courses</h2>
                <button className="link" onClick={() => go('Courses')}>
                  View all <ChevronRight size={16} />
                </button>
              </div>
              <div className="cards">
                {courses.slice(0, 3).map((c) => (
                  <CourseCard key={c.id} c={c} />
                ))}
                {!courses.length && <Empty text="No courses assigned yet." />}
              </div>
              <div className="sectionhead spaced">
                <h2>My progress</h2>
                <button className="link" onClick={() => go('Reports')}>
                  My reports
                </button>
              </div>
              <Stats
                items={[
                  [
                    'Overall progress',
                    average(courses.map((c) => progress(d, c.id).percent)) + '%',
                    BookOpen,
                    () => go('Courses'),
                  ],
                  ['Attendance', attend(d.attendance) + '%', CheckCircle2, () => go('Attendance')],
                  ['Certificates', d.certs.length, Award, () => go('Certificates')],
                ]}
              />
            </div>
            <div className="stack">
              <UpNext />
            </div>
          </div>
          <div className="sectionhead spaced">
            <h2>Recent results</h2>
          </div>
          <Table
            heads={['Assessment', 'Score', 'Feedback']}
            rows={sorted(d.work)
              .filter((w) => w.status === 'Graded')
              .slice(0, 4)
              .map((w) => [get(d.tasks, w.task)?.title, w.score + '%', w.feedback])}
          />
        </>
      ) : (
        <Staff />
      )}
    </>
  )
}
function CourseForm({ c }) {
  const { act } = useApp()
  return (
    <Form
      initial={c || { status: 'Draft', threshold: 100, sequential: true }}
      fields={[
        ['name', 'Course title'],
        ['duration', 'Duration'],
        ['description', 'Description', 'textarea'],
        ['objectives', 'Learning objectives', 'textarea'],
        ['thumbnail', 'Course thumbnail', 'file', 'image/png,image/jpeg,image/webp', true],
        ['status', 'Publication', 'select', ['Draft', 'Published', 'Archived']],
        ['threshold', 'Completion %', 'number', { min: 1, max: 100 }],
        ['sequential', 'Sequential lessons', 'checkbox'],
      ]}
      onSave={(v) => act('courses', v, 'Course saved')}
    />
  )
}
function LessonForm({ course, l }) {
  const { d, act } = useApp()
  return (
    <Form
      initial={
        l || {
          course,
          order: 1 + Math.max(0, ...lessons(d, course).map((l) => +l.order)),
          download: true,
        }
      }
      fields={[
        ['title', 'Lesson title'],
        ['order', 'Lesson number', 'number', { min: 1 }],
        ['chapter', 'Chapter'],
        ['module', 'Module'],
        ['description', 'Lesson notes', 'textarea'],
        ['video', 'Upload video', 'file', 'video/mp4,video/webm', true],
        ['url', 'YouTube or HTTPS video link', 'url', {}, true, true],
        [
          'attachment',
          'Study material',
          'file',
          '.pdf,.docx,.doc,.pptx,.ppt,.zip,.xlsx,.csv,.txt,.jpg,.png',
          true,
        ],
        ['download', 'Allow resource download', 'checkbox'],
      ]}
      onSave={(v) => act('lessons', { ...v, order: +v.order }, 'Lesson saved')}
    />
  )
}
export function Media({ file, url, position = 0, onTime, onDone }) {
  const [speed, set] = useState('1'),
    ref = useRef()
  let yt = url?.match(
    /(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/,
  )
  if (!file && yt)
    return (
      <iframe
        title="Lesson video"
        className="video"
        allowFullScreen
        src={'https://www.youtube-nocookie.com/embed/' + yt[1]}
      />
    )
  if (!file && !url?.startsWith('https://')) return null
  return (
    <>
      <video
        className="video"
        controls
        playsInline
        ref={ref}
        src={fileURL(file) || url}
        onLoadedMetadata={(e) => {
          e.target.currentTime = position
        }}
        onTimeUpdate={(e) => onTime?.(e.target.currentTime)}
        onEnded={onDone}
      />
      <div className="speed">
        <small>Playback</small>
        <Select
          value={speed}
          onChange={(x) => {
            set(x)
            ref.current.playbackRate = +x
          }}
          options={['0.5', '0.75', '1', '1.25', '1.5', '2'].map((x) => [x, x + '×'])}
        />
      </div>
    </>
  )
}
function Player({ course, start }) {
  const { d, S, A, modal, act, remove } = useApp(),
    c = get(d.courses, course),
    ls = lessons(d, course),
    p = progress(d, course)
  const [id, select] = useState(start || ls[0]?.id)
  const l = get(ls, id),
    pos = useRef(0),
    since = useRef(Date.now())
  useEffect(() => {
    if (!S || !l || l.locked) return
    pos.current = p.positions[l.id] || 0
    since.current = Date.now()
    const tick = () => {
      let seconds = Math.floor((Date.now() - since.current) / 1000)
      since.current = Date.now()
      if (seconds > 0) act('progress', { lesson: id, position: pos.current, seconds }, null, false)
    }
    let timer = setInterval(tick, 15000)
    return () => {
      clearInterval(timer)
      tick()
    }
  }, [id])
  useEffect(() => {
    let el = document.querySelector('.curriculum .chosen')
    if (el) el.parentElement.scrollTop = Math.max(0, el.offsetTop - el.parentElement.offsetTop - 100)
  }, [id])
  const finish = async (advance) => {
    let result = await act(
      'progress',
      { lesson: id, position: 0, done: true },
      'Lesson completed',
      false,
    )
    if (result && advance) {
      let next = ls[ls.indexOf(l) + 1]
      if (next) select(next.id)
    }
  }
  return (
    <div className="player">
      <div>
        <p>{c.description}</p>
        <small>
          {c.duration} · {c.objectives}
        </small>
        {l && !l.locked && (
          <div className="stack spaced" key={id}>
            <div>
              <small>
                {l.chapter} · {l.module}
              </small>
              <h2>{l.title}</h2>
            </div>
            <Media
              file={l.video}
              url={l.url}
              position={p.positions[id]}
              onTime={(x) => (pos.current = x)}
              onDone={() => S && finish(false)}
            />
            <p className="notes">{l.description}</p>
            <div className="actions">
              {(!S || l.download) && <Resource file={l.attachment} />}
              {S && (
                <button className="btn primary" onClick={() => finish(true)}>
                  <CheckCircle2 />
                  {p.done.includes(l.id) ? 'Completed' : 'Complete lesson'}
                </button>
              )}
              {A && (
                <>
                  <button
                    className="btn"
                    onClick={() => modal('Edit lesson', <LessonForm l={l} course={course} />)}
                  >
                    Edit lesson
                  </button>
                  <IconBtn label="Delete lesson" icon={Trash2} onClick={() => remove('lessons', id)} />
                </>
              )}
            </div>
          </div>
        )}
      </div>
      <div className="curriculum">
        <div className="sectionhead">
          <h3>Course content</h3>
          {A && (
            <button
              className="link"
              onClick={() => modal('Add lesson', <LessonForm course={course} />)}
            >
              <Plus />
              Lesson
            </button>
          )}
          {S && <small>{p.percent}%</small>}
        </div>
        {ls.map((x, i) => {
          let group = ls.filter((y) => y.module === x.module)
          return (
            <React.Fragment key={x.id}>
              {ls[i - 1]?.module !== x.module && (
                <small>
                  {x.module}{' '}
                  {S && ' · ' + group.filter((y) => p.done.includes(y.id)).length + '/' + group.length}
                </small>
              )}
              <button
                disabled={!!x.locked}
                className={x.id === id ? 'chosen' : ''}
                onClick={() => select(x.id)}
              >
                {x.locked ? <Lock /> : p.done.includes(x.id) ? <CheckCircle2 /> : <Play />}
                {x.order}. {x.title}
              </button>
            </React.Fragment>
          )
        })}
        {!ls.length && <Empty text="No lessons yet." />}
      </div>
    </div>
  )
}
export function Courses() {
  const { d, A, S, modal, page } = useApp(),
    [q, set] = useState(''),
    [c, filter] = useState('')
  let materials = page === 'Study materials'
  return (
    <>
      <Title
        title={materials ? page : S ? 'My courses' : 'Courses'}
        sub={
          materials
            ? 'Lesson notes, videos and resources.'
            : 'Explore course content and learning milestones.'
        }
      >
        {A &&
          (materials ? (
            <button
              className="btn primary"
              disabled={!d.courses.length}
              onClick={() => modal('Add lesson', <LessonForm course={c || d.courses[0]?.id} />)}
            >
              <Plus />
              Add lesson
            </button>
          ) : (
            <button className="btn primary" onClick={() => modal('Create course', <CourseForm />)}>
              <Plus />
              New course
            </button>
          ))}
      </Title>
      {materials ? (
        <Table
          search
          tools={
            <Select placeholder="All courses" value={c} onChange={filter} options={one(d.courses)} />
          }
          heads={['Lesson', 'Course', 'Module', 'Resources']}
          rows={d.lessons
            .filter((l) => !l.locked && (!c || l.course === c))
            .sort((a, b) => a.order - b.order)
            .map((l) => [
              l.title,
              name(d.courses, l.course),
              l.module,
              <div className="actions">
                <button
                  className="link"
                  onClick={() =>
                    modal(name(d.courses, l.course), <Player course={l.course} start={l.id} />, true)
                  }
                >
                  Open
                </button>
                {(!S || l.download) && <Resource file={l.attachment} />}
              </div>,
            ])}
        />
      ) : (
        <>
          <div className="tools">
            <input placeholder="Find a course" value={q} onChange={(e) => set(e.target.value)} />
          </div>
          <div className="cards catalog">
            {d.courses
              .filter((c) => c.name.toLowerCase().includes(q.toLowerCase()))
              .map((c) => (
                <CourseCard c={c} key={c.id} />
              ))}
          </div>
          {!d.courses.length && <Empty />}
        </>
      )}
    </>
  )
}
export function audience(d, v, all = false) {
  let people = d.people.filter(
    (s) =>
      s.id !== d.me.id &&
      (all || (s.role === 'Student' && s.courses.includes(v.course))) &&
      (!v.batch || s.batch === v.batch),
  )
  return [
    ['batch', 'Filter by batch', 'select', one(d.batches), true],
    ['targets', all ? 'Recipients' : 'Students', 'multi', one(people)],
  ]
}
export function targetIds(d, v, all = false) {
  return audience(d, v, all)[1][3]
    .map((x) => x[0])
    .filter((id) => v.everyone || v.targets?.includes(id))
}
export function SelectAll({ v, change }) {
  return (
    <label className="wide check">
      <input
        type="checkbox"
        checked={!!v.everyone}
        onChange={(e) => change('everyone', e.target.checked)}
      />
      Include everyone in this selection
    </label>
  )
}
function Schedule({ c }) {
  const { d, act } = useApp()
  return (
    <Form
      initial={{
        ...c,
        at: local(c?.at),
        duration: c?.duration || 60,
        course: c?.course || d.courses[0]?.id,
      }}
      fields={(v) => [
        ['title', 'Session title'],
        ['course', 'Course', 'select', one(d.courses)],
        ['at', 'Date and time', 'datetime-local'],
        ['duration', 'Minutes', 'number', { min: 1, max: 900 }],
        ['url', 'Meeting link (required for future classes)', 'url', {}, true, true],
        ['description', 'Class notes', 'textarea', {}, true],
        ['recording', 'Class recording', 'file', 'video/mp4,video/webm', true],
        ...audience(d, v),
      ]}
      extra={(v, change) => <SelectAll {...{ v, change }} />}
      onSave={(v) =>
        act(
          'classes',
          { ...v, at: new Date(v.at).toISOString(), targets: targetIds(d, v) },
          'Class saved',
        )
      }
    />
  )
}
export function Classroom() {
  const { d, S, A, page, modal, remove, tell, act } = useApp(),
    [course, filter] = useState(''),
    [day, when] = useState('')
  const recorded = page === 'Recordings',
    arr = d.classes
      .filter(
        (c) =>
          (!recorded || c.recording) &&
          (!course || c.course === course) &&
          (!day || local(c.at).startsWith(day)),
      )
      .sort((a, b) => (Date.parse(a.at) - Date.parse(b.at)) * (recorded ? -1 : 1))
  const past = (c) => Date.parse(c.at) + 60000 * c.duration < Date.now()
  const ordered = recorded ? arr : [...arr.filter((c) => !past(c)), ...arr.filter(past).reverse()]
  return (
    <>
      <Title
        title={page}
        sub={
          recorded
            ? 'Revisit your classroom sessions.'
            : 'Meeting links and session times in your local time zone.'
        }
      >
        {!S && (
          <button
            className="btn primary"
            onClick={() => modal(recorded ? 'Add a recording' : 'Schedule class', <Schedule />)}
          >
            <Plus />
            {recorded ? 'Add recording' : 'Schedule class'}
          </button>
        )}
      </Title>
      <Table
        heads={['Class', 'Course', 'Time', 'Duration', 'Actions']}
        search
        tools={
          <>
            <Select
              placeholder="All courses"
              value={course}
              onChange={filter}
              options={one(d.courses)}
            />
            <input type="date" value={day} onChange={(e) => when(e.target.value)} />
          </>
        }
        rows={ordered.map((c) => [
          c.title,
          name(d.courses, c.course),
          stamp(c.at),
          c.duration + ' min' + (!S ? ' · ' + Object.keys(c.joined || {}).length + ' opened link' : ''),
          <div className="actions">
            {c.recording && (
              <button className="link" onClick={() => modal(c.title, <Recording c={c} />, true)}>
                <Play />
                Watch
              </button>
            )}
            {!recorded &&
              (past(c) ? (
                <Badge>Ended</Badge>
              ) : c.url ? (
                <a
                  className="btn primary"
                  rel="noreferrer"
                  target="_blank"
                  href={c.url}
                  onClick={() => act('join', { id: c.id }, null, false)}
                >
                  Join now
                </a>
              ) : (
                <small>Link pending</small>
              ))}
            {!S && (
              <>
                <IconBtn
                  label="Edit session"
                  icon={Edit3}
                  onClick={() => modal('Edit session', <Schedule c={c} />)}
                />
                {A && (
                  <IconBtn
                    label="Remove session"
                    icon={Trash2}
                    onClick={() => remove('classes', c.id)}
                  />
                )}
              </>
            )}
          </div>,
        ])}
      />
    </>
  )
}
function Recording({ c }) {
  const { m } = useApp(),
    k = m.id + c.id
  return (
    <>
      <Media
        file={c.recording}
        position={Number(localStorage[k]) || 0}
        onTime={(x) => (localStorage[k] = x)}
        onDone={() => (localStorage[k] = 0)}
      />
      <p>{c.description}</p>
    </>
  )
}
export function Calendar() {
  const { d, go, m } = useApp(),
    [offset, set] = useState(0),
    [sel, pick] = useState(today())
  let time = new Date()
  time.setDate(1)
  time.setMonth(time.getMonth() + offset)
  const events = [
    ...d.classes.map((x) => ({ ...x, page: 'Live classes' })),
    ...d.tasks.map((x) => ({
      ...x,
      page: x.type === 'Quiz' ? 'Quizzes & exams' : 'Assignments',
      at: x.due,
    })),
    ...d.attendance
      .filter((a) => a.user === m.id)
      .map((a) => ({ ...a, title: a.status, page: 'Attendance', at: a.created })),
  ]
  const forDay = (day) => events.filter((e) => local(e.at).startsWith(day))
  return (
    <>
      <Title title="Calendar" sub="Classes, assessments and attendance" />
      <div className="panel pad">
        <div className="sectionhead">
          <IconBtn icon={ChevronLeft} label="Previous month" onClick={() => set(offset - 1)} />
          <h2>{date(time, { month: 'long', year: 'numeric' })}</h2>
          <IconBtn icon={ChevronRight} label="Next month" onClick={() => set(offset + 1)} />
        </div>
        <div className="calendar">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((n) => (
            <small key={n}>{n}</small>
          ))}
          {Array.from({ length: time.getDay() }, (_, i) => (
            <span key={i} />
          ))}
          {Array.from(
            { length: new Date(time.getFullYear(), time.getMonth() + 1, 0).getDate() },
            (_, i) => {
              let day = local(time).slice(0, 8) + String(i + 1).padStart(2, '0')
              return (
                <button key={day} className={sel === day ? 'chosen' : ''} onClick={() => pick(day)}>
                  {i + 1}
                  {forDay(day)
                    .slice(0, 2)
                    .map((e) => (
                      <small key={e.id}>{e.title}</small>
                    ))}
                </button>
              )
            },
          )}
        </div>
      </div>
      <h2 className="spaced">{date(sel)}</h2>
      {forDay(sel).map((e) => (
        <button className="event" key={e.id} onClick={() => go(e.page)}>
          {e.title} · {stamp(e.at)}
          <ChevronRight />
        </button>
      ))}
      {!forDay(sel).length && <Empty text="No events scheduled." />}
    </>
  )
}
export function Posts() {
  const { d, page, m, unread, modal, act, A, S, remove } = useApp()
  const news = page === 'Announcements'
  let rows = sorted(
    d.news.filter((n) =>
      news ? n.author === m.id || n.targets.includes(m.id) || A : n.targets.includes(m.id),
    ),
  )
  return (
    <>
      <Title title={page}>
        {!S && news && (
          <button
            className="btn primary"
            onClick={() =>
              modal(
                'New announcement',
                <Form
                  fields={(v) => [
                    ['title', 'Subject', 'text', {}, false, true],
                    ['message', 'Message', 'textarea'],
                    ...audience(d, v, true),
                  ]}
                  extra={(v, change) => <SelectAll {...{ v, change }} />}
                  submit="Publish"
                  onSave={(v) =>
                    act('news', { ...v, targets: targetIds(d, v, true) }, 'Announcement published')
                  }
                />,
              )
            }
          >
            <Plus />
            New announcement
          </button>
        )}
        {A && (
          <button className="btn" onClick={() => act('remind', {}, 'Upcoming reminders checked')}>
            Send reminders
          </button>
        )}
        <button
          className="btn"
          disabled={!unread.length}
          onClick={() => act('read', {}, 'Marked as read')}
        >
          <CheckCheck />
          Mark all read
        </button>
      </Title>
      <div className="stack">
        {rows.map((n) => (
          <div className="panel pad" key={n.id}>
            <div className="sectionhead">
              <h3>{n.title}</h3>
              <small>{stamp(n.created)}</small>
            </div>
            <p className="notes">{n.message}</p>
            <div className="actions">
              {get(unread, n.id) && (
                <button className="link" onClick={() => act('read', { id: n.id }, null)}>
                  Mark read
                </button>
              )}
              {A && <IconBtn icon={Trash2} label="Delete" onClick={() => remove('news', n.id)} />}
            </div>
          </div>
        ))}
        {!rows.length && <Empty />}
      </div>
    </>
  )
}
