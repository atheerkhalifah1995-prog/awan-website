-- =====================================================================
-- منصة أوان للتدريب: قاعدة البيانات (Supabase / Postgres)
-- شغّل هذا الملف مرة واحدة في SQL Editor، ثم seed_courses.sql.
-- كل الجداول محمية بـ Row Level Security. لا يوجد أي مفتاح سري في الواجهة.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------- الإعدادات ----------
create table if not exists public.settings (
  key text primary key,
  value jsonb not null default 'null'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.settings(key, value) values
  ('admin_emails', '["info@awan.com.sa"]'::jsonb)
on conflict (key) do nothing;

-- ---------- الحسابات ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  phone text not null default '',
  org text not null default '',
  role text not null default 'trainee' check (role in ('admin','trainer','trainee')),
  active boolean not null default true,
  specialty text not null default '',
  bio text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists profiles_role_idx on public.profiles(role);

-- ---------- الدورات ----------
create table if not exists public.courses (
  code text primary key check (code ~ '^[A-Z]{1,4}-[0-9]{1,4}$'),
  title text not null,
  summary text not null default '',
  topics jsonb not null default '[]'::jsonb,
  cat text not null default '',
  price numeric(10,2) not null default 500 check (price >= 0),
  status text not null default 'published' check (status in ('published','draft','archived')),
  mode text not null default 'hybrid' check (mode in ('onsite','online','hybrid','self')),
  hours numeric(6,1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key default gen_random_uuid(),
  course_code text not null references public.courses(code) on update cascade on delete restrict,
  trainer_id uuid references public.profiles(id) on delete set null,
  title text not null default '',
  starts_at timestamptz not null,
  ends_at timestamptz,
  mode text not null default 'online' check (mode in ('onsite','online','hybrid')),
  location text not null default '',
  capacity int not null default 25 check (capacity between 1 and 1000),
  status text not null default 'scheduled' check (status in ('scheduled','live','done','cancelled')),
  room_key text not null default encode(gen_random_bytes(6),'hex'),
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists sessions_course_idx on public.sessions(course_code);
create index if not exists sessions_trainer_idx on public.sessions(trainer_id);
create index if not exists sessions_starts_idx on public.sessions(starts_at);

create table if not exists public.enrollments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  course_code text not null references public.courses(code) on update cascade on delete restrict,
  session_id uuid references public.sessions(id) on delete set null,
  status text not null default 'pending' check (status in ('pending','active','completed','cancelled')),
  paid boolean not null default false,
  amount numeric(10,2) not null default 0,
  progress int not null default 0 check (progress between 0 and 100),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists enrollments_user_idx on public.enrollments(user_id);
create index if not exists enrollments_course_idx on public.enrollments(course_code);

create table if not exists public.lessons (
  id uuid primary key default gen_random_uuid(),
  course_code text not null references public.courses(code) on update cascade on delete cascade,
  ord int not null default 1,
  title text not null default '',
  kind text not null default 'text' check (kind in ('video','text','pdf','link','quiz')),
  url text not null default '',
  body text not null default '',
  duration_min int,
  is_preview boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists lessons_course_idx on public.lessons(course_code, ord);

-- مفاتيح إجابات الاختبارات منفصلة حتى لا يراها المتدرب
create table if not exists public.quiz_keys (
  id uuid primary key references public.lessons(id) on delete cascade,
  answers jsonb not null default '[]'::jsonb
);

create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  course_code text not null,
  score int not null,
  total int not null,
  answers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.lesson_progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id uuid not null references public.lessons(id) on delete cascade,
  course_code text not null,
  done_at timestamptz not null default now(),
  unique (user_id, lesson_id)
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  minutes int not null default 0 check (minutes between 0 and 1440)
);
create index if not exists attendance_session_idx on public.attendance(session_id);

create table if not exists public.class_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null default '',
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists class_messages_session_idx on public.class_messages(session_id, created_at);

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  user_id uuid not null references public.profiles(id) on delete cascade,
  full_name text not null default '',
  course_code text not null,
  course_title text not null default '',
  session_id uuid references public.sessions(id) on delete set null,
  issued_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (user_id, course_code)
);

-- ---------- التسويق ----------
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  name text not null default '' check (char_length(name) <= 200),
  phone text not null default '' check (char_length(phone) <= 40),
  email text not null default '' check (char_length(email) <= 200),
  company text not null default '' check (char_length(company) <= 200),
  msg text not null default '' check (char_length(msg) <= 3000),
  reg_type text not null default '' check (char_length(reg_type) <= 120),
  course_code text not null default '' check (char_length(course_code) <= 40),
  course_title text not null default '' check (char_length(course_title) <= 300),
  source text not null default '' check (char_length(source) <= 120),
  page text not null default '' check (char_length(page) <= 200),
  status text not null default 'new' check (status in ('new','contacted','qualified','won','lost')),
  notes text not null default '',
  follow_up timestamptz,
  user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists leads_created_idx on public.leads(created_at desc);

create table if not exists public.page_views (
  id uuid primary key default gen_random_uuid(),
  vid text not null default '' check (char_length(vid) <= 64),
  sid text not null default '' check (char_length(sid) <= 64),
  path text not null default '' check (char_length(path) <= 200),
  title text not null default '' check (char_length(title) <= 200),
  referrer text not null default '' check (char_length(referrer) <= 400),
  source text not null default '' check (char_length(source) <= 120),
  medium text not null default '' check (char_length(medium) <= 60),
  campaign text not null default '' check (char_length(campaign) <= 120),
  device text not null default '' check (char_length(device) <= 40),
  browser text not null default '' check (char_length(browser) <= 40),
  os text not null default '' check (char_length(os) <= 40),
  lang text not null default '' check (char_length(lang) <= 20),
  tz text not null default '' check (char_length(tz) <= 60),
  country text not null default '' check (char_length(country) <= 60),
  screen text not null default '' check (char_length(screen) <= 20),
  seconds int not null default 0 check (seconds between 0 and 3600),
  created_at timestamptz not null default now()
);
create index if not exists page_views_created_idx on public.page_views(created_at desc);

-- =====================================================================
-- دوال الصلاحيات
-- =====================================================================
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin' and active);
$$;

create or replace function public.teaches(p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from sessions s join profiles p on p.id = s.trainer_id
                 where s.course_code = p_code and s.trainer_id = auth.uid() and p.active);
$$;

create or replace function public.teaches_user(p_user uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from enrollments e join sessions s on s.course_code = e.course_code
                 where e.user_id = p_user and s.trainer_id = auth.uid());
$$;

create or replace function public.enrolled(p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from enrollments e join profiles p on p.id = e.user_id
                 where e.user_id = auth.uid() and e.course_code = p_code
                   and e.status in ('active','completed') and p.active);
$$;

create or replace function public.try_uuid(p text) returns uuid
language plpgsql immutable as $$
begin return p::uuid; exception when others then return null; end $$;

create or replace function public.can_join_session(p_session uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or exists (
    select 1 from sessions s where s.id = p_session and s.status <> 'cancelled' and (
      s.trainer_id = auth.uid() or public.enrolled(s.course_code)));
$$;

create or replace function public.course_complete(p_user uuid, p_code text) returns boolean
language sql stable security definer set search_path = public as $$
  select (select count(*) from lessons where course_code = p_code) > 0
     and (select count(*) from lessons where course_code = p_code)
       = (select count(distinct lp.lesson_id) from lesson_progress lp join lessons l on l.id = lp.lesson_id
          where lp.user_id = p_user and l.course_code = p_code);
$$;

-- =====================================================================
-- المشغلات (Triggers)
-- =====================================================================

-- حساب جديد = ملف شخصي. البريد المدرج في admin_emails يصبح مديرا تلقائيا.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare admins jsonb; meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb); r text := 'trainee';
begin
  select value into admins from settings where key = 'admin_emails';
  if admins is not null and admins ? lower(new.email) then r := 'admin';
  elsif meta->>'role' in ('trainer','trainee') and coalesce((new.raw_app_meta_data->>'created_by_admin')::boolean, false) then r := meta->>'role';
  end if;
  insert into profiles(id, email, full_name, phone, org, role, specialty, bio)
  values (new.id, lower(new.email), left(coalesce(meta->>'full_name', ''), 200), left(coalesce(meta->>'phone', ''), 40),
          left(coalesce(meta->>'org', ''), 200), r, left(coalesce(meta->>'specialty', ''), 200), left(coalesce(meta->>'bio', ''), 2000))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- غير المدير لا يغيّر دوره أو حالته أو بريده
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null then return new; end if;
  new.role := old.role; new.active := old.active; new.email := old.email; new.id := old.id; new.created_at := old.created_at;
  return new;
end $$;
drop trigger if exists guard_profile on public.profiles;
create trigger guard_profile before update on public.profiles for each row execute function public.guard_profile();

-- المدرب يغيّر حالة جلسته وملاحظاتها فقط
create or replace function public.guard_session() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null then return new; end if;
  if new.status not in ('live','done') and new.status <> old.status then raise exception 'تغيير غير مسموح'; end if;
  new.course_code := old.course_code; new.trainer_id := old.trainer_id; new.starts_at := old.starts_at;
  new.ends_at := old.ends_at; new.capacity := old.capacity; new.mode := old.mode; new.location := old.location;
  new.room_key := old.room_key; new.title := old.title;
  return new;
end $$;
drop trigger if exists guard_session on public.sessions;
create trigger guard_session before update on public.sessions for each row execute function public.guard_session();

-- التسجيل: المتدرب يطلب فقط (معلّق وغير مدفوع)، ويحدّث تقدمه. الإتمام بعد إنهاء كل الدروس أو من المدرب.
create or replace function public.guard_enrollment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() or auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    new.user_id := auth.uid(); new.status := 'pending'; new.paid := false; new.progress := 0; new.completed_at := null;
    new.amount := coalesce((select price from courses where code = new.course_code), 0);
    new.created_at := now();
    if exists (select 1 from enrollments where user_id = new.user_id and course_code = new.course_code and status <> 'cancelled') then
      raise exception 'لديك طلب تسجيل سابق في هذه الدورة';
    end if;
    return new;
  end if;
  new.id := old.id; new.user_id := old.user_id; new.course_code := old.course_code; new.session_id := old.session_id;
  new.paid := old.paid; new.amount := old.amount; new.created_at := old.created_at;
  if new.status <> old.status then
    if not (new.status = 'completed' and old.status = 'active'
            and (public.teaches(old.course_code) or public.course_complete(old.user_id, old.course_code))) then
      raise exception 'لا يمكن تغيير حالة التسجيل';
    end if;
    new.completed_at := now(); new.progress := 100;
  else
    new.completed_at := old.completed_at;
  end if;
  return new;
end $$;
drop trigger if exists guard_enrollment on public.enrollments;
create trigger guard_enrollment before insert or update on public.enrollments for each row execute function public.guard_enrollment();

-- الشهادة: الاسم والعنوان من قاعدة البيانات لا من المتصفح
create or replace function public.guard_certificate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  select full_name into new.full_name from profiles where id = new.user_id;
  select coalesce(title, new.course_title) into new.course_title from courses where code = new.course_code;
  new.issued_at := now(); new.created_at := now();
  if new.code is null or new.code !~ '^AWN-[A-Z0-9]{4,12}$' then
    new.code := 'AWN-' || upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
  end if;
  return new;
end $$;
drop trigger if exists guard_certificate on public.certificates;
create trigger guard_certificate before insert on public.certificates for each row execute function public.guard_certificate();

-- طلبات الموقع: الزائر لا يحدد الحالة أو الملاحظات
create or replace function public.guard_lead() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_admin() then return new; end if;
  new.status := 'new'; new.notes := ''; new.follow_up := null; new.user_id := null; new.created_at := now();
  return new;
end $$;
drop trigger if exists guard_lead on public.leads;
create trigger guard_lead before insert on public.leads for each row execute function public.guard_lead();

create or replace function public.guard_view() returns trigger
language plpgsql as $$
begin new.seconds := 0; new.created_at := now(); return new; end $$;
drop trigger if exists guard_view on public.page_views;
create trigger guard_view before insert on public.page_views for each row execute function public.guard_view();

create or replace function public.touch_course() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists touch_course on public.courses;
create trigger touch_course before update on public.courses for each row execute function public.touch_course();

-- =====================================================================
-- سياسات الوصول (RLS)
-- =====================================================================
do $$ declare t text; begin
  foreach t in array array['settings','profiles','courses','sessions','enrollments','lessons','quiz_keys','quiz_attempts',
                           'lesson_progress','attendance','class_messages','certificates','leads','page_views'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end $$;

-- إعادة التشغيل الآمن: نحذف السياسات القديمة أولا
do $$ declare r record; begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

create policy settings_admin on public.settings for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy profiles_read on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin() or public.teaches_user(id) or (role = 'trainer' and active));
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy profiles_admin_write on public.profiles for insert to authenticated with check (public.is_admin());
create policy profiles_admin_delete on public.profiles for delete to authenticated using (public.is_admin());

create policy courses_read on public.courses for select to anon, authenticated using (status = 'published' or public.is_admin() or public.teaches(code));
create policy courses_admin on public.courses for insert to authenticated with check (public.is_admin());
create policy courses_admin_u on public.courses for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy courses_admin_d on public.courses for delete to authenticated using (public.is_admin());

create policy sessions_read on public.sessions for select to anon, authenticated
  using (status in ('scheduled','live') or public.is_admin() or trainer_id = auth.uid() or public.enrolled(course_code));
create policy sessions_admin_i on public.sessions for insert to authenticated with check (public.is_admin());
create policy sessions_update on public.sessions for update to authenticated
  using (public.is_admin() or trainer_id = auth.uid()) with check (public.is_admin() or trainer_id = auth.uid());
create policy sessions_admin_d on public.sessions for delete to authenticated using (public.is_admin());

create policy enroll_read on public.enrollments for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.teaches(course_code));
create policy enroll_insert on public.enrollments for insert to authenticated
  with check (public.is_admin() or user_id = auth.uid());
create policy enroll_update on public.enrollments for update to authenticated
  using (public.is_admin() or user_id = auth.uid() or public.teaches(course_code))
  with check (public.is_admin() or user_id = auth.uid() or public.teaches(course_code));
create policy enroll_delete on public.enrollments for delete to authenticated using (public.is_admin());

create policy lessons_read on public.lessons for select to authenticated
  using (public.is_admin() or public.teaches(course_code) or is_preview or public.enrolled(course_code));
create policy lessons_preview_anon on public.lessons for select to anon using (is_preview);
create policy lessons_write on public.lessons for insert to authenticated with check (public.is_admin() or public.teaches(course_code));
create policy lessons_update on public.lessons for update to authenticated
  using (public.is_admin() or public.teaches(course_code)) with check (public.is_admin() or public.teaches(course_code));
create policy lessons_delete on public.lessons for delete to authenticated using (public.is_admin() or public.teaches(course_code));

create policy quiz_keys_staff on public.quiz_keys for all to authenticated
  using (public.is_admin() or exists (select 1 from lessons l where l.id = quiz_keys.id and public.teaches(l.course_code)))
  with check (public.is_admin() or exists (select 1 from lessons l where l.id = quiz_keys.id and public.teaches(l.course_code)));

create policy attempts_read on public.quiz_attempts for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.teaches(course_code));

create policy progress_read on public.lesson_progress for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.teaches(course_code));
create policy progress_insert on public.lesson_progress for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from lessons l where l.id = lesson_id and l.course_code = lesson_progress.course_code
              and (l.is_preview or public.enrolled(l.course_code))));

create policy attendance_read on public.attendance for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or exists (select 1 from sessions s where s.id = session_id and s.trainer_id = auth.uid()));
create policy attendance_insert on public.attendance for insert to authenticated
  with check (user_id = auth.uid() and public.can_join_session(session_id));
create policy attendance_update on public.attendance for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy msgs_read on public.class_messages for select to authenticated using (public.can_join_session(session_id));
create policy msgs_insert on public.class_messages for insert to authenticated
  with check (user_id = auth.uid() and public.can_join_session(session_id));
create policy msgs_admin_delete on public.class_messages for delete to authenticated using (public.is_admin());

create policy certs_read on public.certificates for select to authenticated
  using (user_id = auth.uid() or public.is_admin() or public.teaches(course_code));
create policy certs_insert on public.certificates for insert to authenticated
  with check (public.is_admin() or public.teaches(course_code)
              or (user_id = auth.uid() and public.course_complete(auth.uid(), course_code)
                  and exists (select 1 from courses c where c.code = course_code and c.mode = 'self')));
create policy certs_delete on public.certificates for delete to authenticated using (public.is_admin());

create policy leads_insert on public.leads for insert to anon, authenticated with check (true);
create policy leads_admin_r on public.leads for select to authenticated using (public.is_admin());
create policy leads_admin_u on public.leads for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy leads_admin_d on public.leads for delete to authenticated using (public.is_admin());

create policy views_insert on public.page_views for insert to anon, authenticated with check (true);
create policy views_admin_r on public.page_views for select to authenticated using (public.is_admin());
create policy views_admin_d on public.page_views for delete to authenticated using (public.is_admin());

-- =====================================================================
-- دوال تستدعيها الواجهة
-- =====================================================================

-- مدة بقاء الزائر في الصفحة (تُرسل مرة واحدة عند المغادرة)
create or replace function public.track_end(p_id uuid, p_seconds int) returns void
language sql security definer set search_path = public as $$
  update page_views set seconds = greatest(0, least(3600, p_seconds))
  where id = p_id and seconds = 0 and created_at > now() - interval '3 hours';
$$;

-- ملخص إحصاءات الزوار للوحة التحكم (للمدير فقط)
create or replace function public.analytics_summary(p_days int default 30) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare since timestamptz := now() - make_interval(days => greatest(1, least(p_days, 365))); res jsonb;
begin
  if not public.is_admin() then raise exception 'غير مصرح'; end if;
  with v as (select * from page_views where created_at >= since),
  top as (select 'pages' g, path k, count(*) n from v group by path
          union all select 'sources', source, count(*) from v group by source
          union all select 'devices', device, count(*) from v group by device
          union all select 'countries', country, count(*) from v group by country
          union all select 'browsers', browser, count(*) from v group by browser
          union all select 'campaigns', campaign, count(*) from v where campaign <> '' group by campaign),
  days as (select to_char(d, 'YYYY-MM-DD') d,
                  (select count(*) from v where (v.created_at at time zone 'Asia/Riyadh')::date = d::date) n
           from generate_series((now() at time zone 'Asia/Riyadh')::date - (greatest(1, least(p_days, 365)) - 1),
                                (now() at time zone 'Asia/Riyadh')::date, interval '1 day') d)
  select jsonb_build_object(
    'views', (select count(*) from v),
    'visitors', (select count(distinct vid) from v),
    'sessions', (select count(distinct sid) from v),
    'avg_seconds', coalesce((select round(avg(seconds)) from v where seconds > 0), 0),
    'by_day', (select coalesce(jsonb_agg(jsonb_build_object('d', d, 'n', n) order by d), '[]') from days),
    'pages', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]') from (select * from top where g = 'pages' order by n desc limit 12) x),
    'sources', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]') from (select * from top where g = 'sources' order by n desc limit 10) x),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]') from (select * from top where g = 'devices' order by n desc) x),
    'countries', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]') from (select * from top where g = 'countries' order by n desc limit 10) x),
    'browsers', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]') from (select * from top where g = 'browsers' order by n desc limit 6) x),
    'campaigns', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc), '[]') from (select * from top where g = 'campaigns' order by n desc limit 8) x)
  ) into res;
  return res;
end $$;

-- تصحيح الاختبار في الخادم: المتدرب لا يرى مفتاح الإجابة قبل التسليم
create or replace function public.submit_quiz(p_lesson uuid, p_answers jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l lessons; k jsonb; total int; score int := 0; i int;
begin
  select * into l from lessons where id = p_lesson and kind = 'quiz';
  if l.id is null then raise exception 'الاختبار غير موجود'; end if;
  if not (l.is_preview or public.enrolled(l.course_code) or public.is_admin() or public.teaches(l.course_code)) then
    raise exception 'غير مصرح'; end if;
  if (select count(*) from quiz_attempts where user_id = auth.uid() and lesson_id = p_lesson and created_at > now() - interval '1 minute') >= 3 then
    raise exception 'محاولات كثيرة، انتظر دقيقة'; end if;
  select answers into k from quiz_keys where id = p_lesson;
  k := coalesce(k, '[]'::jsonb);
  total := jsonb_array_length(coalesce(l.body::jsonb, '[]'::jsonb));
  for i in 0 .. total - 1 loop
    if (p_answers->>i) is not null and (k->>i) is not null and (p_answers->>i)::int = (k->>i)::int then score := score + 1; end if;
  end loop;
  insert into quiz_attempts(user_id, lesson_id, course_code, score, total, answers)
  values (auth.uid(), p_lesson, l.course_code, score, total, coalesce(p_answers, '[]'::jsonb));
  return jsonb_build_object('score', score, 'total', total, 'key', k);
end $$;

-- التحقق العام من الشهادة برمزها (لا يكشف غير الاسم والدورة والتاريخ)
create or replace function public.verify_certificate(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('code', code, 'full_name', full_name, 'course_code', course_code,
                            'course_title', course_title, 'issued_at', issued_at)
  from certificates where code = upper(trim(p_code)) limit 1;
$$;

revoke all on function public.analytics_summary(int) from public, anon;
revoke all on function public.submit_quiz(uuid, jsonb) from public, anon;
grant execute on function public.analytics_summary(int) to authenticated;
grant execute on function public.submit_quiz(uuid, jsonb) to authenticated;
grant execute on function public.track_end(uuid, int) to anon, authenticated;
grant execute on function public.verify_certificate(text) to anon, authenticated;

-- =====================================================================
-- ملفات الدروس (فيديو، PDF، صور) في التخزين
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('course-media', 'course-media', true, 52428800)
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit;

drop policy if exists "awan media read" on storage.objects;
drop policy if exists "awan media write" on storage.objects;
drop policy if exists "awan media delete" on storage.objects;
create policy "awan media read" on storage.objects for select to anon, authenticated using (bucket_id = 'course-media');
-- المسار: <رمز الدورة>/<اسم الملف>
create policy "awan media write" on storage.objects for insert to authenticated
  with check (bucket_id = 'course-media' and (public.is_admin() or public.teaches(upper(split_part(name, '/', 1)))));
create policy "awan media delete" on storage.objects for delete to authenticated
  using (bucket_id = 'course-media' and (public.is_admin() or public.teaches(upper(split_part(name, '/', 1)))));

-- =====================================================================
-- الفصل المباشر: قنوات Realtime خاصة لكل جلسة (live:<session id>)
-- =====================================================================
drop policy if exists "awan live read" on realtime.messages;
drop policy if exists "awan live write" on realtime.messages;
create policy "awan live read" on realtime.messages for select to authenticated
  using (realtime.topic() like 'live:%'
         and public.can_join_session(public.try_uuid(substring(realtime.topic() from 6))));
create policy "awan live write" on realtime.messages for insert to authenticated
  with check (realtime.topic() like 'live:%'
              and public.can_join_session(public.try_uuid(substring(realtime.topic() from 6))));

-- ===== تقوية الصلاحيات (طُبّقت على المشروع demouksfoxvbvtknorll في 15 ديسمبر) =====
alter function public.try_uuid(text) set search_path = public;
alter function public.guard_view() set search_path = public;
alter function public.touch_course() set search_path = public;
alter function public.guard_certificate() set search_path = public, extensions;
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
-- دوال المشغّلات لا يستدعيها أحد مباشرة
revoke all on function public.guard_certificate() from public, anon, authenticated;
revoke all on function public.guard_enrollment() from public, anon, authenticated;
revoke all on function public.guard_lead() from public, anon, authenticated;
revoke all on function public.guard_profile() from public, anon, authenticated;
revoke all on function public.guard_session() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
-- دوال مساعدة للمسجلين فقط
revoke all on function public.can_join_session(uuid) from public, anon;
revoke all on function public.course_complete(uuid, text) from public, anon;
revoke all on function public.enrolled(text) from public, anon;
revoke all on function public.teaches_user(uuid) from public, anon;
grant execute on function public.can_join_session(uuid) to authenticated;
grant execute on function public.course_complete(uuid, text) to authenticated;
grant execute on function public.enrolled(text) to authenticated;
grant execute on function public.teaches_user(uuid) to authenticated;

-- 15 ديسمبر: الزائر يقرأ الجلسات القادمة، وسياستها تستدعي enrolled
grant execute on function public.enrolled(text) to anon;
