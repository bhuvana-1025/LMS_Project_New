export const collections =
  'people colleges batches courses lessons classes tasks work attendance certs news progress reads log settings tokens resets attempts files'.split(
    ' ',
  )
export const empty = () => Object.fromEntries(collections.map((k) => [k, []]))
export const demoLogins = { Student: 'anil', Tutor: 'priya', Admin: 'admin' }
export function sample(password, admin, hash) {
  const d = empty(),
    day = 86400000,
    now = Date.now(),
    time = (days, hour = 10) => {
      let a = new Date(now + days * day + 19800000)
      a.setUTCHours(hour, 0, 0, 0)
      return new Date(a - 19800000).toISOString()
    }
  d.settings = [
    {
      id: 'design',
      accent: '#5439da',
      signer: 'Programme Director',
      heading: 'NextGen Learners',
      minimum: 75,
    },
  ]
  d.people.push({
    id: 'admin',
    role: 'Admin',
    name: admin?.name || 'Anil Kumar',
    username: admin?.username || 'admin',
    email: admin?.email || 'admin@example.com',
    password: hash || password,
    active: true,
    created: time(-220),
  })
  if (admin) return d
  d.settings[0].demo = true
  d.colleges = [
    { id: 'cl1', name: 'Chennai Institute of Technology', city: 'Chennai' },
    { id: 'cl2', name: 'Madras Arts College', city: 'Chennai' },
  ]
  d.batches = [
    { id: 'b1', name: 'Design • A', college: 'cl1' },
    { id: 'b2', name: 'Technology • B', college: 'cl2' },
  ]
  let courses = [
    'UI/UX Design Fundamentals',
    'Full Stack Web Development',
    'Data Analytics with Python',
    'Digital Marketing Essentials',
  ]
  let modules = [
    ['Discover', 'Define', 'Design', 'Prototype', 'Test'],
    ['HTML', 'CSS', 'JavaScript', 'React', 'APIs'],
    ['Data types', 'Cleaning', 'Exploration', 'Charts', 'Storytelling'],
    ['Audience', 'Content', 'Channels', 'Measurement', 'Optimisation'],
  ]
  let titles = [
    [
      'Interview planning',
      'Observation notes',
      'Personas',
      'Journey mapping',
      'Problem statements',
      'User flows',
      'Page hierarchy',
      'Wireframes',
      'Colour and type',
      'Components and variants',
      'Layout grids',
      'Interaction states',
      'Wireframing in Figma',
      'Interactive prototypes',
      'Transitions',
      'Handoff notes',
      'Test scripts',
      'Usability testing',
      'Design iteration',
      'Portfolio review',
    ],
    [
      'Page structure',
      'Semantic HTML',
      'Form controls',
      'Accessibility',
      'Selectors',
      'Flexbox',
      'Grid layout',
      'Media queries',
      'Functions',
      'Arrays',
      'Events',
      'Promises',
      'JSX',
      'State',
      'Forms',
      'Component design',
      'Requests',
      'JSON',
      'Validation',
      'Deployment',
    ],
    [
      'Python lists',
      'Dictionaries',
      'CSV files',
      'Data frames',
      'Null values',
      'Duplicates',
      'Type conversion',
      'Outliers',
      'Grouping',
      'Descriptive statistics',
      'Correlation',
      'Pivot tables',
      'Bar charts',
      'Scatter plots',
      'Axes',
      'Annotations',
      'Report outline',
      'Recommendations',
      'Dashboards',
      'Presentation',
    ],
    [
      'Research',
      'Segmentation',
      'Positioning',
      'Customer journey',
      'Headlines',
      'Short videos',
      'Editorial calendars',
      'Keywords',
      'Search',
      'Email',
      'Social',
      'Events',
      'UTM links',
      'Conversions',
      'Attribution',
      'Funnels',
      'A/B tests',
      'Budgeting',
      'Retention',
      'Review',
    ],
  ]
  courses.forEach((name, i) => {
    let id = 'c' + i
    d.courses.push({
      id,
      name,
      description: [
        'From user research to a tested, interactive product prototype.',
        'Build accessible websites with React and modern JavaScript.',
        'Turn real datasets into charts and actionable insights.',
        'Plan and measure a digital campaign.',
      ][i],
      objectives: [
        'Design and test a clickable mobile app.',
        'Publish a full stack project.',
        'Present a data story.',
        'Deliver a campaign plan.',
      ][i],
      duration: '8 weeks',
      status: 'Published',
      sequential: true,
      threshold: 100,
      created: time(-145 + i * 12),
    })
    titles[i].forEach((title, j) =>
      d.lessons.push({
        id: id + 'l' + j,
        course: id,
        title,
        module: modules[i][Math.floor(j / 4)],
        chapter: 'Unit ' + (Math.floor(j / 4) + 1),
        order: j + 1,
        video: i === 0 && j === 12 ? '/wireframe.mp4' : '',
        description:
          i === 0 && j === 12
            ? 'Sketch a sign-in screen with a title, two labelled fields and a primary action. In Figma, use a frame and simple rectangles to establish hierarchy. Test the flow with a classmate before choosing colours.'
            : 'Practice • ' +
              title +
              '\n\n' +
              [
                'Use a college event registration flow as your case study.',
                'Work on an accessible registration form.',
                'Use a spreadsheet of monthly enrolments by department.',
                'Plan a campaign for a local skills workshop.',
              ][i] +
              ' Apply what you know about ' +
              title.toLowerCase() +
              '. Document one decision, its rationale and a way to test it. Include the result in your project notes.',
        download: true,
      }),
    )
  })
  ;['Priya Menon', 'Karthik Raj', 'Divya Shankar'].forEach((name, i) =>
    d.people.push({
      id: 't' + i,
      name,
      role: 'Tutor',
      username: ['priya', 'karthik', 'divya'][i],
      number: 'T0' + (1 + i),
      email: 'tutor' + i + '@example.com',
      specialisation: courses[i],
      password,
      active: true,
      courses: i === 0 ? ['c0', 'c1'] : i === 1 ? ['c2', 'c3'] : ['c1'],
      colleges: i === 2 ? ['cl2'] : ['cl1'],
      batches: [i === 2 ? 'b2' : 'b1'],
      created: time(-180),
    }),
  )
  ;[
    'Anil Kumar',
    'Nithya S',
    'Rahul Dev',
    'Shreya Ravi',
    'Harish K',
    'Meera Krishnan',
    'Vignesh R',
    'Keerthi P',
    'Dinesh V',
    'Abhinaya B',
    'Abdul Rahman',
    'Bhavana M',
    'Nikhil Raj',
    'Pooja S',
    'Ananya R',
    'Ajay Kumar',
    'Gayathri R',
    'Manoj S',
    'Fathima A',
    'Nandha M',
    'Isha K',
    'Sathish V',
    'Lokesh S',
    'Janani P',
  ].forEach((name, i) => {
    let id = 's' + i,
      second = i >= 18
    let student = {
      id,
      name,
      role: 'Student',
      email: 'learner' + i + '@example.com',
      username: i ? 'student' + i : 'anil',
      password,
      active: true,
      number: String(2026001 + i),
      college: second ? 'cl2' : 'cl1',
      batch: second ? 'b2' : 'b1',
      department: second ? 'IT' : 'CSE',
      year: '3',
      semester: '5',
      courses: second ? ['c1'] : i ? ['c0', 'c1', 'c2'] : ['c0', 'c1', 'c2', 'c3'],
      tutors: second ? ['t2'] : ['t0', 't1'],
      created: time(-165 + i * 7),
    }
    d.people.push(student)
    student.courses.forEach((c, k) => {
      let n = i ? (i * 7 + k * 3) % 21 : [12, 8, 5, 20][k]
      d.progress.push({
        id: id + c,
        user: id,
        course: c,
        done: d.lessons
          .filter((l) => l.course === c)
          .slice(0, n)
          .map((l) => l.id),
        last: c + 'l' + Math.min(19, n),
        positions: {},
        updated: time(-(i + k)),
      })
    })
  })
  const ids = d.people.filter((p) => p.batch === 'b1').map((p) => p.id)
  for (let n = -8; n <= 3; n++) {
    const course = n === 2 ? 'c2' : n === 1 ? 'c1' : 'c0',
      tutor = course === 'c2' ? 't1' : 't0'
    let cl = {
      id: 'event' + n,
      course,
      author: tutor,
      targets: ids,
      at: time(n <= 0 ? n - 1 : n, n === 1 ? 10 : 14),
      duration: 60,
      title:
        n === 1
          ? 'Responsive web design'
          : n === 2
            ? 'Exploring data with Python'
            : n === 3
              ? 'Prototype feedback'
              : 'Wireframing workshop ' + (9 + n),
      recording: n === 0 ? '/wireframe.mp4' : '',
      created: time(-20),
    }
    d.classes.push(cl)
    if (n <= 0)
      [tutor, ...ids].forEach((user, i) =>
        d.attendance.push({
          id: cl.id + user,
          user,
          session: cl.id,
          status: (n + i) % 9 === 0 ? 'Absent' : 'Present',
          created: cl.at,
        }),
      )
  }
  d.tasks = [
    {
      id: 'design1',
      course: 'c0',
      author: 't0',
      title: 'Mobile app wireframes',
      description:
        'Design a three-screen sign-in flow. Include labelled inputs, an error state and a success state. Submit one PDF.',
      type: 'Assignment',
      targets: ids,
      due: time(1, 18),
      created: time(-2),
    },
    {
      id: 'quiz1',
      course: 'c2',
      author: 't1',
      title: 'Python basics quiz',
      description: 'Check your knowledge of lists and dictionaries.',
      type: 'Quiz',
      targets: ids,
      due: time(2, 17),
      created: time(-1),
      minutes: 15,
      pass: 60,
      limit: 2,
      random: true,
      questions: [
        {
          type: 'Single choice',
          text: 'Which pair of symbols creates an empty list?',
          options: ['[]', '{}', '()'],
          answer: '[]',
        },
        {
          type: 'True / false',
          text: 'A dictionary stores key and value pairs.',
          options: ['True', 'False'],
          answer: 'True',
        },
      ],
    },
    {
      id: 'design2',
      course: 'c1',
      author: 't0',
      title: 'Build a landing page',
      description: 'Submit your accessible page as a ZIP archive.',
      type: 'Assignment',
      targets: ids,
      due: time(4, 19),
      created: time(-1),
    },
    {
      id: 'design3',
      course: 'c0',
      author: 't0',
      title: 'User journey map',
      description: 'Map the steps in an online checkout.',
      type: 'Assignment',
      targets: ids,
      due: time(-1),
      created: time(-10),
    },
  ]
  ids
    .slice(0, 11)
    .forEach((user, i) =>
      d.work.push({
        id: 'w' + i,
        task: 'design3',
        user,
        notes:
          'My flow covers discovery, product selection, cart, shipping, payment and confirmation. The biggest friction was the long address form.',
        status: i < 8 ? 'Graded' : 'Submitted',
        score: i < 8 ? 92 - i * 3 : undefined,
        feedback: i < 8 ? 'Clear sequence. Add a recovery path for unsuccessful payments.' : '',
        created: time(-2),
      }),
    )
  d.news = [
    {
      id: 'n1',
      author: 'admin',
      title: 'Welcome to Edu Connect',
      message:
        'Check your calendar for live workshops. Course materials and assignments are available in your learning dashboard.',
      targets: d.people.slice(1).map((s) => s.id),
      created: time(-2),
    },
  ]
  d.certs = [
    {
      id: 'NGL-DEMO-26-1001',
      user: 's0',
      course: 'c3',
      kind: 'Course Completion',
      start: time(-76),
      end: time(-20),
      issued: time(-19),
      created: time(-19),
      status: 'Approved',
      duration: '8 weeks',
    },
  ]
  d.log = Array.from({ length: 14 }, (_, i) => ({
    id: 'start' + i,
    user: 's0',
    action: 'Study',
    seconds: [3900, 7800, 5400, 9100, 6100, 4000, 8300][i % 7],
    created: time(-i, 6),
  }))
  return d
}
