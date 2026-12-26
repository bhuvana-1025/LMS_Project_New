-- Adds one new 5-question quiz to every course that is not archived.
-- Safe to run more than once: a quiz that is already there is left as it is.
begin;
select set_config('edu.server', 'trusted', true);

with
titles (topic, title) as (values
  ('data', 'Quiz 2: Working with data'),
  ('design', 'Quiz 2: Design in practice'),
  ('marketing', 'Quiz 2: Planning a campaign'),
  ('ai', 'Quiz 2: Using AI well'),
  ('web', 'Quiz 2: HTML, CSS and JavaScript'),
  ('general', 'Quiz 2: Study skills')
),
-- topic, number, question, correct answer, three wrong answers
bank (topic, n, question, answer, wrong1, wrong2, wrong3) as (values
  ('data', 1, 'What is the average of 10, 20 and 30?', '20', '15', '25', '30'),
  ('data', 2, 'Which type of data is a persons city?', 'Text', 'Number', 'Date', 'Percentage'),
  ('data', 3, 'What should you check first in a new data set?', 'Missing and wrong values', 'The font colour', 'The file icon', 'The page margins'),
  ('data', 4, 'Sales grew from 100 to 120. What is the growth?', '20%', '12%', '2%', '120%'),
  ('data', 5, 'Which chart is best for parts of a whole with 3 groups?', 'Pie chart', 'Line chart', 'Scatter chart', 'Histogram'),
  ('design', 1, 'What should stand out most on a login screen?', 'The login button', 'The footer text', 'The background', 'The copyright line'),
  ('design', 2, 'What does white space help with?', 'Making a page easy to scan', 'Hiding the menu', 'Adding more ads', 'Slowing the page'),
  ('design', 3, 'What is a user flow?', 'The steps a person takes to finish a task', 'A list of colours', 'A type of image', 'The size of a screen'),
  ('design', 4, 'Which error message is most helpful?', 'Enter an email with @, such as name@example.com', 'Error 402', 'Invalid', 'Something is wrong'),
  ('design', 5, 'Why use the same button style across an app?', 'People learn it once and recognise it', 'It uses more memory', 'It hides mistakes', 'It makes the app longer'),
  ('marketing', 1, 'A page had 200 visitors and 10 sign-ups. What is the conversion rate?', '5%', '10%', '2%', '20%'),
  ('marketing', 2, 'What is a target audience?', 'The people you most want to reach', 'Everyone on the internet', 'Your office team', 'Only past buyers'),
  ('marketing', 3, 'Which is a clear call to action?', 'Register now', 'Hello', 'Our story', 'Page 2'),
  ('marketing', 4, 'Which channel suits a monthly update to subscribers?', 'Email newsletter', 'Road sign', 'Phone directory', 'Printed ticket'),
  ('marketing', 5, 'What does organic traffic mean?', 'Visitors who arrive without paid ads', 'Visitors from ads only', 'Visitors who buy food', 'Automatic visits'),
  ('ai', 1, 'Which prompt is the clearest?', 'Write 5 tips to save water for school students', 'Write something', 'Water', 'Do it better'),
  ('ai', 2, 'What should you do with an important fact from AI?', 'Check it with a trusted source', 'Share it at once', 'Assume it is right', 'Ignore the topic'),
  ('ai', 3, 'What helps an AI match the format you want?', 'Giving an example', 'Typing faster', 'Using capital letters', 'Restarting the computer'),
  ('ai', 4, 'Why can an AI answer be biased?', 'Its training data can contain bias', 'The screen is too small', 'The internet is slow', 'The prompt is polite'),
  ('ai', 5, 'Which is a good use of AI for study?', 'Asking it to explain a topic in simple words', 'Copying a full exam answer', 'Sharing a classmates data', 'Skipping the lesson'),
  ('web', 1, 'Which tag makes the largest heading?', 'h1', 'h6', 'p', 'div'),
  ('web', 2, 'Which HTML tag adds a link?', 'a', 'img', 'ul', 'br'),
  ('web', 3, 'Which CSS property changes text colour?', 'color', 'font-size', 'margin', 'border'),
  ('web', 4, 'Which language makes a button respond to a click?', 'JavaScript', 'HTML', 'CSS', 'SQL'),
  ('web', 5, 'What does responsive design mean?', 'The page fits different screen sizes', 'The page replies to email', 'The page loads twice', 'The page has no images'),
  ('general', 1, 'What is a good first step before a lesson?', 'Read the lesson goals', 'Skip to the exam', 'Close your notes', 'Turn off the screen'),
  ('general', 2, 'What is the best way to remember a new idea?', 'Explain it in your own words', 'Read it once', 'Copy it without thinking', 'Avoid it'),
  ('general', 3, 'What should you do when you get a question wrong?', 'Find out why and try again', 'Stop studying', 'Hide the result', 'Guess again quickly'),
  ('general', 4, 'Why take short breaks?', 'They help you stay focused', 'They end the course', 'They replace practice', 'They change your marks'),
  ('general', 5, 'Which plan is easiest to follow?', 'A small task each day', 'Everything on the last night', 'No plan', 'A new plan every hour')
),
people as (
  select data::jsonb as d from public.edu_records where id like 'people:%'
),
admin as (
  select d ->> 'id' as id from people
  where d ->> 'role' = 'Admin' and d ->> 'active' = 'true'
  order by d ->> 'created' limit 1
),
courses as (
  select data::jsonb ->> 'id' as id,
    case
      when data::jsonb ->> 'name' ~* '(data|analy)' then 'data'
      when data::jsonb ->> 'name' ~* '(\mui|\mux|design)' then 'design'
      when data::jsonb ->> 'name' ~* 'market' then 'marketing'
      when data::jsonb ->> 'name' ~* '(generative|artificial|\mai\M)' then 'ai'
      when data::jsonb ->> 'name' ~* '(web|develop|program|code)' then 'web'
      else 'general'
    end as topic
  from public.edu_records
  where id like 'courses:%' and data::jsonb ->> 'status' <> 'Archived'
),
questions as (
  select topic,
    jsonb_agg(
      jsonb_build_object(
        'text', question,
        'type', 'Single choice',
        'answer', answer,
        -- The correct answer moves, so it is not always in the same place.
        'options', case n % 4
          when 0 then jsonb_build_array(answer, wrong1, wrong2, wrong3)
          when 1 then jsonb_build_array(wrong1, wrong2, answer, wrong3)
          when 2 then jsonb_build_array(wrong1, answer, wrong2, wrong3)
          else jsonb_build_array(wrong1, wrong2, wrong3, answer)
        end
      ) order by n
    ) as list
  from bank group by topic
),
added as (
  insert into public.edu_records (id, data)
  select 'tasks:sample-' || c.id || '-quiz2',
    jsonb_build_object(
      'id', 'sample-' || c.id || '-quiz2',
      'course', c.id,
      'author', a.id,
      'type', 'Quiz',
      'title', t.title,
      'module', 'Module 2',
      'description', 'Five questions. You need 60% to pass and have three attempts.',
      'minutes', 15,
      'limit', 3,
      'pass', 60,
      'random', false,
      'auto', true,
      'questions', q.list,
      'targets', coalesce((
        select jsonb_agg(d ->> 'id') from people
        where d ->> 'role' = 'Student' and d -> 'courses' ? c.id
      ), '[]'::jsonb),
      'due', to_char(now() at time zone 'utc' + interval '30 days', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'created', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
    )::text
  from courses c
  cross join admin a
  join titles t on t.topic = c.topic
  join questions q on q.topic = c.topic
  on conflict (id) do nothing
  returning id
)
-- Tells the app that the data has changed.
insert into public.edu_revisions (rev)
select (select coalesce(max(rev), 0) + 1 from public.edu_revisions)
where exists (select 1 from added);

commit;

select course, title, questions, students, due
from lms.assessments
where title like 'Quiz 2:%'
order by course;
