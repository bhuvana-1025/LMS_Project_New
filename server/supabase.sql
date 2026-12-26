-- Creates the new LMS tables in Supabase. Safe to run more than once. Existing tables are not changed.
begin;

create table if not exists public.edu_records (id text primary key, data text not null);
create table if not exists public.edu_revisions (rev integer primary key);

-- Only the LMS server may use these tables. The public website key gets no access.
alter table public.edu_records enable row level security;
alter table public.edu_revisions enable row level security;
alter table public.edu_records force row level security;
alter table public.edu_revisions force row level security;
revoke all on public.edu_records, public.edu_revisions from public, anon, authenticated;
drop policy if exists app_access on public.edu_records;
drop policy if exists app_revision on public.edu_revisions;
create policy app_access on public.edu_records for all
  using (current_setting('edu.server', true) = 'trusted')
  with check (current_setting('edu.server', true) = 'trusted');
create policy app_revision on public.edu_revisions for all
  using (current_setting('edu.server', true) = 'trusted')
  with check (current_setting('edu.server', true) = 'trusted');

-- Readable lists for checking data. Passwords are never included.
create schema if not exists lms;
revoke all on schema lms from public, anon, authenticated;

create or replace view lms.colleges as
  select r.d ->> 'name' as name, r.d ->> 'city' as city, r.d ->> 'code' as code, r.d ->> 'created' as created
  from (select data::jsonb as d from public.edu_records where id like 'colleges:%') r;

create or replace view lms.batches as
  select r.d ->> 'name' as name, c.data::jsonb ->> 'name' as college, r.d ->> 'created' as created
  from (select data::jsonb as d from public.edu_records where id like 'batches:%') r
  left join public.edu_records c on c.id = 'colleges:' || (r.d ->> 'college');

create or replace view lms.courses as
  select r.d ->> 'name' as name, r.d ->> 'status' as status, r.d ->> 'duration' as duration,
    r.d ->> 'description' as description, r.d ->> 'created' as created
  from (select data::jsonb as d from public.edu_records where id like 'courses:%') r;

create or replace view lms.tutors as
  select r.d ->> 'number' as tutor_id, r.d ->> 'name' as name, r.d ->> 'username' as username,
    r.d ->> 'email' as email, r.d ->> 'mobile' as mobile, r.d ->> 'qualification' as qualification,
    r.d ->> 'specialisation' as specialisation, r.d ->> 'experience' as experience,
    (select string_agg(c.data::jsonb ->> 'name', ', ')
      from jsonb_array_elements_text(coalesce(r.d -> 'courses', '[]')) x
      join public.edu_records c on c.id = 'courses:' || x) as courses,
    r.d ->> 'active' as active, r.d ->> 'created' as created
  from (select data::jsonb as d from public.edu_records where id like 'people:%') r
  where r.d ->> 'role' = 'Tutor';

create or replace view lms.students as
  select r.d ->> 'number' as register_no, r.d ->> 'name' as name, r.d ->> 'username' as username,
    r.d ->> 'email' as email, r.d ->> 'mobile' as mobile, c.data::jsonb ->> 'name' as college,
    b.data::jsonb ->> 'name' as batch, r.d ->> 'department' as department, r.d ->> 'year' as year,
    r.d ->> 'semester' as semester,
    (select string_agg(k.data::jsonb ->> 'name', ', ')
      from jsonb_array_elements_text(coalesce(r.d -> 'courses', '[]')) x
      join public.edu_records k on k.id = 'courses:' || x) as courses,
    r.d ->> 'active' as active, r.d ->> 'created' as created
  from (select data::jsonb as d from public.edu_records where id like 'people:%') r
  left join public.edu_records c on c.id = 'colleges:' || (r.d ->> 'college')
  left join public.edu_records b on b.id = 'batches:' || (r.d ->> 'batch')
  where r.d ->> 'role' = 'Student';

-- Everything inside a course: videos and PDFs.
create or replace view lms.materials as
  select c.data::jsonb ->> 'name' as course,
    case when r.d ->> 'kind' = 'Document' then 'PDF' else 'Video' end as type,
    r.d ->> 'module' as module, r.d ->> 'title' as title,
    coalesce(r.d -> 'attachment' ->> 'name', r.d -> 'video' ->> 'name',
      nullif(case when jsonb_typeof(r.d -> 'video') = 'string' then r.d ->> 'video' end, ''), nullif(r.d ->> 'url', '')) as file_or_link,
    (r.d ->> 'order')::numeric as position, r.d ->> 'created' as created
  from (select data::jsonb as d from public.edu_records where id like 'lessons:%') r
  left join public.edu_records c on c.id = 'courses:' || (r.d ->> 'course');

-- Assignments, quizzes and exams for each course.
create or replace view lms.assessments as
  select c.data::jsonb ->> 'name' as course, coalesce(r.d ->> 'category', r.d ->> 'type') as type,
    r.d ->> 'module' as module, r.d ->> 'title' as title,
    coalesce(jsonb_array_length(r.d -> 'questions'), 0) as questions,
    jsonb_array_length(r.d -> 'targets') as students, r.d ->> 'due' as due,
    r.d ->> 'minutes' as minutes, r.d ->> 'limit' as attempts, r.d ->> 'pass' as pass_percent
  from (select data::jsonb as d from public.edu_records where id like 'tasks:%') r
  left join public.edu_records c on c.id = 'courses:' || (r.d ->> 'course');

-- One row for each student in each course.
create or replace view lms.enrolments as
  select c.data::jsonb ->> 'name' as course, r.d ->> 'number' as register_no, r.d ->> 'name' as student,
    (select string_agg(t.data::jsonb ->> 'name', ', ')
      from jsonb_array_elements_text(coalesce(r.d -> 'tutors', '[]')) y
      join public.edu_records t on t.id = 'people:' || y
      where t.data::jsonb -> 'courses' ? x) as tutor
  from (select data::jsonb as d from public.edu_records where id like 'people:%') r
  cross join lateral jsonb_array_elements_text(coalesce(r.d -> 'courses', '[]')) x
  join public.edu_records c on c.id = 'courses:' || x
  where r.d ->> 'role' = 'Student';

-- Submitted work and marks.
create or replace view lms.results as
  select c.data::jsonb ->> 'name' as course, coalesce(t.data::jsonb ->> 'category', t.data::jsonb ->> 'type') as type,
    t.data::jsonb ->> 'title' as title, p.data::jsonb ->> 'number' as register_no,
    p.data::jsonb ->> 'name' as student, r.d ->> 'status' as status, r.d ->> 'score' as score,
    r.d ->> 'feedback' as feedback, r.d ->> 'created' as submitted
  from (select data::jsonb as d from public.edu_records where id like 'work:%') r
  join public.edu_records t on t.id = 'tasks:' || (r.d ->> 'task')
  left join public.edu_records c on c.id = 'courses:' || (t.data::jsonb ->> 'course')
  left join public.edu_records p on p.id = 'people:' || (r.d ->> 'user');

-- Certificates. An approved course completion lets the student take the next course.
create or replace view lms.certificates as
  select coalesce(r.d ->> 'title', c.data::jsonb ->> 'name') as course, p.data::jsonb ->> 'number' as register_no,
    coalesce(r.d ->> 'recipient', p.data::jsonb ->> 'name') as name, r.d ->> 'kind' as kind,
    r.d ->> 'status' as status, r.d ->> 'issued' as issued, r.d ->> 'id' as certificate_no
  from (select data::jsonb as d from public.edu_records where id like 'certs:%') r
  left join public.edu_records c on c.id = 'courses:' || (r.d ->> 'course')
  left join public.edu_records p on p.id = 'people:' || (r.d ->> 'user');

revoke all on all tables in schema lms from public, anon, authenticated;

commit;

select table_schema, table_name from information_schema.tables
where table_schema = 'lms' or table_name in ('edu_records', 'edu_revisions')
order by table_schema, table_name;
