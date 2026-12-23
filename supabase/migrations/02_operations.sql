-- =====================================================================
-- العمليات والتنفيذ: الجهات، الفرص، المشاريع، المدربون، القاعات، الجلسات اليومية،
-- الترشيح، الحضور بـ QR، الاختبارات، التقييم، تقارير الدورات، الاعتمادات
-- =====================================================================

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sector text not null default 'government' check (sector in ('government','semi_government','private','nonprofit')),
  contact_name text not null default '', contact_phone text not null default '', contact_email text not null default '',
  city text not null default 'الرياض', notes text not null default '',
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
do $$ begin
  alter table public.profiles add constraint profiles_client_fk foreign key (client_id) references public.clients(id) on delete set null;
exception when duplicate_object then null; end $$;

create table if not exists public.opportunities (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients(id) on delete set null,
  title text not null,
  kind text not null default 'competition' check (kind in ('competition','direct','renewal')),
  stage text not null default 'spotted' check (stage in ('spotted','preparing','submitted','negotiation','won','lost')),
  value numeric(14,2) not null default 0,
  deadline date,
  prep_owner_id uuid references public.profiles(id) on delete set null,
  project_id uuid,
  notes text not null default '',
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists opp_client_idx on public.opportunities(client_id);
create index if not exists opp_stage_idx on public.opportunities(stage);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  number text unique,
  client_id uuid references public.clients(id) on delete set null,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  title text not null,
  status text not null default 'draft' check (status in ('draft','approved','active','closed','archived')),
  start_date date, end_date date,
  budget numeric(14,2) not null default 0,
  manager_id uuid references public.profiles(id) on delete set null,
  notes text not null default '',
  approved_by uuid, approved_at timestamptz,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists projects_client_idx on public.projects(client_id);
create index if not exists projects_status_idx on public.projects(status);
do $$ begin
  alter table public.opportunities add constraint opp_project_fk foreign key (project_id) references public.projects(id) on delete set null;
exception when duplicate_object then null; end $$;

create table if not exists public.milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null, due_date date, amount numeric(14,2) not null default 0,
  status text not null default 'pending' check (status in ('pending','done','invoiced')),
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists milestones_project_idx on public.milestones(project_id);

create table if not exists public.project_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null, assignee_id uuid references public.profiles(id) on delete set null, due_date date,
  status text not null default 'todo' check (status in ('todo','doing','done')),
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists ptasks_project_idx on public.project_tasks(project_id);

create table if not exists public.risks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null, level text not null default 'medium' check (level in ('low','medium','high')),
  mitigation text not null default '', status text not null default 'open' check (status in ('open','closed')),
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists risks_project_idx on public.risks(project_id);

create table if not exists public.owner_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null, body text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid, decided_at timestamptz, decision_note text not null default '',
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists oreq_project_idx on public.owner_requests(project_id);

-- ربط الدفعات بالمشاريع والقاعات
alter table public.sessions add column if not exists project_id uuid references public.projects(id) on delete set null;
alter table public.sessions add column if not exists hall_id uuid;
alter table public.sessions add column if not exists coordinator_id uuid references public.profiles(id) on delete set null;
create index if not exists sessions_project_idx on public.sessions(project_id);

-- ---------- المدربون والقاعات ----------
create table if not exists public.trainer_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  day_rate numeric(10,2) not null default 0,
  specialties text[] not null default '{}',
  rating numeric(3,2) not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.halls (
  id uuid primary key default gen_random_uuid(),
  name text not null, capacity int not null default 25 check (capacity > 0), location text not null default '',
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
do $$ begin
  alter table public.sessions add constraint sessions_hall_fk foreign key (hall_id) references public.halls(id) on delete set null;
exception when duplicate_object then null; end $$;

-- ---------- الأيام التدريبية لكل دفعة ----------
create table if not exists public.session_days (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  day_date date not null,
  starts_at timestamptz not null, ends_at timestamptz not null,
  trainer_id uuid references public.profiles(id) on delete set null,
  hall_id uuid references public.halls(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (session_id, day_date)
);
create index if not exists sdays_trainer_idx on public.session_days(trainer_id, day_date);
create index if not exists sdays_hall_idx on public.session_days(hall_id, day_date);

-- هل المدرب أو القاعة مشغولان في هذا الوقت؟
create or replace function public.schedule_conflicts(p_trainer uuid, p_hall uuid, p_start timestamptz, p_end timestamptz, p_except uuid default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('session_id', d.session_id, 'day', d.day_date, 'kind',
           case when d.trainer_id = p_trainer then 'trainer' else 'hall' end)), '[]'::jsonb)
  from session_days d
  where (d.session_id is distinct from p_except)
    and ((p_trainer is not null and d.trainer_id = p_trainer) or (p_hall is not null and d.hall_id = p_hall))
    and tstzrange(d.starts_at, d.ends_at) && tstzrange(p_start, p_end);
$$;

-- توليد أيام الدفعة مع تخطي الجمعة والسبت ورفض التعارض واقتراح البدائل
create or replace function public.generate_session_days(p_session uuid, p_first date, p_days int, p_from time, p_to time)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s record; d date := p_first; made int := 0; st timestamptz; en timestamptz; c jsonb; alt jsonb;
begin
  if not public.has_perm('cohorts','update') then raise exception 'لا تملك صلاحية جدولة الدفعات'; end if;
  select * into s from sessions where id = p_session;
  if not found then raise exception 'الدفعة غير موجودة'; end if;
  delete from session_days where session_id = p_session;
  while made < p_days loop
    if extract(isodow from d) not in (5, 6) then
      st := (d + p_from) at time zone 'Asia/Riyadh'; en := (d + p_to) at time zone 'Asia/Riyadh';
      c := public.schedule_conflicts(s.trainer_id, s.hall_id, st, en, p_session);
      if jsonb_array_length(c) > 0 then
        select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name)), '[]'::jsonb) into alt
        from profiles p where p.role = 'trainer' and p.active and p.id is distinct from s.trainer_id
          and jsonb_array_length(public.schedule_conflicts(p.id, null, st, en, p_session)) = 0;
        raise exception 'تعارض في يوم %: المدرب أو القاعة محجوز. مدربون متاحون: %', d, alt::text;
      end if;
      insert into session_days(session_id, day_date, starts_at, ends_at, trainer_id, hall_id)
      values (p_session, d, st, en, s.trainer_id, s.hall_id);
      made := made + 1;
    end if;
    d := d + 1;
  end loop;
  update sessions set starts_at = (select min(starts_at) from session_days where session_id = p_session),
                      ends_at = (select max(ends_at) from session_days where session_id = p_session)
  where id = p_session;
  return jsonb_build_object('days', made);
end $$;

-- ترشيح المدرب الأنسب: التخصص ثم التقييم ثم السعر، والمتاح فقط
create or replace function public.suggest_trainers(p_cat text, p_start timestamptz, p_end timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'match')::int desc, (x->>'rating')::numeric desc, (x->>'day_rate')::numeric), '[]'::jsonb) from (
    select jsonb_build_object('id', p.id, 'name', p.full_name, 'specialty', p.specialty,
      'rating', coalesce(t.rating, 0), 'day_rate', coalesce(t.day_rate, 0),
      'match', case when p_cat = any(coalesce(t.specialties, '{}')) or p.specialty ilike '%' || p_cat || '%' then 1 else 0 end) x
    from profiles p left join trainer_profiles t on t.user_id = p.id
    where p.role = 'trainer' and p.active
      and jsonb_array_length(public.schedule_conflicts(p.id, null, p_start, p_end)) = 0
  ) q;
$$;

-- ---------- الترشيح ----------
create table if not exists public.nominations (
  id uuid primary key default gen_random_uuid(),
  session_id uuid references public.sessions(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  client_id uuid references public.clients(id) on delete set null,
  full_name text not null, national_id text not null default '', phone text not null default '', email text not null default '',
  job_title text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected','enrolled')),
  review_note text not null default '', reviewed_by uuid, reviewed_at timestamptz,
  user_id uuid references public.profiles(id) on delete set null,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists nom_session_idx on public.nominations(session_id);
create index if not exists nom_client_idx on public.nominations(client_id);

-- ---------- الحضور بـ QR الديناميكي ----------
create table if not exists public.session_secrets (
  session_id uuid primary key references public.sessions(id) on delete cascade,
  secret text not null default encode(extensions.gen_random_bytes(32), 'hex'),
  created_at timestamptz not null default now()
);
alter table public.attendance add column if not exists day_date date;
alter table public.attendance add column if not exists method text not null default 'live';
alter table public.attendance add column if not exists device_id text not null default '';
alter table public.attendance add column if not exists version int not null default 1;
create unique index if not exists attendance_once_per_day on public.attendance(session_id, user_id, day_date) where day_date is not null;

-- يصدر رمزا يتغير كل 30 ثانية، للمدرب والمنسق فقط
create or replace function public.qr_token(p_session uuid) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare sec text; w bigint := floor(extract(epoch from now()) / 30);
begin
  if not (public.has_perm('attendance','create') and public.my_role() <> 'trainee') and not exists (select 1 from sessions where id = p_session and trainer_id = auth.uid()) then
    raise exception 'لا تملك صلاحية عرض رمز الحضور';
  end if;
  insert into session_secrets(session_id) values (p_session) on conflict do nothing;
  select secret into sec from session_secrets where session_id = p_session;
  return jsonb_build_object('w', w, 't', left(encode(hmac(p_session::text || ':' || w, sec, 'sha256'), 'hex'), 16), 'ttl', 30 - (extract(epoch from now())::bigint % 30));
end $$;

-- تسجيل الحضور: يقبل الرمز الحالي أو السابق، ويقبل الطابور دون اتصال حتى 12 ساعة
create or replace function public.check_in(p_session uuid, p_w bigint, p_token text, p_device text default '', p_scanned_at timestamptz default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare sec text; at_w bigint; ok boolean; d date;
begin
  if auth.uid() is null then raise exception 'سجّل الدخول أولا'; end if;
  if not exists (select 1 from enrollments where user_id = auth.uid() and session_id = p_session and status in ('active','completed')) then
    raise exception 'لست مسجلا في هذه الدفعة';
  end if;
  select secret into sec from session_secrets where session_id = p_session;
  if sec is null then raise exception 'رمز غير صالح'; end if;
  ok := left(encode(hmac(p_session::text || ':' || p_w, sec, 'sha256'), 'hex'), 16) = p_token;
  if not ok then raise exception 'رمز غير صالح أو من جلسة أخرى'; end if;
  at_w := floor(extract(epoch from coalesce(p_scanned_at, now())) / 30);
  if p_scanned_at is not null and (p_scanned_at > now() + interval '1 minute' or p_scanned_at < now() - interval '12 hours') then
    raise exception 'وقت المسح غير مقبول';
  end if;
  if abs(at_w - p_w) > 1 then raise exception 'انتهت صلاحية الرمز'; end if;
  d := (to_timestamp(p_w * 30) at time zone 'Asia/Riyadh')::date;
  insert into attendance(session_id, user_id, day_date, joined_at, method, device_id)
  values (p_session, auth.uid(), d, to_timestamp(p_w * 30), 'qr', p_device)
  on conflict (session_id, user_id, day_date) where day_date is not null do update set version = attendance.version + 1;
  return jsonb_build_object('ok', true, 'day', d);
end $$;
revoke all on function public.check_in(uuid, bigint, text, text, timestamptz) from public, anon;
grant execute on function public.check_in(uuid, bigint, text, text, timestamptz) to authenticated;

-- ---------- الاختبارات والتقييم ----------
create table if not exists public.question_bank (
  id uuid primary key default gen_random_uuid(),
  course_code text references public.courses(code) on update cascade on delete cascade,
  question text not null,
  options jsonb not null default '[]'::jsonb,
  answer int,
  kind text not null default 'mcq' check (kind in ('mcq','truefalse','text')),
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists qbank_course_idx on public.question_bank(course_code);

create table if not exists public.assessments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  title text not null,
  kind text not null default 'post' check (kind in ('pre','post','survey')),
  duration_min int not null default 20 check (duration_min between 1 and 300),
  question_ids uuid[] not null default '{}',
  opens_at timestamptz, closes_at timestamptz,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists assess_session_idx on public.assessments(session_id);

create table if not exists public.assessment_attempts (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.assessments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  answers jsonb not null default '{}'::jsonb,
  score numeric(5,2),
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  unique (assessment_id, user_id)
);

-- المتدرب يبدأ الاختبار فيحصل على الأسئلة بلا الإجابات
create or replace function public.start_assessment(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; t record;
begin
  select * into a from assessments where id = p_id and deleted_at is null;
  if not found then raise exception 'الاختبار غير موجود'; end if;
  if not exists (select 1 from enrollments where user_id = auth.uid() and session_id = a.session_id) then raise exception 'لست مسجلا في هذه الدفعة'; end if;
  insert into assessment_attempts(assessment_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
  select * into t from assessment_attempts where assessment_id = p_id and user_id = auth.uid();
  return jsonb_build_object('title', a.title, 'duration_min', a.duration_min, 'started_at', t.started_at, 'submitted', t.submitted_at is not null, 'score', t.score,
    'questions', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'question', q.question, 'options', q.options, 'kind', q.kind)), '[]'::jsonb)
                  from question_bank q where q.id = any(a.question_ids)));
end $$;

-- التسليم: يصحح في الخادم، ويسلّم تلقائيا عند انتهاء الوقت بما أرسل
create or replace function public.submit_assessment(p_id uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a record; t record; total int; right_n int; sc numeric;
begin
  select * into a from assessments where id = p_id;
  select * into t from assessment_attempts where assessment_id = p_id and user_id = auth.uid();
  if not found then raise exception 'ابدأ الاختبار أولا'; end if;
  if t.submitted_at is not null then return jsonb_build_object('score', t.score, 'already', true); end if;
  select count(*) filter (where q.kind <> 'text'),
         count(*) filter (where q.kind <> 'text' and (p_answers->>q.id::text)::int = q.answer)
    into total, right_n
  from question_bank q where q.id = any(a.question_ids);
  sc := case when a.kind = 'survey' or total = 0 then null else round(right_n * 100.0 / total, 2) end;
  update assessment_attempts set answers = p_answers, score = sc, submitted_at = now(),
    answers_late = (now() > t.started_at + make_interval(mins => a.duration_min) + interval '30 seconds')
  where id = t.id;
  return jsonb_build_object('score', sc, 'right', right_n, 'total', total);
end $$;
alter table public.assessment_attempts add column if not exists answers_late boolean not null default false;

create table if not exists public.evaluations (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  trainer_rating int check (trainer_rating between 1 and 5),
  content_rating int check (content_rating between 1 and 5),
  venue_rating int check (venue_rating between 1 and 5),
  comments text not null default '',
  created_at timestamptz not null default now(),
  unique (session_id, user_id)
);

create table if not exists public.course_reports (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references public.sessions(id) on delete cascade,
  summary text not null default '', recommendations text not null default '',
  stats jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','pending','approved','rejected')),
  approved_by uuid, approved_at timestamptz,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);

-- إحصاءات الدفعة للتقرير: الحضور ومتوسط القبلي والبعدي والتقييم
create or replace function public.cohort_stats(p_session uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'enrolled', (select count(*) from enrollments where session_id = p_session),
    'days', (select count(*) from session_days where session_id = p_session),
    'attendance_rate', (select case when count(distinct d.id) * count(distinct e.user_id) = 0 then 0 else
        round(100.0 * (select count(*) from attendance at where at.session_id = p_session and at.day_date is not null) / (count(distinct d.id) * count(distinct e.user_id)), 1) end
        from session_days d, enrollments e where d.session_id = p_session and e.session_id = p_session),
    'avg_pre', (select round(avg(t.score), 1) from assessment_attempts t join assessments a on a.id = t.assessment_id where a.session_id = p_session and a.kind = 'pre'),
    'avg_post', (select round(avg(t.score), 1) from assessment_attempts t join assessments a on a.id = t.assessment_id where a.session_id = p_session and a.kind = 'post'),
    'rating', (select round(avg((coalesce(trainer_rating,0) + coalesce(content_rating,0) + coalesce(venue_rating,0)) / 3.0), 2) from evaluations where session_id = p_session))
  where public.is_staff() or exists (select 1 from sessions where id = p_session and trainer_id = auth.uid());
$$;

-- ---------- الاعتمادات (جهات الاعتماد) ----------
create table if not exists public.accreditations (
  id uuid primary key default gen_random_uuid(),
  body text not null, program text not null default '', ref_no text not null default '',
  issued_on date, expires_on date,
  status text not null default 'active' check (status in ('active','renewing','expired')),
  file_url text not null default '', notes text not null default '',
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
