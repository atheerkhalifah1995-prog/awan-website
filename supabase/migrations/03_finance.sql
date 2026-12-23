-- =====================================================================
-- المالية والنظام المحاسبي والزكاة
-- =====================================================================

create table if not exists public.cost_scenarios (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  title text not null,
  inputs jsonb not null default '{}'::jsonb,
  result jsonb not null default '{}'::jsonb,
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);

create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  number text unique,
  client_id uuid references public.clients(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  title text not null,
  subtotal numeric(14,2) not null default 0, vat_rate numeric(5,2) not null default 15,
  vat numeric(14,2) generated always as (round(subtotal * vat_rate / 100, 2)) stored,
  total numeric(14,2) generated always as (subtotal + round(subtotal * vat_rate / 100, 2)) stored,
  status text not null default 'draft' check (status in ('draft','sent','accepted','rejected')),
  valid_until date, notes text not null default '',
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  number text unique,
  client_id uuid references public.clients(id) on delete set null,
  project_id uuid references public.projects(id) on delete set null,
  quote_id uuid references public.quotes(id) on delete set null,
  issue_date date not null default (now() at time zone 'Asia/Riyadh')::date,
  due_date date,
  subtotal numeric(14,2) not null default 0, vat_rate numeric(5,2) not null default 15,
  vat numeric(14,2) generated always as (round(subtotal * vat_rate / 100, 2)) stored,
  total numeric(14,2) generated always as (subtotal + round(subtotal * vat_rate / 100, 2)) stored,
  paid_amount numeric(14,2) not null default 0,
  status text not null default 'draft' check (status in ('draft','issued','partial','paid','cancelled')),
  notes text not null default '',
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists invoices_client_idx on public.invoices(client_id);
create index if not exists invoices_project_idx on public.invoices(project_id);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  paid_on date not null default (now() at time zone 'Asia/Riyadh')::date,
  method text not null default 'transfer' check (method in ('transfer','cash','card','cheque')),
  ref text not null default '',
  created_by uuid default auth.uid(), created_at timestamptz not null default now()
);

create table if not exists public.expense_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete set null,
  title text not null, category text not null default 'general',
  amount numeric(14,2) not null check (amount > 0),
  status text not null default 'pending' check (status in ('pending','approved','rejected','paid')),
  decided_by uuid, decided_at timestamptz, decision_note text not null default '',
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);

create table if not exists public.trainer_dues (
  id uuid primary key default gen_random_uuid(),
  trainer_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid references public.sessions(id) on delete set null,
  days int not null default 1 check (days > 0),
  day_rate numeric(10,2) not null default 0,
  amount numeric(14,2) generated always as (days * day_rate) stored,
  status text not null default 'pending' check (status in ('pending','approved','rejected','paid')),
  decided_by uuid, decided_at timestamptz, decision_note text not null default '',
  created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz
);
create index if not exists tdues_trainer_idx on public.trainer_dues(trainer_id);

-- ---------- دليل الحسابات ----------
create table if not exists public.accounts (
  code text primary key,
  name text not null,
  type text not null check (type in ('asset','liability','equity','revenue','expense')),
  parent_code text references public.accounts(code) on delete restrict,
  current boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.accounts(code, name, type, parent_code, current) values
 ('1000','الأصول','asset',null,true),
 ('1100','الأصول المتداولة','asset','1000',true),
 ('1110','النقدية والبنوك','asset','1100',true),
 ('1120','ذمم العملاء','asset','1100',true),
 ('1130','ضريبة القيمة المضافة المدخلات','asset','1100',true),
 ('1200','الأصول الثابتة','asset','1000',false),
 ('1210','أثاث وأجهزة','asset','1200',false),
 ('2000','الخصوم','liability',null,true),
 ('2100','الخصوم المتداولة','liability','2000',true),
 ('2110','ضريبة القيمة المضافة المستحقة','liability','2100',true),
 ('2120','مستحقات المدربين','liability','2100',true),
 ('2130','رواتب مستحقة','liability','2100',true),
 ('2140','زكاة مستحقة','liability','2100',true),
 ('3000','حقوق الملكية','equity',null,false),
 ('3100','رأس المال','equity','3000',false),
 ('3200','الأرباح المبقاة','equity','3000',false),
 ('4000','الإيرادات','revenue',null,true),
 ('4100','إيرادات التدريب','revenue','4000',true),
 ('4200','إيرادات الاستشارات','revenue','4000',true),
 ('5000','المصروفات','expense',null,true),
 ('5100','مصروفات تشغيلية','expense','5000',true),
 ('5200','أتعاب المدربين','expense','5000',true),
 ('5300','الرواتب والأجور','expense','5000',true),
 ('5400','الزكاة','expense','5000',true)
on conflict (code) do nothing;

create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  number text unique,
  entry_date date not null default (now() at time zone 'Asia/Riyadh')::date,
  memo text not null default '',
  source_type text not null default 'manual',
  source_id uuid,
  created_by uuid default auth.uid(), created_at timestamptz not null default now()
);
create index if not exists je_source_idx on public.journal_entries(source_type, source_id);
create index if not exists je_date_idx on public.journal_entries(entry_date);

create table if not exists public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  entry_id uuid not null references public.journal_entries(id) on delete cascade,
  account_code text not null references public.accounts(code),
  debit numeric(14,2) not null default 0 check (debit >= 0),
  credit numeric(14,2) not null default 0 check (credit >= 0),
  project_id uuid references public.projects(id) on delete set null,
  memo text not null default '',
  check (debit = 0 or credit = 0)
);
create index if not exists jl_entry_idx on public.journal_lines(entry_id);
create index if not exists jl_account_idx on public.journal_lines(account_code);

-- قيد متوازن فقط: [{"a":"1110","d":100},{"a":"4100","c":100}]
create or replace function public.post_entry(p_date date, p_memo text, p_src text, p_src_id uuid, p_lines jsonb, p_project uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare e uuid; dsum numeric; csum numeric; l jsonb;
begin
  select coalesce(sum((x->>'d')::numeric), 0), coalesce(sum((x->>'c')::numeric), 0) into dsum, csum from jsonb_array_elements(p_lines) x;
  if round(dsum, 2) <> round(csum, 2) or dsum = 0 then raise exception 'القيد غير متوازن: مدين % ودائن %', dsum, csum; end if;
  insert into journal_entries(number, entry_date, memo, source_type, source_id)
  values (public.next_number('JE'), coalesce(p_date, current_date), p_memo, p_src, p_src_id) returning id into e;
  for l in select * from jsonb_array_elements(p_lines) loop
    if coalesce((l->>'d')::numeric, 0) = 0 and coalesce((l->>'c')::numeric, 0) = 0 then continue; end if;
    insert into journal_lines(entry_id, account_code, debit, credit, project_id, memo)
    values (e, l->>'a', coalesce((l->>'d')::numeric, 0), coalesce((l->>'c')::numeric, 0), coalesce((l->>'p')::uuid, p_project), coalesce(l->>'m', ''));
  end loop;
  return e;
end $$;
revoke all on function public.post_entry(date, text, text, uuid, jsonb, uuid) from public, anon, authenticated;

-- قيد يدوي من المحاسب
create or replace function public.manual_entry(p_date date, p_memo text, p_lines jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_perm('accounting','create') then raise exception 'لا تملك صلاحية القيود'; end if;
  return public.post_entry(p_date, p_memo, 'manual', null, p_lines);
end $$;

-- ---------- الترحيل الآلي ----------
create or replace function public.auto_post_invoice() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.number is null then new.number := public.next_number('INV'); end if;
  return new;
end $$;
create or replace function public.auto_post_invoice_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('issued','partial','paid') and (tg_op = 'INSERT' or old.status in ('draft')) then
    perform public.post_entry(new.issue_date, 'فاتورة ' || new.number, 'invoice', new.id,
      jsonb_build_array(jsonb_build_object('a','1120','d',new.total), jsonb_build_object('a','4100','c',new.subtotal), jsonb_build_object('a','2110','c',new.vat)), new.project_id);
  end if;
  if new.status = 'cancelled' and tg_op = 'UPDATE' and old.status in ('issued','partial') then
    perform public.post_entry(current_date, 'إلغاء فاتورة ' || new.number, 'invoice_cancel', new.id,
      jsonb_build_array(jsonb_build_object('a','4100','d',new.subtotal), jsonb_build_object('a','2110','d',new.vat), jsonb_build_object('a','1120','c',new.total)), new.project_id);
  end if;
  return new;
end $$;

create or replace function public.auto_post_payment() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv record;
begin
  select * into inv from invoices where id = new.invoice_id for update;
  if inv.status not in ('issued','partial') then raise exception 'لا يمكن تحصيل فاتورة حالتها %', inv.status; end if;
  if inv.paid_amount + new.amount > inv.total then raise exception 'المبلغ يتجاوز رصيد الفاتورة'; end if;
  perform public.post_entry(new.paid_on, 'تحصيل فاتورة ' || inv.number, 'payment', new.id,
    jsonb_build_array(jsonb_build_object('a','1110','d',new.amount), jsonb_build_object('a','1120','c',new.amount)), inv.project_id);
  update invoices set paid_amount = paid_amount + new.amount,
    status = case when paid_amount + new.amount >= total then 'paid' else 'partial' end where id = inv.id;
  return new;
end $$;

create or replace function public.auto_post_expense() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'paid' and old.status <> 'paid' then
    perform public.post_entry(current_date, 'مصروف: ' || new.title, 'expense', new.id,
      jsonb_build_array(jsonb_build_object('a','5100','d',new.amount), jsonb_build_object('a','1110','c',new.amount)), new.project_id);
  end if;
  return new;
end $$;

create or replace function public.auto_post_trainer_due() returns trigger
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  select project_id into pid from sessions where id = new.session_id;
  if new.status = 'approved' and old.status = 'pending' then
    perform public.post_entry(current_date, 'استحقاق مدرب', 'trainer_due', new.id,
      jsonb_build_array(jsonb_build_object('a','5200','d',new.amount), jsonb_build_object('a','2120','c',new.amount)), pid);
  elsif new.status = 'paid' and old.status = 'approved' then
    perform public.post_entry(current_date, 'صرف مستحقات مدرب', 'trainer_due_paid', new.id,
      jsonb_build_array(jsonb_build_object('a','2120','d',new.amount), jsonb_build_object('a','1110','c',new.amount)), pid);
  end if;
  return new;
end $$;

do $$ begin
  drop trigger if exists invoices_number on public.invoices;
  create trigger invoices_number before insert on public.invoices for each row execute function public.auto_post_invoice();
  drop trigger if exists invoices_post on public.invoices;
  create trigger invoices_post after insert or update of status on public.invoices for each row execute function public.auto_post_invoice_after();
  drop trigger if exists payments_post on public.payments;
  create trigger payments_post after insert on public.payments for each row execute function public.auto_post_payment();
  drop trigger if exists expense_post on public.expense_requests;
  create trigger expense_post after update of status on public.expense_requests for each row execute function public.auto_post_expense();
  drop trigger if exists tdues_post on public.trainer_dues;
  create trigger tdues_post after update of status on public.trainer_dues for each row execute function public.auto_post_trainer_due();
end $$;

create or replace function public.set_doc_number() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.number is null then new.number := public.next_number(tg_argv[0]); end if;
  return new;
end $$;
drop trigger if exists quotes_number on public.quotes;
create trigger quotes_number before insert on public.quotes for each row execute function public.set_doc_number('QUO');
drop trigger if exists projects_number on public.projects;
create trigger projects_number before insert on public.projects for each row execute function public.set_doc_number('PRJ');

-- ---------- التقارير المحاسبية ----------
-- ميزان المراجعة
create or replace function public.trial_balance(p_from date default null, p_to date default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(r order by r->>'code'), '[]'::jsonb) from (
    select jsonb_build_object('code', a.code, 'name', a.name, 'type', a.type,
      'debit', coalesce(sum(l.debit), 0), 'credit', coalesce(sum(l.credit), 0)) r
    from accounts a
    join journal_lines l on l.account_code = a.code
    join journal_entries e on e.id = l.entry_id
    where (p_from is null or e.entry_date >= p_from) and (p_to is null or e.entry_date <= p_to)
    group by a.code, a.name, a.type
  ) q where public.has_perm('accounting','view');
$$;

-- قائمة الدخل والمركز المالي
create or replace function public.financial_statements(p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare bal jsonb; rev numeric; exp numeric; ast numeric; lia numeric; eq numeric;
begin
  if not public.has_perm('accounting','view') then raise exception 'لا تملك صلاحية القوائم المالية'; end if;
  select coalesce(sum(credit - debit), 0) into rev from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.code = l.account_code where a.type = 'revenue' and e.entry_date between p_from and p_to;
  select coalesce(sum(debit - credit), 0) into exp from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.code = l.account_code where a.type = 'expense' and e.entry_date between p_from and p_to;
  select coalesce(sum(debit - credit), 0) into ast from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.code = l.account_code where a.type = 'asset' and e.entry_date <= p_to;
  select coalesce(sum(credit - debit), 0) into lia from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.code = l.account_code where a.type = 'liability' and e.entry_date <= p_to;
  -- حقوق الملكية تشمل صافي الربح غير المقفل حتى تاريخه
  select coalesce(sum(case when a.type = 'equity' then credit - debit when a.type = 'revenue' then credit - debit when a.type = 'expense' then -(debit - credit) else 0 end), 0)
    into eq from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.code = l.account_code where e.entry_date <= p_to;
  select coalesce(jsonb_agg(jsonb_build_object('code', a.code, 'name', a.name, 'type', a.type,
           'balance', s.b) order by a.code), '[]'::jsonb) into bal
  from accounts a join (select l.account_code, sum(case when ac.type in ('asset','expense') then debit - credit else credit - debit end) b
                        from journal_lines l join journal_entries e on e.id = l.entry_id join accounts ac on ac.code = l.account_code
                        where e.entry_date <= p_to group by l.account_code) s on s.account_code = a.code;
  return jsonb_build_object('revenue', rev, 'expenses', exp, 'net_income', rev - exp,
    'assets', ast, 'liabilities', lia, 'equity', eq, 'balanced', round(ast, 2) = round(lia + eq, 2), 'accounts', bal);
end $$;

-- كشف حساب
create or replace function public.account_statement(p_code text, p_from date, p_to date) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('opening', (select coalesce(sum(debit - credit), 0) from journal_lines l join journal_entries e on e.id = l.entry_id where l.account_code = p_code and e.entry_date < p_from),
    'lines', coalesce((select jsonb_agg(jsonb_build_object('date', e.entry_date, 'number', e.number, 'memo', coalesce(nullif(l.memo, ''), e.memo), 'debit', l.debit, 'credit', l.credit) order by e.entry_date, e.number)
      from journal_lines l join journal_entries e on e.id = l.entry_id where l.account_code = p_code and e.entry_date between p_from and p_to), '[]'::jsonb))
  where public.has_perm('accounting','view');
$$;

-- الكشف المالي للمشروع
create or replace function public.project_financials(p_project uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'invoiced', (select coalesce(sum(total), 0) from invoices where project_id = p_project and status <> 'cancelled' and status <> 'draft'),
    'collected', (select coalesce(sum(paid_amount), 0) from invoices where project_id = p_project),
    'revenue', (select coalesce(sum(credit - debit), 0) from journal_lines l join accounts a on a.code = l.account_code where l.project_id = p_project and a.type = 'revenue'),
    'costs', (select coalesce(sum(debit - credit), 0) from journal_lines l join accounts a on a.code = l.account_code where l.project_id = p_project and a.type = 'expense'))
  where public.has_perm('finance','view');
$$;

-- ---------- الزكاة ----------
create table if not exists public.zakat_calculations (
  id uuid primary key default gen_random_uuid(),
  period_end date not null,
  method text not null default 'net_assets',
  base numeric(14,2) not null default 0,
  rate numeric(8,5) not null default 2.5775,
  zakat numeric(14,2) not null default 0,
  details jsonb not null default '{}'::jsonb,
  posted boolean not null default false,
  created_by uuid default auth.uid(), created_at timestamptz not null default now()
);

-- الوعاء = الأصول المتداولة - الخصوم المتداولة (طريقة صافي الأصول)، بالسنة الميلادية 2.5775%
create or replace function public.calc_zakat(p_period_end date, p_save boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ca numeric; cl numeric; base numeric; z numeric; r jsonb;
begin
  if not public.has_perm('accounting','view') then raise exception 'لا تملك صلاحية الزكاة'; end if;
  select coalesce(sum(debit - credit), 0) into ca from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.code = l.account_code where a.type = 'asset' and a.current and e.entry_date <= p_period_end;
  select coalesce(sum(credit - debit), 0) into cl from journal_lines l join journal_entries e on e.id = l.entry_id join accounts a on a.code = l.account_code where a.type = 'liability' and a.current and a.code <> '2140' and e.entry_date <= p_period_end;
  base := greatest(ca - cl, 0); z := round(base * 2.5775 / 100, 2);
  r := jsonb_build_object('current_assets', ca, 'current_liabilities', cl, 'base', base, 'rate', 2.5775, 'zakat', z,
    'note', 'تقدير استرشادي بطريقة صافي الأصول المتداولة. الإقرار الرسمي يُعتمد من محاسب قانوني وفق لائحة هيئة الزكاة والضريبة والجمارك.');
  if p_save then
    if not public.has_perm('accounting','approve') then raise exception 'لا تملك صلاحية ترحيل الزكاة'; end if;
    insert into zakat_calculations(period_end, base, zakat, details, posted) values (p_period_end, base, z, r, z > 0);
    if z > 0 then
      perform public.post_entry(p_period_end, 'زكاة الفترة المنتهية ' || p_period_end, 'zakat', null,
        jsonb_build_array(jsonb_build_object('a','5400','d',z), jsonb_build_object('a','2140','c',z)));
    end if;
  end if;
  return r;
end $$;
