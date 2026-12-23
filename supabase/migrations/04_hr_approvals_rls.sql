-- =====================================================================
-- الموارد البشرية، صندوق الاعتمادات، الصلاحيات على مستوى الصف، المهام المجدولة
-- =====================================================================

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null, manager_id uuid references public.profiles(id) on delete set null,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.profiles(id) on delete set null,
  full_name text not null, national_id text not null default '', phone text not null default '', email text not null default '',
  department_id uuid references public.departments(id) on delete set null,
  job_title text not null default '', hire_date date,
  basic_salary numeric(12,2) not null default 0, housing numeric(12,2) not null default 0, transport numeric(12,2) not null default 0,
  iban text not null default '',
  status text not null default 'active' check (status in ('active','on_leave','terminated')),
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);

create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees(id) on delete cascade,
  kind text not null default 'annual' check (kind in ('annual','sick','unpaid','emergency','other')),
  from_date date not null, to_date date not null, check (to_date >= from_date),
  days int generated always as (to_date - from_date + 1) stored,
  reason text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid, decided_at timestamptz, decision_note text not null default '',
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);

create table if not exists public.payroll_runs (
  id uuid primary key default gen_random_uuid(),
  month date not null unique,
  status text not null default 'draft' check (status in ('draft','approved','paid')),
  total numeric(14,2) not null default 0,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.payroll_runs(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  basic numeric(12,2) not null default 0, allowances numeric(12,2) not null default 0,
  bonus numeric(12,2) not null default 0, incentives numeric(12,2) not null default 0,
  deductions numeric(12,2) not null default 0, unpaid_days int not null default 0, unpaid_deduction numeric(12,2) not null default 0,
  net numeric(12,2) generated always as (basic + allowances + bonus + incentives - deductions - unpaid_deduction) stored,
  unique (run_id, employee_id)
);

-- مسير الشهر: يحسب خصم الإجازات غير المدفوعة (الراتب الشامل / 30 × الأيام) ويحتفظ بالمكافآت المدخلة
create or replace function public.generate_payroll(p_month date) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r uuid; m0 date := date_trunc('month', p_month)::date; m1 date := (date_trunc('month', p_month) + interval '1 month - 1 day')::date; n int;
begin
  if not public.has_perm('hr','create') then raise exception 'لا تملك صلاحية الرواتب'; end if;
  insert into payroll_runs(month) values (m0) on conflict (month) do nothing;
  select id into r from payroll_runs where month = m0;
  if (select status from payroll_runs where id = r) <> 'draft' then raise exception 'مسير هذا الشهر معتمد ولا يعاد توليده'; end if;
  insert into payroll_items(run_id, employee_id, basic, allowances, unpaid_days, unpaid_deduction)
  select r, e.id, e.basic_salary, e.housing + e.transport, coalesce(u.d, 0),
         round((e.basic_salary + e.housing + e.transport) / 30.0 * coalesce(u.d, 0), 2)
  from employees e
  left join lateral (select sum(least(l.to_date, m1) - greatest(l.from_date, m0) + 1) d from leave_requests l
                     where l.employee_id = e.id and l.kind = 'unpaid' and l.status = 'approved'
                       and l.from_date <= m1 and l.to_date >= m0 and l.deleted_at is null) u on true
  where e.status <> 'terminated' and e.deleted_at is null
  on conflict (run_id, employee_id) do update set basic = excluded.basic, allowances = excluded.allowances,
    unpaid_days = excluded.unpaid_days, unpaid_deduction = excluded.unpaid_deduction;
  update payroll_runs set total = (select coalesce(sum(net), 0) from payroll_items where run_id = r) where id = r;
  get diagnostics n = row_count;
  return jsonb_build_object('run_id', r, 'total', (select total from payroll_runs where id = r));
end $$;

create or replace function public.pay_payroll(p_run uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t numeric; m date;
begin
  if not public.has_perm('hr','approve') then raise exception 'لا تملك صلاحية اعتماد الرواتب'; end if;
  update payroll_runs set total = (select coalesce(sum(net), 0) from payroll_items where run_id = p_run) where id = p_run returning total, month into t, m;
  if (select status from payroll_runs where id = p_run) = 'paid' then raise exception 'المسير مصروف مسبقا'; end if;
  update payroll_runs set status = 'paid' where id = p_run;
  if t > 0 then
    perform public.post_entry(m, 'رواتب شهر ' || to_char(m, 'YYYY-MM'), 'payroll', p_run,
      jsonb_build_array(jsonb_build_object('a','5300','d',t), jsonb_build_object('a','1110','c',t)));
  end if;
end $$;

-- النماذج والمراسلات (15 نموذجا تُعرّف في الواجهة، وحقولها في data)
create table if not exists public.hr_requests (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid references public.employees(id) on delete cascade,
  form_type text not null,
  data jsonb not null default '{}'::jsonb,
  number text unique,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid, decided_at timestamptz, decision_note text not null default '',
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
drop trigger if exists hr_requests_number on public.hr_requests;
create trigger hr_requests_number before insert on public.hr_requests for each row execute function public.set_doc_number('HR');

create or replace function public.my_employee_id() returns uuid
language sql stable security definer set search_path = public as $$
  select id from employees where user_id = auth.uid() and deleted_at is null;
$$;

-- ---------- صندوق الاعتمادات: قرار موحد ----------
create table if not exists public.approvals (
  id uuid primary key default gen_random_uuid(),
  item_table text not null, item_id uuid not null,
  decision text not null check (decision in ('approved','rejected')),
  note text not null default '',
  decided_by uuid default auth.uid(), decided_at timestamptz not null default now()
);
create index if not exists approvals_item_idx on public.approvals(item_table, item_id);

create or replace function public.decide(p_table text, p_id uuid, p_decision text, p_note text default '') returns void
language plpgsql security definer set search_path = public as $$
declare mod text; owner uuid; lbl text; n int;
begin
  if p_decision not in ('approved','rejected') then raise exception 'قرار غير صالح'; end if;
  mod := case p_table when 'expense_requests' then 'finance' when 'trainer_dues' then 'finance'
    when 'leave_requests' then 'hr' when 'hr_requests' then 'hr_forms' when 'nominations' then 'nominations'
    when 'course_reports' then 'reports' when 'projects' then 'projects' when 'owner_requests' then 'projects' else null end;
  if mod is null then raise exception 'جدول غير مدعوم'; end if;
  if not public.has_perm(mod, 'approve') then raise exception 'لا تملك صلاحية الاعتماد'; end if;
  if p_table = 'projects' then
    update projects set status = case when p_decision = 'approved' then 'approved' else 'draft' end, approved_by = auth.uid(), approved_at = now()
    where id = p_id and status = 'draft' returning created_by, 'مشروع ' || title into owner, lbl;
    get diagnostics n = row_count;
  elsif p_table = 'course_reports' then
    update course_reports set status = p_decision, approved_by = auth.uid(), approved_at = now() where id = p_id and status = 'pending' returning created_by, 'تقرير دورة' into owner, lbl;
    get diagnostics n = row_count;
  elsif p_table = 'nominations' then
    if public.my_role() in ('client_manager') and (select client_id from nominations where id = p_id) is distinct from public.my_client_id() then raise exception 'ترشيح جهة أخرى'; end if;
    update nominations set status = p_decision, review_note = p_note, reviewed_by = auth.uid(), reviewed_at = now() where id = p_id and status = 'pending' returning created_by, 'ترشيح ' || full_name into owner, lbl;
    get diagnostics n = row_count;
  else
    execute format('update public.%I set status = $1, decided_by = auth.uid(), decided_at = now(), decision_note = $2 where id = $3 and status = ''pending'' returning created_by', p_table)
      using p_decision, p_note, p_id into owner;
    get diagnostics n = row_count;
    lbl := case p_table when 'expense_requests' then 'طلب مصروف' when 'trainer_dues' then 'مستحقات مدرب' when 'leave_requests' then 'طلب إجازة' when 'hr_requests' then 'نموذج موارد بشرية' else 'طلب مالك' end;
  end if;
  if coalesce(n, 0) = 0 then raise exception 'الطلب غير موجود أو تم البت فيه'; end if;
  insert into approvals(item_table, item_id, decision, note) values (p_table, p_id, p_decision, p_note);
  perform public.notify(owner, lbl || (case when p_decision = 'approved' then ' اعتُمد' else ' رُفض' end), p_note, '');
end $$;

-- ترسية الفرصة: تنشئ المشروع وتعيد رقمه
create or replace function public.award_opportunity(p_id uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare o record; pid uuid;
begin
  if not public.has_perm('opportunities','update') then raise exception 'لا تملك صلاحية الترسية'; end if;
  select * into o from opportunities where id = p_id for update;
  if o.project_id is not null then return o.project_id; end if;
  insert into projects(client_id, opportunity_id, title, budget, manager_id) values (o.client_id, o.id, o.title, o.value, o.prep_owner_id) returning id into pid;
  update opportunities set stage = 'won', project_id = pid where id = p_id;
  perform public.notify_role(array['admin','training_manager'], 'ترسية: ' || o.title, 'أُنشئ مشروع جديد من الفرصة', 'admin.html#projects/' || pid);
  return pid;
end $$;

-- إشعار المعتمدين بكل طلب جديد
create or replace function public.notify_new_request() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.notify_role(case tg_table_name
      when 'leave_requests' then array['hr_manager','admin'] when 'hr_requests' then array['hr_manager','admin']
      when 'expense_requests' then array['accountant','admin'] when 'trainer_dues' then array['accountant','admin']
      when 'nominations' then array['coordinator','training_manager'] else array['admin'] end,
    'طلب جديد بانتظار الاعتماد', tg_table_name, 'admin.html#approvals');
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['leave_requests','hr_requests','expense_requests','trainer_dues','nominations'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_notify', t);
    execute format('create trigger %I after insert on public.%I for each row execute function public.notify_new_request()', t || '_notify', t);
  end loop;
end $$;

-- =====================================================================
-- الصلاحيات على مستوى الصف (RLS)
-- =====================================================================
do $$
declare
  spec text[][] := array[
    ['clients','opportunities'], ['opportunities','opportunities'], ['projects','projects'], ['milestones','projects'],
    ['project_tasks','projects'], ['risks','projects'], ['owner_requests','projects'], ['halls','cohorts'],
    ['session_days','cohorts'], ['trainer_profiles','programs'], ['nominations','nominations'], ['question_bank','assessments'],
    ['assessments','assessments'], ['course_reports','reports'], ['accreditations','accreditations'],
    ['cost_scenarios','finance'], ['quotes','finance'], ['invoices','finance'], ['payments','finance'],
    ['expense_requests','finance'], ['trainer_dues','finance'],
    ['accounts','accounting'], ['journal_entries','accounting'], ['journal_lines','accounting'], ['zakat_calculations','accounting'],
    ['departments','hr'], ['employees','hr'], ['leave_requests','hr'], ['payroll_runs','hr'], ['payroll_items','hr'], ['hr_requests','hr_forms'],
    ['permissions','admin'], ['approvals','admin'], ['counters','admin']];
  i int; t text; mo text;
begin
  for i in 1 .. array_length(spec, 1) loop
    t := spec[i][1]; mo := spec[i][2];
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_v', t);
    execute format('drop policy if exists %I on public.%I', t || '_c', t);
    execute format('drop policy if exists %I on public.%I', t || '_u', t);
    execute format('drop policy if exists %I on public.%I', t || '_d', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_perm(%L, ''view'')))', t || '_v', t, mo);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.has_perm(%L, ''create'')))', t || '_c', t, mo);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.has_perm(%L, ''update''))) with check ((select public.has_perm(%L, ''update'')))', t || '_u', t, mo, mo);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.has_perm(%L, ''delete'')))', t || '_d', t, mo);
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'updated_at') then
      execute format('drop trigger if exists %I on public.%I', t || '_touch', t);
      execute format('create trigger %I before update on public.%I for each row execute function public.touch_updated()', t || '_touch', t);
    end if;
    if t not in ('journal_lines','counters','approvals','permissions') then
      execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
      execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_trigger()', t || '_audit', t);
    end if;
  end loop;
end $$;

-- تقييد العرض لمن هم خارج الإدارة: نسخة أدق تُضاف للأدوار الخارجية
-- الجهة المالكة: مشاريع جهتها فقط (تستبدل سياسة العرض العامة للجهات الخارجية)
drop policy if exists projects_v on public.projects;
create policy projects_v on public.projects for select to authenticated using (
  (select public.is_staff()) and (select public.has_perm('projects','view'))
  or (client_id = (select public.my_client_id()) and (select public.has_perm('projects','view'))));
drop policy if exists invoices_v on public.invoices;
create policy invoices_v on public.invoices for select to authenticated using (
  (select public.is_staff()) and (select public.has_perm('finance','view'))
  or ((select public.my_role()) = 'client_manager' and client_id = (select public.my_client_id())));
drop policy if exists nominations_v on public.nominations;
create policy nominations_v on public.nominations for select to authenticated using (
  (select public.is_staff()) and (select public.has_perm('nominations','view'))
  or (client_id = (select public.my_client_id()) and (select public.has_perm('nominations','view'))));
drop policy if exists nominations_c on public.nominations;
create policy nominations_c on public.nominations for insert to authenticated with check (
  (select public.is_staff()) and (select public.has_perm('nominations','create'))
  or (client_id = (select public.my_client_id()) and (select public.has_perm('nominations','create'))));
drop policy if exists nominations_u on public.nominations;
create policy nominations_u on public.nominations for update to authenticated using (
  (select public.is_staff()) and (select public.has_perm('nominations','update'))
  or (client_id = (select public.my_client_id()) and status = 'pending' and (select public.has_perm('nominations','update'))))
  with check ((select public.is_staff()) or client_id = (select public.my_client_id()));
-- المدرب: مستحقاته وأيام دفعاته
drop policy if exists trainer_dues_own on public.trainer_dues;
create policy trainer_dues_own on public.trainer_dues for select to authenticated using (trainer_id = (select auth.uid()));
drop policy if exists session_days_own on public.session_days;
create policy session_days_own on public.session_days for select to authenticated using (trainer_id = (select auth.uid()) or session_id in (select session_id from public.enrollments where user_id = (select auth.uid())));
drop policy if exists assessments_trainee on public.assessments;
create policy assessments_trainee on public.assessments for select to authenticated using (session_id in (select session_id from public.enrollments where user_id = (select auth.uid())) or session_id in (select id from public.sessions where trainer_id = (select auth.uid())));
-- المتدرب: محاولاته وتقييماته
alter table public.assessment_attempts enable row level security;
drop policy if exists attempts2_read on public.assessment_attempts;
create policy attempts2_read on public.assessment_attempts for select to authenticated using (user_id = (select auth.uid()) or (select public.has_perm('assessments','view')));
alter table public.evaluations enable row level security;
drop policy if exists evals_read on public.evaluations;
drop policy if exists evals_insert on public.evaluations;
drop policy if exists evals_read on public.evaluations;
create policy evals_read on public.evaluations for select to authenticated using (user_id = (select auth.uid()) or (select public.has_perm('reports','view')));
drop policy if exists evals_insert on public.evaluations;
create policy evals_insert on public.evaluations for insert to authenticated with check (user_id = (select auth.uid()) and session_id in (select session_id from public.enrollments where user_id = (select auth.uid())));
-- الموظف: يرى ملفه ويقدم إجازاته ونماذجه
drop policy if exists employees_self on public.employees;
create policy employees_self on public.employees for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists leave_self_v on public.leave_requests;
create policy leave_self_v on public.leave_requests for select to authenticated using (employee_id = (select public.my_employee_id()));
drop policy if exists leave_self_c on public.leave_requests;
create policy leave_self_c on public.leave_requests for insert to authenticated with check (employee_id = (select public.my_employee_id()) and status = 'pending');
drop policy if exists hr_self_v on public.hr_requests;
create policy hr_self_v on public.hr_requests for select to authenticated using (employee_id = (select public.my_employee_id()));
drop policy if exists hr_self_c on public.hr_requests;
create policy hr_self_c on public.hr_requests for insert to authenticated with check (employee_id = (select public.my_employee_id()) and status = 'pending');
-- أسرار الحضور لا تُقرأ إلا عبر الدوال
alter table public.session_secrets enable row level security;
-- سجل التدقيق: قراءة لمسؤول النظام فقط، ولا تعديل لأحد
alter table public.audit_log enable row level security;
drop policy if exists audit_read on public.audit_log;
create policy audit_read on public.audit_log for select to authenticated using ((select public.is_admin()));
revoke insert, update, delete on public.audit_log from anon, authenticated;
-- الإشعارات: صاحبها فقط
alter table public.notifications enable row level security;
drop policy if exists notif_read on public.notifications;
drop policy if exists notif_update on public.notifications;
drop policy if exists notif_read on public.notifications;
create policy notif_read on public.notifications for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists notif_update on public.notifications;
create policy notif_update on public.notifications for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
-- الصلاحيات: كل مستخدم يقرأ صلاحيات دوره لبناء القائمة
drop policy if exists permissions_own on public.permissions;
create policy permissions_own on public.permissions for select to authenticated using (role = (select public.my_role()));

-- تدقيق الجداول القديمة الحساسة
do $$ declare t text; begin
  foreach t in array array['enrollments','certificates','sessions','courses','profiles'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.audit_trigger()', t || '_audit', t);
  end loop;
end $$;

-- الإشعارات لحظيا
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when others then null; end $$;

-- الدوال: للمسجلين فقط
do $$ declare f text; begin
  foreach f in array array['my_role()','has_role(text[])','is_staff()','my_client_id()','has_perm(text,text)','my_employee_id()',
    'schedule_conflicts(uuid,uuid,timestamptz,timestamptz,uuid)','generate_session_days(uuid,date,int,time,time)','suggest_trainers(text,timestamptz,timestamptz)',
    'qr_token(uuid)','start_assessment(uuid)','submit_assessment(uuid,jsonb)','cohort_stats(uuid)','manual_entry(date,text,jsonb)',
    'trial_balance(date,date)','financial_statements(date,date)','account_statement(text,date,date)','project_financials(uuid)',
    'calc_zakat(date,boolean)','generate_payroll(date)','pay_payroll(uuid)','decide(text,uuid,text,text)','award_opportunity(uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
  foreach f in array array['auto_post_invoice()','auto_post_invoice_after()','auto_post_payment()','auto_post_expense()','auto_post_trainer_due()','set_doc_number()','notify_new_request()'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
end $$;

-- الأدوار الإدارية الجديدة تعمل على الجداول القديمة حسب صلاحياتها
drop policy if exists profiles_staff_read on public.profiles;
create policy profiles_staff_read on public.profiles for select to authenticated using ((select public.is_staff()));
drop policy if exists sessions_perm_i on public.sessions;
create policy sessions_perm_i on public.sessions for insert to authenticated with check ((select public.has_perm('cohorts','create')));
drop policy if exists sessions_perm_u on public.sessions;
create policy sessions_perm_u on public.sessions for update to authenticated using ((select public.has_perm('cohorts','update'))) with check ((select public.has_perm('cohorts','update')));
drop policy if exists courses_perm_u on public.courses;
create policy courses_perm_u on public.courses for update to authenticated using ((select public.has_perm('programs','update'))) with check ((select public.has_perm('programs','update')));
drop policy if exists courses_perm_i on public.courses;
create policy courses_perm_i on public.courses for insert to authenticated with check ((select public.has_perm('programs','create')));
drop policy if exists enroll_staff_r on public.enrollments;
create policy enroll_staff_r on public.enrollments for select to authenticated using ((select public.has_perm('cohorts','view')) and (select public.is_staff()));
drop policy if exists enroll_staff_i on public.enrollments;
create policy enroll_staff_i on public.enrollments for insert to authenticated with check ((select public.has_perm('nominations','approve')) and (select public.is_staff()));
drop policy if exists attendance_staff_r on public.attendance;
create policy attendance_staff_r on public.attendance for select to authenticated using ((select public.has_perm('attendance','view')) and (select public.is_staff()));
revoke execute on function public.next_number(text) from authenticated;
