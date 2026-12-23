-- =====================================================================
-- منصة أوان: الأدوار والصلاحيات وسجل التدقيق والترقيم والإشعارات
-- إضافة فقط: لا يحذف أي جدول أو بيانات موجودة
-- =====================================================================

-- ---------- الأدوار التسعة ----------
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in (
  'admin','training_manager','coordinator','accountant','trainer','trainee',
  'client_manager','client_coordinator','hr_manager'));
alter table public.profiles add column if not exists client_id uuid;
alter table public.profiles add column if not exists title text not null default '';

-- ---------- دوال الدور ----------
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and active;
$$;
create or replace function public.has_role(variadic p_roles text[]) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role from profiles where id = auth.uid() and active) = any(p_roles), false);
$$;
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_role('admin','training_manager','coordinator','accountant','hr_manager');
$$;
create or replace function public.my_client_id() returns uuid
language sql stable security definer set search_path = public as $$
  select client_id from profiles where id = auth.uid() and active;
$$;

-- ---------- مصفوفة الصلاحيات ----------
create table if not exists public.permissions (
  role text not null,
  module text not null,
  can_view boolean not null default false,
  can_create boolean not null default false,
  can_update boolean not null default false,
  can_delete boolean not null default false,
  can_approve boolean not null default false,
  can_export boolean not null default false,
  primary key (role, module)
);

create or replace function public.has_perm(p_module text, p_action text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((
    select case p_action
      when 'view' then p.can_view when 'create' then p.can_create when 'update' then p.can_update
      when 'delete' then p.can_delete when 'approve' then p.can_approve when 'export' then p.can_export else false end
    from permissions p join profiles u on u.role = p.role
    where u.id = auth.uid() and u.active and p.module = p_module), false)
  or public.is_admin();
$$;

-- الصلاحيات الافتراضية: V C U D A E
do $$
declare
  m jsonb := '{
    "training_manager": {"opportunities":"VCUDAE","projects":"VCUDAE","programs":"VCUDAE","cohorts":"VCUDAE","nominations":"VCUDAE","attendance":"VCUE","assessments":"VCUDAE","reports":"VAE","finance":"VE","accreditations":"VCUDAE","hr_forms":"VC"},
    "coordinator":      {"projects":"V","programs":"V","cohorts":"VCU","nominations":"VCUA","attendance":"VCUE","assessments":"VCUE","reports":"VCUE","hr_forms":"VC"},
    "accountant":       {"projects":"V","finance":"VCUDAE","accounting":"VCUDAE","reports":"VE","hr_forms":"VC"},
    "hr_manager":       {"hr":"VCUDAE","hr_forms":"VCUDAE","reports":"VE"},
    "trainer":          {"cohorts":"V","attendance":"VC","assessments":"VCU"},
    "trainee":          {"attendance":"C"},
    "client_manager":   {"projects":"VA","nominations":"VA","finance":"V","reports":"V","accreditations":"V"},
    "client_coordinator": {"projects":"V","nominations":"VCU"}
  }';
  r text; mo text; a text;
begin
  for r in select jsonb_object_keys(m) loop
    for mo, a in select key, value #>> '{}' from jsonb_each(m->r) loop
      insert into public.permissions(role, module, can_view, can_create, can_update, can_delete, can_approve, can_export)
      values (r, mo, a like '%V%', a like '%C%', a like '%U%', a like '%D%', a like '%A%', a like '%E%')
      on conflict (role, module) do nothing;
    end loop;
  end loop;
end $$;

-- ---------- سجل التدقيق (لا يُعدَّل) ----------
create table if not exists public.audit_log (
  id bigserial primary key,
  table_name text not null,
  row_id text,
  action text not null,
  old_data jsonb,
  new_data jsonb,
  user_id uuid default auth.uid(),
  at timestamptz not null default now()
);
create index if not exists audit_log_at_idx on public.audit_log(at desc);
create index if not exists audit_log_table_idx on public.audit_log(table_name, row_id);

create or replace function public.audit_trigger() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into audit_log(table_name, row_id, action, old_data, new_data)
  values (tg_table_name,
          coalesce((case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'id',
                   (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end)->>'code'),
          tg_op,
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
revoke all on function public.audit_trigger() from public, anon, authenticated;

create or replace function public.touch_updated() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;
revoke all on function public.touch_updated() from public, anon, authenticated;

-- ---------- ترقيم المستندات INV-2026-0001 ----------
create table if not exists public.counters (
  prefix text not null,
  year int not null,
  n int not null default 0,
  primary key (prefix, year)
);
create or replace function public.next_number(p_prefix text) returns text
language plpgsql security definer set search_path = public as $$
declare y int := extract(year from now() at time zone 'Asia/Riyadh'); v int;
begin
  insert into counters(prefix, year, n) values (p_prefix, y, 1)
  on conflict (prefix, year) do update set n = counters.n + 1 returning n into v;
  return p_prefix || '-' || y || '-' || lpad(v::text, 4, '0');
end $$;
revoke all on function public.next_number(text) from public, anon;
grant execute on function public.next_number(text) to authenticated;

-- ---------- الإشعارات ----------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null default '',
  link text not null default '',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications(user_id, created_at desc);

create or replace function public.notify(p_user uuid, p_title text, p_body text default '', p_link text default '') returns void
language sql security definer set search_path = public as $$
  insert into notifications(user_id, title, body, link) select p_user, p_title, p_body, p_link where p_user is not null;
$$;
revoke all on function public.notify(uuid, text, text, text) from public, anon, authenticated;

create or replace function public.notify_role(p_roles text[], p_title text, p_body text default '', p_link text default '') returns void
language sql security definer set search_path = public as $$
  insert into notifications(user_id, title, body, link)
  select id, p_title, p_body, p_link from profiles where active and role = any(p_roles);
$$;
revoke all on function public.notify_role(text[], text, text, text) from public, anon, authenticated;

-- بيانات المنشأة للمطبوعات: الشعار والختم والتوقيع والمعتمِد وصفته
insert into public.settings(key, value) values ('org', jsonb_build_object(
  'name','شركة أوان للتدريب والاستشارات المحدودة','cr','7005381517','vat','302104125400003',
  'logo','images/logo-white.png','stamp','','signature','','signatory_name','','signatory_title','المدير العام'))
on conflict (key) do nothing;
