import React, { useState, useRef, useEffect } from 'react'
import {
  Plus,
  Trash2,
  Edit3,
  Clock,
  CheckCircle2,
  BookOpen,
  Paperclip,
  LockKeyhole,
} from 'lucide-react'
import {
  get,
  one,
  sorted,
  name,
  useApp,
  local,
  stamp,
  Select,
  Form,
  Resource,
  Title,
  Table,
  Badge,
  IconBtn,
  Empty,
} from './ui'
import { audience, targetIds, SelectAll } from './learning'
const types = ['Single choice', 'Multiple answers', 'True / false', 'Short answer', 'Descriptive']
function Builder({ questions, set }) {
  const { d } = useApp()
  const bank = d.tasks.flatMap((t) => t.questions || [])
  const change = (i, data) => set(questions.map((q, j) => (i === j ? { ...q, ...data } : q)))
  return (
    <div className="wide stack">
      <div className="sectionhead">
        <h3>Questions</h3>
        <Select
          value=""
          placeholder="Question bank"
          options={bank.map((q, i) => [i, q.text])}
          onChange={(i) => i !== '' && set([...questions, bank[i]])}
        />
      </div>
      {questions.map((q, i) => (
        <div className="stack panel pad" key={i}>
          <div className="sectionhead">
            <b>Question {i + 1}</b>
            <Select
              options={types}
              value={q.type}
              onChange={(type) =>
                change(i, { type, answer: '', options: type === types[2] ? ['True', 'False'] : [] })
              }
            />
            <button
              className="icon"
              type="button"
              onClick={() => set(questions.filter((_, j) => j !== i))}
            >
              <Trash2 />
            </button>
          </div>
          <input
            placeholder="Question"
            required
            value={q.text}
            onChange={(e) => change(i, { text: e.target.value })}
          />
          {types.indexOf(q.type) < 2 && (
            <textarea
              placeholder="One choice per line"
              value={q.options.join('\n')}
              onChange={(e) => change(i, { options: e.target.value.split('\n'), answer: '' })}
            />
          )}
          {types.indexOf(q.type) < 3 ? (
            <>
              <small>Choose correct answer{q.type === types[1] ? 's' : ''}</small>
              {q.options.map((s, j) => (
                <label className="check" key={j}>
                  <input
                    type={q.type === types[1] ? 'checkbox' : 'radio'}
                    name={'question' + i}
                    checked={q.answer.split('|').includes(s) && !!s}
                    onChange={(e) =>
                      change(i, {
                        answer:
                          q.type !== types[1]
                            ? s
                            : e.target.checked
                              ? [...q.answer.split('|').filter(Boolean), s].join('|')
                              : q.answer
                                  .split('|')
                                  .filter((a) => a !== s)
                                  .join('|'),
                      })
                    }
                  />
                  {s}
                </label>
              ))}
            </>
          ) : (
            <small>Manual review required</small>
          )}
        </div>
      ))}
      <button
        className="btn soft"
        type="button"
        onClick={() => set([...questions, { type: types[0], options: [], text: '', answer: '' }])}
      >
        <Plus />
        Add question
      </button>
    </div>
  )
}
const labels = { Assignment: 'assignment', Quiz: 'quiz', Exam: 'exam' }
const kindOf = (t) => t.category || t.type
function TaskForm({ kind, t, locked, course }) {
  const quiz = kind !== 'Assignment'
  const { d, act } = useApp(),
    [qs, set] = useState(t?.questions || [])
  return (
    <Form
      initial={{
        type: quiz ? 'Quiz' : 'Assignment',
        category: kind === 'Exam' ? 'Exam' : undefined,
        minutes: kind === 'Exam' ? 60 : 15,
        limit: kind === 'Exam' ? 1 : 3,
        pass: 60,
        auto: true,
        course: course || d.courses[0]?.id,
        ...t,
        module: t?.module || (kind === 'Exam' ? 'Final exam' : 'Whole course'),
        due: local(t?.due || Date.now() + 7 * 864e5),
      }}
      fields={(v) => [
        !locked && ['title', 'Title'],
        !locked && !course && ['course', 'Course', 'select', one(d.courses)],
        ['due', 'Due date', 'datetime-local'],
        ...(locked
          ? []
          : [
              ...(kind === 'Exam'
                ? []
                : [
                    [
                      'module',
                      'Opens after the student finishes',
                      'select',
                      [
                        ...new Set(
                          [
                            'Whole course',
                            t?.module,
                            ...d.lessons.filter((l) => l.course === v.course).map((l) => l.module),
                          ].filter(Boolean),
                        ),
                      ].map((x) => [x, x]),
                    ],
                  ]),
              ['description', 'Instructions', 'textarea'],
              [
                'attachment',
                'Supporting file',
                'file',
                '.pdf,.docx,.pptx,.zip,.jpg,.png,.xlsx,.txt',
                true,
              ],
            ]),
        [
          'auto',
          'Give to every student in this course, including new ones',
          'checkbox',
          {},
          true,
          true,
        ],
        ...(v.auto ? [] : audience(d, v)),
      ]}
      extra={(v, change) => (
        <>
          {!v.auto && <SelectAll {...{ v, change }} />}
          {locked && (
            <p className="wide">
              Students have started this, so only the due date, extra attempts and extra students can
              change.
            </p>
          )}
          {quiz && (
            <>
              {[!locked && ['minutes', 'Minutes'], ['limit', 'Attempts'], !locked && ['pass', 'Pass %']]
                .filter(Boolean)
                .map(([k, l]) => (
                  <label key={k}>
                    {l}
                    <input
                      type="number"
                      min={locked && k === 'limit' ? t.limit : 1}
                      max={k === 'pass' ? 100 : 1440}
                      required
                      value={v[k]}
                      onChange={(e) => change(k, +e.target.value)}
                    />
                  </label>
                ))}
              {!locked && (
                <>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={!!v.random}
                      onChange={(e) => change('random', e.target.checked)}
                    />
                    Shuffle questions
                  </label>
                  <Builder questions={qs} set={set} />
                </>
              )}
            </>
          )}
        </>
      )}
      submit={t ? 'Save changes' : 'Create ' + labels[kind]}
      onSave={(v) =>
        act(
          'tasks',
          {
            ...v,
            targets: v.auto ? [] : targetIds(d, v),
            questions: quiz ? qs : undefined,
            due: new Date(v.due).toISOString(),
          },
          labels[kind][0].toUpperCase() + labels[kind].slice(1) + ' saved',
        )
      }
    />
  )
}
function Quiz({ task }) {
  const { d, act, close, tell } = useApp(),
    t = get(d.tasks, task),
    w = d.work.filter((w) => w.task === task).at(-1)
  const [answers, set] = useState(w?.answers || {}),
    [time, tick] = useState(Date.now()),
    latest = useRef(answers),
    submitted = useRef(false)
  const end = Math.min(Date.parse(t.due), Date.parse(w?.started) + 60000 * t.minutes)
  const save = async () => {
    if (submitted.current) return
    submitted.current = true
    let result = await act('submit', { task, answers: latest.current }, 'Quiz submitted')
    if (!result) submitted.current = false
  }
  useEffect(() => {
    let timer = setInterval(() => {
      tick(Date.now())
      if (Date.now() >= end && w?.status === 'In progress') save()
    }, 1000)
    return () => clearInterval(timer)
  }, [])
  useEffect(() => {
    if (w?.status !== 'In progress') return
    let timer = setTimeout(
      () => act('saveAnswers', { task, answers: latest.current }, null, false),
      600,
    )
    return () => clearTimeout(timer)
  }, [answers])
  if (!w || w.status !== 'In progress') return <p>Attempt complete. Check Results.</p>
  const seconds = Math.max(0, Math.ceil((end - time) / 1000))
  return (
    <div className="stack">
      <div className="sectionhead">
        <b>{w.order.length} questions</b>
        <Badge>
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')} remaining
        </Badge>
      </div>
      {w.order.map((i, n) => {
        let q = t.questions[i]
        let change = (x) => {
          latest.current = { ...latest.current, [i]: x }
          set(latest.current)
        }
        return (
          <div key={i} className="stack panel pad">
            <h3>
              {n + 1}. {q.text}
            </h3>
            {['Short answer', 'Descriptive'].includes(q.type) ? (
              <textarea value={answers[i] || ''} onChange={(e) => change(e.target.value)} />
            ) : (
              q.options.map((s, j) => (
                <label className="check" key={j}>
                  <input
                    type={q.type === 'Multiple answers' ? 'checkbox' : 'radio'}
                    name={'q' + i}
                    checked={
                      q.type === 'Multiple answers'
                        ? answers[i]?.includes(s) || false
                        : answers[i] === s
                    }
                    onChange={(e) =>
                      change(
                        q.type !== 'Multiple answers'
                          ? s
                          : e.target.checked
                            ? [...(answers[i] || []), s]
                            : answers[i].filter((a) => a !== s),
                      )
                    }
                  />
                  {s}
                </label>
              ))
            )}
          </div>
        )
      })}
      <button className="btn primary" onClick={save}>
        Submit quiz
      </button>
    </div>
  )
}
function Submission({ task }) {
  const { d, act, modal } = useApp(),
    t = get(d.tasks, task),
    own = d.work.filter((w) => w.task === task),
    w = own.at(-1),
    quiz = t.type === 'Quiz'
  return (
    <div className="stack">
      <small>Due {stamp(t.due)}</small>
      <p className="notes">{t.description}</p>
      <Resource file={t.attachment} />
      {w && (
        <div className="panel pad">
          <Badge>{w.status}</Badge>
          <p>{w.notes}</p>
          <Resource file={w.attachment} />
          {w.status === 'Graded' && (
            <h2>
              {w.score}% {quiz && (w.score >= t.pass ? '· Passed' : '· Failed')}
            </h2>
          )}
          <p>{w.feedback}</p>
        </div>
      )}
      {quiz ? (
        <>
          <p>
            {t.minutes} minutes · {t.pass}% to pass · {own.length} of {t.limit} attempts used
          </p>
          {(own.length < t.limit || w?.status === 'In progress') && (
            <button
              className="btn primary"
              disabled={Date.parse(t.due) < Date.now()}
              onClick={async () => {
                if (await act('start', { task }, null, false))
                  modal(t.title, <Quiz task={task} />, true)
              }}
            >
              {w?.status === 'In progress' ? 'Continue quiz' : 'Start quiz'}
            </button>
          )}
        </>
      ) : (
        (!w || w.status === 'Resubmit') && (
          <Form
            initial={{ task }}
            fields={[
              ['notes', 'Your answer', 'textarea', {}, true],
              [
                'attachment',
                'Your work',
                'file',
                '.pdf,.pptx,.docx,.zip,.jpg,.jpeg,.png,.webp,.txt',
                true,
              ],
            ]}
            submit="Submit assignment"
            onSave={(v) => act('submit', v, 'Assignment submitted')}
          />
        )
      )}
    </div>
  )
}
function Grade({ w }) {
  const { d, act } = useApp(),
    t = get(d.tasks, w.task)
  return (
    <div className="stack">
      <h3>
        {name(d.people, w.user)} · {t.title}
      </h3>
      <p className="notes">{w.notes}</p>
      <Resource file={w.attachment} />
      {t.questions?.map((q, i) => (
        <div className="panel pad" key={i}>
          <b>{q.text}</b>
          <p>{[w.answers?.[i]].flat().join(', ') || 'No answer'}</p>
          {q.answer && <small>Key · {q.answer}</small>}
        </div>
      ))}
      <Form
        initial={{ id: w.id, feedback: w.feedback, score: w.score ?? '', status: 'Graded' }}
        fields={(v) => [
          ['status', 'Outcome', 'select', t.type === 'Quiz' ? ['Graded'] : ['Graded', 'Resubmit']],
          v.status === 'Graded' && ['score', 'Marks out of 100', 'number', { min: 0, max: 100 }],
          ['feedback', 'Feedback', 'textarea', {}, true],
        ]}
        submit="Publish feedback"
        onSave={(v) => act('grade', v, 'Feedback published')}
      />
    </div>
  )
}
function Work({ id }) {
  const { d, S, modal } = useApp(),
    list = sorted(d.work).filter(
      (w) =>
        (!id || w.task === id) &&
        w.status !== 'In progress' &&
        (!S || w.status === 'Graded' || w.status === 'Resubmit'),
    )
  return (
    <Table
      search
      heads={[S ? 'Task' : 'Student', 'Assessment', 'Status', 'Score', S ? 'Feedback' : 'Actions']}
      rows={list.map((w) => {
        let t = get(d.tasks, w.task)
        return [
          S ? t.title : name(d.people, w.user),
          S ? name(d.courses, t.course) : t.title,
          <Badge>{w.status}</Badge>,
          w.score == null
            ? '—'
            : w.score +
              '%' +
              (t.type === 'Quiz' ? ' · ' + (w.score >= t.pass ? 'Passed' : 'Failed') : ''),
          S ? (
            w.feedback
          ) : (
            <button className="link" onClick={() => modal('Evaluate submission', <Grade w={w} />)}>
              Review
            </button>
          ),
        ]
      })}
    />
  )
}
export const left = (locked) => {
  const parts = [
    ['videos', 'video', 'videos'],
    ['pdfs', 'PDF', 'PDFs'],
    ['quizzes', 'quiz', 'quizzes'],
    ['assignments', 'assignment', 'assignments'],
  ]
    .filter(([k]) => locked[k])
    .map(([k, single, many]) => locked[k] + ' ' + (locked[k] === 1 ? single : many))
  const finish = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' and ' + parts.at(-1) : parts[0]
  const wait =
    locked.unchecked &&
    'your tutor must check ' +
      (locked.unchecked === 1 ? 'your assignment' : locked.unchecked + ' assignments')
  const text = [finish && 'finish ' + finish, wait].filter(Boolean).join(', and ')
  return text[0].toUpperCase() + text.slice(1)
}
export function TaskList({ kind, course }) {
  const { d, S, A, modal, remove, go } = useApp(),
    word = labels[kind],
    items = sorted(d.tasks).filter((t) => kindOf(t) === kind && (!course || t.course === course))
  const edit = (t, locked) =>
    modal((t ? 'Edit ' : 'New ') + word, <TaskForm {...{ kind, t, locked, course }} />, true)
  const waiting = course && items.find((t) => t.locked)
  return (
    <>
      {waiting && (
        <div className="panel pad addrow lockednote">
          <LockKeyhole />
          <p>
            <b>{kind === 'Exam' ? 'The exam' : 'Locked work'} opens by itself</b> when you finish{' '}
            {kind === 'Exam'
              ? 'all the videos, PDFs and quizzes, and your tutor has checked your assignments.'
              : 'its videos and PDFs.'}
          </p>
        </div>
      )}
      {!S && (
        <div className="end addrow">
          <button className="btn primary" disabled={!d.courses.length} onClick={() => edit()}>
            <Plus />
            Create {word}
          </button>
        </div>
      )}
      <Table
        search
        heads={['Title', ...(course ? [] : ['Course']), 'Due', S ? 'Status' : 'Submissions', 'Actions']}
        rows={items.map((t) => {
          let work = d.work.filter((w) => w.task === t.id),
            w = work.at(-1)
          return [
            t.title,
            ...(course ? [] : [name(d.courses, t.course)]),
            stamp(t.due),
            S ? (
              <Badge>
                {t.locked
                  ? 'Locked'
                  : w?.status || (Date.parse(t.due) < Date.now() ? 'Overdue' : 'Pending')}
              </Badge>
            ) : (
              new Set(work.filter((w) => w.status !== 'In progress').map((w) => w.user)).size +
              ' / ' +
              t.targets.length
            ),
            <div className="actions">
              {t.locked ? (
                <button className="link" onClick={() => go('Courses', t.course)}>
                  <LockKeyhole size={16} />
                  {left(t.locked)}
                </button>
              ) : S ? (
                <button className="btn soft" onClick={() => modal(t.title, <Submission task={t.id} />)}>
                  Open
                </button>
              ) : (
                <>
                  <button
                    className="link"
                    onClick={() =>
                      modal(
                        t.title,
                        <div className="stack">
                          <p>{t.description}</p>
                          <Resource file={t.attachment} />
                          <Work id={t.id} />
                        </div>,
                        true,
                      )
                    }
                  >
                    Submissions
                  </button>
                  <IconBtn label="Edit" icon={Edit3} onClick={() => edit(t, work.length > 0)} />
                  {A && <IconBtn label="Delete" icon={Trash2} onClick={() => remove('tasks', t.id)} />}
                </>
              )}
            </div>,
          ]
        })}
      />
    </>
  )
}
export function Tasks() {
  const { page, S } = useApp(),
    [kind, set] = useState('Quiz')
  if (page === 'Results' || page === 'Evaluations')
    return (
      <>
        <Title title={page} />
        <Work />
      </>
    )
  const quiz = page === 'Quizzes & exams'
  return (
    <>
      <Title
        title={page}
        sub={S ? 'Review deadlines and submit your work.' : 'Work from every course in one list.'}
      />
      {quiz && (
        <div className="tabs coursetabs">
          {[
            ['Quiz', 'Quizzes'],
            ['Exam', 'Exams'],
          ].map(([k, label]) => (
            <button key={k} className={kind === k ? 'on' : ''} onClick={() => set(k)}>
              {label}
            </button>
          ))}
        </div>
      )}
      <TaskList key={kind} kind={quiz ? kind : 'Assignment'} />
    </>
  )
}
