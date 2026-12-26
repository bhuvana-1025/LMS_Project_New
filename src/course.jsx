import React, { useState } from 'react'
import {
  ChevronLeft,
  ClipboardList,
  Download,
  Edit3,
  Eye,
  FileQuestion,
  FileText,
  GraduationCap,
  Play,
  Plus,
  CheckCircle2,
  Trash2,
  Users,
} from 'lucide-react'
import {
  useApp,
  get,
  name,
  fileURL,
  lessons,
  progress,
  isDocument,
  courseTutors,
  certified,
  examsLeft,
  Avatar,
  Badge,
  Empty,
  IconBtn,
  Table,
  Title,
  row,
} from './ui'
import { CourseForm, LessonForm, Player } from './learning'
import { TaskList, left } from './tasks'
export function DocumentLinks({ l }) {
  const { S, act, d } = useApp(),
    done = S && progress(d, l.course).done.includes(l.id),
    link = fileURL(l.attachment) || l.url,
    [opened, open] = useState(false)
  if (!link) return '—'
  return (
    <div className="actions">
      <a className="link" href={link} target="_blank" rel="noreferrer" onClick={() => open(true)}>
        <Eye size={16} />
        View
      </a>
      {l.attachment && (
        <a className="link" href={link} download={l.attachment.name || ''} onClick={() => open(true)}>
          <Download size={16} />
          Download
        </a>
      )}
      {S &&
        (done ? (
          <Badge>Completed</Badge>
        ) : (
          <button
            className="link"
            disabled={!opened}
            title={opened ? undefined : 'Open the PDF first'}
            onClick={() => act('progress', { lesson: l.id, done: true }, 'Marked as read', false)}
          >
            <CheckCircle2 size={16} />
            Mark as read
          </button>
        ))}
    </div>
  )
}
function Documents({ course }) {
  const { d, A, modal, remove } = useApp(),
    // Videos can also carry a handout, so those files are listed here too.
    list = lessons(d, course).filter((l) => !l.locked && (isDocument(l) || l.attachment))
  return (
    <Table
      search
      placeholder="Search PDFs and notes…"
      heads={['Title', 'Module', 'Open', ...(A ? ['Actions'] : [])]}
      rows={list.map((l) =>
        row(
          [l.title, l.module, l.description].join(' '),
          <div>
            <b>{l.title}</b>
            {l.description && <small className="block">{l.description}</small>}
          </div>,
          l.module,
          <DocumentLinks l={l} />,
          ...(A
            ? [
                <div className="actions">
                  <IconBtn
                    icon={Edit3}
                    label="Edit"
                    onClick={() =>
                      modal(
                        'Edit ' + (isDocument(l) ? 'PDF' : 'video'),
                        <LessonForm course={course} l={l} document={isDocument(l)} />,
                        true,
                      )
                    }
                  />
                  <IconBtn icon={Trash2} label="Delete" onClick={() => remove('lessons', l.id)} />
                </div>,
              ]
            : []),
        ),
      )}
    />
  )
}
// Current students of a course, and those who completed it.
const inCourse = (p, course) => p.courses.includes(course) || p.past?.includes(course)
function Roster({ course }) {
  const { d } = useApp()
  return (
    <Table
      search
      placeholder="Name or register number…"
      heads={['Student', 'Register no.', 'Batch', 'Tutors', 'Progress']}
      rows={d.people
        .filter((p) => p.role === 'Student' && inCourse(p, course))
        .map((p) => [
          p.name,
          p.number,
          name(d.batches, p.batch),
          courseTutors(d, course, p)
            .map((t) => t.name)
            .join(', ') ||
            p.history?.find((h) => h.course === course)?.tutor ||
            '—',
          certified(d, p.id, course) ? (
            <Badge>Completed</Badge>
          ) : (
            progress(d, course, p.id).percent + '%'
          ),
        ])}
    />
  )
}
export function CoursePage({ id }) {
  const { d, m, S, A, go, modal } = useApp(),
    c = get(d.courses, id),
    [tab, open] = useState('Videos')
  if (!c)
    return (
      <>
        <Title title="Course" />
        <Empty text="This course is no longer available." />
      </>
    )
  const items = lessons(d, id),
    videos = items.filter((l) => !isDocument(l)),
    tasks = d.tasks.filter((t) => t.course === id),
    p = progress(d, id),
    tutors = courseTutors(d, id, S ? m : null),
    completed = S && certified(d, m.id, id),
    exam = S && examsLeft(d, m.id, id)[0],
    past = completed && m.history?.find((h) => h.course === id)?.tutor
  const count = (kind) => tasks.filter((t) => (t.category || t.type) === kind).length
  const tabs = [
    ['Videos', Play, videos.length],
    ['PDFs', FileText, items.filter((l) => isDocument(l) || l.attachment).length],
    ['Assignments', ClipboardList, count('Assignment')],
    ['Quizzes', FileQuestion, count('Quiz')],
    ['Exams', GraduationCap, count('Exam')],
    ...(S
      ? []
      : [['Students', Users, d.people.filter((x) => x.role === 'Student' && inCourse(x, id)).length]]),
  ]
  const add = (document) =>
    modal(document ? 'Add PDF' : 'Add video', <LessonForm {...{ course: id, document }} />, true)
  return (
    <>
      <button className="link back" onClick={() => go('Courses')}>
        <ChevronLeft size={17} />
        {S ? 'My courses' : 'All courses'}
      </button>
      <Title title={c.name} sub={c.description}>
        {S ? (
          <Badge>{completed ? 'Completed' : p.percent + '% complete'}</Badge>
        ) : (
          <Badge>{c.status}</Badge>
        )}
        {A && (
          <button className="btn" onClick={() => modal('Edit course', <CourseForm c={c} />)}>
            <Edit3 />
            Edit course
          </button>
        )}
      </Title>
      <div className="courseteam">
        {tutors.map((t) => (
          <div className="person" key={t.id}>
            <Avatar person={t} />
            <span>
              <b>{t.name}</b>
              <small>{['Tutor', t.specialisation].filter(Boolean).join(' · ')}</small>
            </span>
          </div>
        ))}
        {!tutors.length && <small>{past ? 'Tutor: ' + past : 'Tutor not assigned yet'}</small>}
      </div>
      {S && !completed && (
        <p className="nextstep">
          <b>Next step:</b>{' '}
          {p.percent < 100
            ? 'finish all the videos and PDFs.'
            : exam?.locked
              ? left(exam.locked) + '. Then the exam opens.'
              : exam
                ? 'pass ' + exam.title + ' with ' + exam.pass + '% or more.'
                : 'all done. Your certificate is waiting for your tutor to approve it.'}
        </p>
      )}
      <div className="tabs coursetabs" role="tablist">
        {tabs.map(([label, Icon, n]) => (
          <button
            key={label}
            role="tab"
            aria-selected={tab === label}
            className={tab === label ? 'on' : ''}
            onClick={() => open(label)}
          >
            <Icon size={17} />
            {label}
            <i>{n}</i>
          </button>
        ))}
      </div>
      {A && ['Videos', 'PDFs'].includes(tab) && (
        <div className="end addrow">
          <button className="btn primary" onClick={() => add(tab === 'PDFs')}>
            <Plus />
            {tab === 'PDFs' ? 'Add PDF' : 'Add video'}
          </button>
        </div>
      )}
      {tab === 'Videos' &&
        (videos.length ? (
          <section className="panel pad">
            <Player course={id} start={p.resume?.id} />
          </section>
        ) : (
          <section className="panel pad">
            <Empty text="No videos in this course yet." />
          </section>
        ))}
      {tab === 'PDFs' && <Documents course={id} />}
      {tab === 'Assignments' && <TaskList kind="Assignment" course={id} />}
      {tab === 'Quizzes' && <TaskList kind="Quiz" course={id} />}
      {tab === 'Exams' && <TaskList kind="Exam" course={id} />}
      {tab === 'Students' && <Roster course={id} />}
    </>
  )
}
