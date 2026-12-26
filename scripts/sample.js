// Adds sample videos, PDFs, assignments, quizzes and exams to every published course.
// npm run sample            adds them (safe to repeat)
// npm run sample -- remove  takes them out again
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { postgres, storage } from '../server/node.js'
import { includeEveryone } from '../server/actions.js'
import { collections, empty } from '../server/seed.js'
const removing = process.argv.includes('remove')
const stop = (message) => {
  console.error('\nNothing was changed: ' + message + '\n')
  process.exit(1)
}
// [question, correct answer, wrong answers]
const topics = [
  {
    match: /analy|data|power ?bi|excel/i,
    modules: ['Data basics', 'Charts and insights'],
    notes: [
      [
        'Data analytics turns raw records into decisions.',
        'Collect, clean, explore, explain.',
        'Check for missing values and duplicates before you calculate anything.',
        'The mean is affected by very large values. The median is not.',
      ],
      [
        'Use a line chart for change over time.',
        'Use a bar chart to compare groups.',
        'Label the axes and state the unit.',
        'Lead with the finding, then show the evidence.',
      ],
    ],
    work: 'Choose any small table of data, such as monthly sales. Clean it, make two charts, and write three findings in your own words.',
    questions: [
      [
        'Which step comes first in a data project?',
        'Collecting the data',
        ['Presenting the chart', 'Writing the summary'],
      ],
      ['Which value is least affected by one very large number?', 'Median', ['Mean', 'Total']],
      ['Which chart best shows change over time?', 'Line chart', ['Pie chart', 'Table of text']],
      [
        'What should you do with exact duplicate rows?',
        'Check and remove them',
        ['Count them twice', 'Hide the column'],
      ],
      [
        'Which chart best compares sales of five products?',
        'Bar chart',
        ['Line chart', 'Scatter chart'],
      ],
      [
        'What does an outlier mean?',
        'A value far from the others',
        ['The most common value', 'A missing value'],
      ],
    ],
  },
  {
    match: /ui|ux|design/i,
    modules: ['Design foundations', 'Wireframes and testing'],
    notes: [
      [
        'UX is how a product works for people. UI is how it looks and responds.',
        'Start with the user and the problem, not the screen.',
        'Good contrast and readable text help everyone.',
        'Group related items so the page is easy to scan.',
      ],
      [
        'A wireframe shows structure before colour and detail.',
        'A prototype lets people try the flow.',
        'Test early with a few real users.',
        'Watch what people do, not only what they say.',
      ],
    ],
    work: 'Design a simple login screen. Submit one wireframe and explain, in five sentences, how it helps the user.',
    questions: [
      ['What does UX stand for?', 'User experience', ['User export', 'Unified exchange']],
      ['What does a wireframe mainly show?', 'Layout and structure', ['Final colours', 'Server code']],
      [
        'Why is colour contrast important?',
        'It makes text easier to read',
        ['It loads faster', 'It hides errors'],
      ],
      ['What is a persona?', 'A profile of a typical user', ['A type of font', 'A colour palette']],
      [
        'When should usability testing start?',
        'Early, with simple prototypes',
        ['Only after launch', 'Never'],
      ],
      [
        'What is a prototype used for?',
        'Trying out a design before building it',
        ['Storing user data', 'Writing invoices'],
      ],
    ],
  },
  {
    match: /market|seo|social/i,
    modules: ['Marketing basics', 'Channels and results'],
    notes: [
      [
        'Digital marketing reaches people through online channels.',
        'Know your audience before choosing a channel.',
        'A clear message has one main action.',
        'Organic reach is unpaid. Ads are paid.',
      ],
      [
        'SEO helps people find a page through search.',
        'Conversion rate is actions divided by visitors.',
        'Compare results with your original goal.',
        'Test one change at a time.',
      ],
    ],
    work: 'Plan a one-week social media campaign for a college event. Include the audience, three posts and how you will measure success.',
    questions: [
      [
        'What does SEO stand for?',
        'Search engine optimisation',
        ['Social event organiser', 'Sales email order'],
      ],
      [
        'What does conversion rate measure?',
        'Visitors who take the wanted action',
        ['Total page colours', 'Number of staff'],
      ],
      ['Which is paid marketing?', 'Search ads', ['Organic posts', 'Word of mouth']],
      [
        'What should you define first in a campaign?',
        'The goal and audience',
        ['The logo size', 'The office hours'],
      ],
      ['What does CTA stand for?', 'Call to action', ['Cost to advertise', 'Click then alert']],
      [
        'What does A/B testing compare?',
        'Two versions of the same thing',
        ['Two companies', 'Two years'],
      ],
    ],
  },
  {
    match: /\bai\b|artificial|generative|machine/i,
    modules: ['Introduction to AI', 'Prompts and safe use'],
    notes: [
      [
        'AI systems learn patterns from examples.',
        'Generative AI creates text, images or code.',
        'A model can sound sure and still be wrong.',
        'Always check important facts.',
      ],
      [
        'A good prompt states the task, context and format.',
        'Give an example of the answer you want.',
        'Never share passwords or private data.',
        'Say when AI helped with your work.',
      ],
    ],
    work: 'Write three prompts for the same task, from simple to detailed. Compare the answers and explain which prompt worked best.',
    questions: [
      [
        'What can generative AI create?',
        'New text, images or code',
        ['Only spreadsheets', 'Only passwords'],
      ],
      [
        'What is a prompt?',
        'The instruction given to the AI',
        ['The computer screen', 'A type of virus'],
      ],
      [
        'What does an AI hallucination mean?',
        'A confident answer that is wrong',
        ['A slow internet link', 'A deleted file'],
      ],
      [
        'What should you never put in a public AI tool?',
        'Passwords and private data',
        ['A general question', 'A public article title'],
      ],
      [
        'What does a model learn from?',
        'Examples in training data',
        ['The screen size', 'The keyboard'],
      ],
      [
        'What makes a prompt better?',
        'Clear context and format',
        ['More exclamation marks', 'Random words'],
      ],
    ],
  },
  {
    match: /web|full ?stack|java|python|program|develop|code/i,
    modules: ['Programming basics', 'Building and testing'],
    notes: [
      [
        'HTML gives a page structure. CSS gives it style. JavaScript adds behaviour.',
        'A variable stores a value.',
        'A function groups steps that you can reuse.',
        'Use clear names so others can read your code.',
      ],
      [
        'Test small parts before joining them.',
        'Read the error message from the top.',
        'Save versions of your work with Git.',
        'Never keep passwords in your code.',
      ],
    ],
    work: 'Build a small page or program that takes a name and shows a greeting. Submit your code and a screenshot.',
    questions: [
      ['Which language gives a web page its structure?', 'HTML', ['CSS', 'SQL']],
      ['What does a variable do?', 'Stores a value', ['Prints a page', 'Closes a file']],
      ['What is Git used for?', 'Tracking versions of code', ['Editing photos', 'Sending email']],
      ['What is a function?', 'Reusable steps with a name', ['A type of screen', 'A database']],
      ['What does CSS control?', 'How a page looks', ['How data is stored', 'Internet speed']],
      [
        'What does debugging mean?',
        'Finding and fixing errors',
        ['Deleting a project', 'Buying a server'],
      ],
    ],
  },
]
const general = {
  modules: ['Getting started', 'Practice and review'],
  notes: [
    [
      'Read the course goals before you begin.',
      'Study in short, regular sessions.',
      'Write down questions as you go.',
      'Finish the video before the quiz.',
    ],
    [
      'Practise each idea with your own example.',
      'Review your notes after one day and one week.',
      'Ask your tutor when something is unclear.',
      'Check feedback and improve your work.',
    ],
  ],
  work: 'Write a one-page summary of what you learned in this course. Give two examples from daily life.',
  questions: [
    ['What should you read before starting?', 'The course goals', ['Only the last page', 'Nothing']],
    ['Which study plan works best?', 'Short, regular sessions', ['One long night', 'No plan']],
    [
      'What should you do after watching a video?',
      'Review your notes',
      ['Delete them', 'Skip the quiz'],
    ],
    ['Who can help when something is unclear?', 'Your tutor', ['Nobody', 'A stranger online']],
    [
      'Why is feedback useful?',
      'It shows how to improve',
      ['It ends the course', 'It changes the date'],
    ],
    ['When is it useful to review notes?', 'After a day and after a week', ['Never', 'Only next year']],
  ],
}
async function pdf(course, title, lines) {
  const doc = await PDFDocument.create(),
    page = doc.addPage([595, 842]),
    bold = await doc.embedFont(StandardFonts.HelveticaBold),
    font = await doc.embedFont(StandardFonts.Helvetica),
    safe = (x) => x.replace(/[^\x20-\x7e]/g, ' ')
  page.drawRectangle({ x: 0, y: 742, width: 595, height: 100, color: rgb(0.07, 0.08, 0.18) })
  page.drawText('NextGen Learners', { x: 48, y: 800, size: 12, font, color: rgb(1, 0.8, 0.21) })
  page.drawText(safe(title).slice(0, 48), { x: 48, y: 766, size: 22, font: bold, color: rgb(1, 1, 1) })
  page.drawText(safe(course).slice(0, 70), {
    x: 48,
    y: 706,
    size: 13,
    font,
    color: rgb(0.38, 0.26, 0.91),
  })
  let y = 668
  for (const line of lines) {
    let row = ''
    const rows = []
    for (const word of safe(line).split(' ')) {
      if (font.widthOfTextAtSize(row + word, 13) > 470) {
        rows.push(row)
        row = ''
      }
      row += word + ' '
    }
    rows.push(row)
    page.drawText('-', { x: 48, y, size: 13, font: bold })
    for (const text of rows) {
      page.drawText(text.trim(), { x: 66, y, size: 13, font })
      y -= 19
    }
    y -= 12
  }
  page.drawText('Sample study material for testing.', {
    x: 48,
    y: 48,
    size: 10,
    font,
    color: rgb(0.45, 0.45, 0.5),
  })
  return doc.save()
}
if (!process.env.DATABASE_URL) stop('DATABASE_URL is empty in the .env file.')
// Files go wherever the app keeps them: Supabase Storage, or this computer until that is set up.
const store = process.env.S3_BUCKET
  ? await storage(process.env.S3_BUCKET)
  : {
      put: (k, b) => writeFile('.local/files/' + k, b),
      del: (k) => rm('.local/files/' + k, { force: true }),
    }
let db
try {
  db = await postgres()
  const { rev, rows } = await db.load(),
    d = empty(),
    before = new Map(rows.map((r) => [r.id, r.data])),
    stamp = new Date().toISOString()
  for (const r of rows) d[r.id.split(':')[0]].push(JSON.parse(r.data))
  const mine = (r) => r.id.startsWith('sample-')
  const files = []
  let courses = 0
  if (removing) {
    const gone = new Set([...d.tasks, ...d.lessons].filter(mine).map((r) => r.id))
    files.push(...d.files.filter(mine).map((f) => f.id + '-0'))
    d.work = d.work.filter((w) => !gone.has(w.task))
    for (const p of d.progress) p.done = p.done.filter((x) => !gone.has(x))
    for (const k of ['tasks', 'lessons', 'files']) d[k] = d[k].filter((r) => !mine(r))
  } else {
    const admin = d.people.find((p) => p.role === 'Admin')
    if (!admin) stop('no administrator was found.')
    const list = d.courses.filter((c) => c.status === 'Published')
    if (!list.length) stop('no course is Published. Publish one in the app first.')
    await mkdir('.local/files', { recursive: true })
    const add = (kind, record) => {
      if (!d[kind].some((r) => r.id === record.id)) d[kind].push({ created: stamp, ...record })
    }
    for (const c of list) {
      const t = topics.find((t) => t.match.test(c.name)) || general,
        id = (x) => 'sample-' + c.id + '-' + x
      const next = () =>
        1 + Math.max(0, ...d.lessons.filter((l) => l.course === c.id).map((l) => +l.order || 0))
      for (const [i, module] of t.modules.entries()) {
        if (!d.lessons.some((l) => l.id === id('video' + i)))
          add('lessons', {
            id: id('video' + i),
            course: c.id,
            kind: 'Video',
            title: module + ' (sample video)',
            module: 'Module ' + (i + 1) + ': ' + module,
            description: t.notes[i][0],
            video: '/wireframe.mp4',
            order: next(),
            download: true,
          })
        if (!d.lessons.some((l) => l.id === id('pdf' + i))) {
          const bytes = await pdf(c.name, module, t.notes[i]),
            file = { id: id('file' + i), name: module + '.pdf' }
          await store.put(file.id + '-0', bytes)
          add('files', {
            ...file,
            owner: admin.id,
            type: 'application/pdf',
            size: bytes.length,
            next: 1,
            ready: true,
          })
          add('lessons', {
            id: id('pdf' + i),
            course: c.id,
            kind: 'Document',
            title: module + ' notes',
            module: 'Module ' + (i + 1) + ': ' + module,
            description: 'One-page summary to read after the video.',
            attachment: { key: file.id, name: file.name },
            order: next(),
            download: true,
          })
        }
      }
      const questions = t.questions.map(([text, answer, wrong], i) => ({
        text,
        type: 'Single choice',
        answer,
        // Move the correct answer around so it is not always first.
        options: [...wrong.slice(0, i % 3), answer, ...wrong.slice(i % 3)],
      }))
      const task = (key, days, values) =>
        add('tasks', {
          id: id(key),
          course: c.id,
          author: admin.id,
          targets: [],
          auto: true,
          due: new Date(Date.now() + days * 864e5).toISOString(),
          ...values,
        })
      task('assignment', 14, {
        type: 'Assignment',
        title: c.name + ' assignment 1',
        module: 'Module 1: ' + t.modules[0],
        description: t.work,
      })
      task('quiz', 21, {
        type: 'Quiz',
        title: c.name + ' quiz 1',
        module: 'Module 1: ' + t.modules[0],
        description: 'Three quick questions on Module 1.',
        minutes: 10,
        limit: 3,
        pass: 60,
        questions: questions.slice(0, 3),
      })
      task('exam', 30, {
        type: 'Quiz',
        category: 'Exam',
        title: c.name + ' final exam',
        module: 'Final exam',
        description: 'Covers both modules. You have one attempt.',
        minutes: 30,
        limit: 1,
        pass: 60,
        random: true,
        questions,
      })
      courses++
    }
    includeEveryone(d, d.tasks)
  }
  const after = new Map(
    collections.flatMap((k) => d[k].map((r) => [k + ':' + r.id, JSON.stringify(r)])),
  )
  const changes = [...after].filter(([id, data]) => before.get(id) !== data),
    deletes = [...before.keys()].filter((id) => !after.has(id))
  if (changes.length || deletes.length) await db.commit(rev, changes, deletes)
  for (const f of files) await store.del(f)
  console.log(
    removing
      ? '\nThe sample content was removed.\n'
      : '\nSample content is ready in ' +
          courses +
          ' courses: 2 videos, 2 PDFs, 1 assignment, 1 quiz and 1 exam in each.\n',
  )
} catch (e) {
  stop(e.code === '23505' ? 'the app was saving at the same moment. Run this again.' : e.message)
} finally {
  await db?.close()
}
