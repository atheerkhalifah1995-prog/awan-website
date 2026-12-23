/* منصة أوان: لوحة التحكم (CRM متكامل) */
(function () {
  'use strict';
  const A = window.Awan, K = A.content, esc = A.esc, $ = (s) => document.querySelector(s);
  let me, view = 'home', courses = [], users = [];
  const NAV = [
    ['home', 'نظرة عامة', 'home'], ['leads', 'العملاء وطلبات التسجيل', 'inbox'], ['enroll', 'التسجيلات والسداد', 'check'],
    ['courses', 'الدورات', 'book'], ['sessions', 'المواعيد القادمة', 'cal'], ['trainers', 'المدربون', 'user'], ['users', 'المتدربون والمستخدمون', 'users'],
    ['analytics', 'التسويق والزوار', 'chart'], ['settings', 'الإعدادات والربط', 'gear']
  ];
  const mdl = (o) => A.modal(o).el;
  const cTitle = (code) => (courses.find((c) => c.code === code) || { title: code }).title;
  const uName = (id) => (users.find((u) => u.id === id) || { full_name: '—' }).full_name;
  const trainers = () => users.filter((u) => u.role === 'trainer');
  const kpi = (label, val, ic, sub) => '<div class="card kpi"><i>' + A.icon(ic) + '</i><small>' + esc(label) + '</small><b>' + val + '</b>' + (sub ? '<span class="d">' + sub + '</span>' : '') + '</div>';
  const head = (t, p, btns) => '<div class="ph-head"><div><h1>' + esc(t) + '</h1>' + (p ? '<p>' + p + '</p>' : '') + '</div><div class="row">' + (btns || '') + '</div></div>';
  const opt = (map, cur) => Object.keys(map).map((k) => '<option value="' + esc(k) + '"' + (k === cur ? ' selected' : '') + '>' + esc(Array.isArray(map[k]) ? map[k][0] : map[k]) + '</option>').join('');
  const courseOpts = (cur) => courses.map((c) => '<option value="' + esc(c.code) + '"' + (c.code === cur ? ' selected' : '') + '>' + esc(c.code + ' · ' + c.title) + '</option>').join('');
  const E = () => window.AwanERP;
  const link = (n) => '<a href="#' + n[0] + '" class="' + (view === n[0] ? 'on' : '') + '">' + A.icon(n[2]) + n[1] + (n[0] === 'leads' && side.nl ? '<span class="cnt">' + side.nl + '</span>' : '') + '</a>';
  /* القائمة الجانبية: أقسام قابلة للطي، ويظهر لكل دور ما يخصه فقط */
  const side = () => {
    const closed = A.ls.get('awan_nav_closed', {});
    const grp = (title, items) => '<div class="grp" data-g="' + esc(title) + '" style="cursor:pointer;display:flex;justify-content:space-between">' + esc(title) + '<span>' + (closed[title] ? '+' : '−') + '</span></div>' + (closed[title] && !items.some((n) => n[0] === view) ? '' : items.map(link).join(''));
    const erp = E() ? E().nav().map(([g, items]) => grp(g, items)).join('') : '';
    $('#side').innerHTML = erp + (me.role === 'admin' ? grp('الموقع والتسويق', NAV.filter((n) => n[0] !== 'home')) : '') + '<div class="grp">روابط</div><a href="account.html">' + A.icon('user') + 'حسابي</a><a href="index.html">' + A.icon('globe') + 'الموقع</a>';
    $('#side').onclick = (e) => { const g = e.target.closest('[data-g]'); if (!g) return; const c = A.ls.get('awan_nav_closed', {}); c[g.dataset.g] = !c[g.dataset.g]; A.ls.set('awan_nav_closed', c); side(); };
    const _o = document.querySelector('#side .on'); if (_o && _o.scrollIntoView && window.matchMedia && matchMedia('(max-width:900px)').matches) { try { _o.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e) {} }
    if (E()) E().badge();
  };
  async function refreshUsers() { users = await A.db.list('profiles', { order: ['full_name', 'asc'], limit: 5000 }); }

  /* ---------- نظرة عامة ---------- */
  V.home = async function (m) {
    const [an, leads, en, ss] = await Promise.all([A.analytics(30), A.db.list('leads', { order: ['created_at', 'desc'], limit: 1000 }), A.db.list('enrollments', { limit: 5000 }), A.db.list('sessions', { order: ['starts_at', 'asc'], limit: 1000 })]);
    const now = new Date().toISOString(), m30 = new Date(Date.now() - 30 * 864e5).toISOString();
    const up = ss.filter((s) => s.ends_at >= now && s.status !== 'cancelled' && s.status !== 'done');
    const rev = en.filter((e) => e.paid).reduce((t, e) => t + (Number(e.amount) || 0), 0);
    const l30 = leads.filter((l) => l.created_at >= m30);
    const conv = an.visitors ? ((l30.length / an.visitors) * 100).toFixed(1) : '0';
    m.innerHTML = head('صباح الخير، ' + (me.full_name || '').split(' ')[0], 'ملخص آخر 30 يوما في أوان.', '<a class="btn b-line b-sm" href="#analytics">تفاصيل الزوار</a><a class="btn b-pri b-sm" href="#sessions">' + A.icon('plus') + 'موعد جديد</a>') +
      (A.live ? '' : '<div class="ok-box" style="margin-bottom:16px">الأرقام هنا بيانات تجريبية للمعاينة. بعد ربط قاعدة البيانات تظهر أرقام موقعك الحقيقية تلقائيا.</div>') +
      '<div class="grid g4">' + kpi('الزوار', A.num(an.visitors), 'eye', A.num(an.views) + ' مشاهدة صفحة') + kpi('طلبات التسجيل', A.num(l30.length), 'inbox', 'نسبة التحويل ' + conv + '%') + kpi('المتدربون النشطون', A.num(en.filter((e) => e.status === 'active').length), 'users', A.num(en.filter((e) => e.status === 'completed').length) + ' أتموا دوراتهم') + kpi('الإيراد المسجل', A.money(rev), 'cert', A.num(en.filter((e) => !e.paid && e.status !== 'cancelled').length) + ' تسجيل بانتظار السداد') + '</div>' +
      '<div class="grid" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr);margin-top:18px"><div class="card"><div class="row"><h3 style="margin:0">الزيارات اليومية</h3><span class="sp"></span><span class="tiny muted">آخر 30 يوما</span></div><svg class="chart" id="ch"></svg></div><div class="card"><h3>من أين يأتي الزوار</h3>' + A.bars(an.sources.slice(0, 6)) + '</div></div>' +
      '<div class="grid g2" style="margin-top:18px"><div class="card"><div class="row"><h3 style="margin:0">أحدث الطلبات</h3><span class="sp"></span><a class="small" href="#leads"><b>كل الطلبات</b></a></div>' + (leads.length ? leads.slice(0, 6).map((l) => '<div class="ppl"><span class="av">' + esc(A.initials(l.name)) + '</span><div style="flex:1;min-width:0"><b class="fh small" style="color:var(--ink)">' + esc(l.name) + '</b><div class="tiny muted" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(l.course_title || l.reg_type || 'استفسار عام') + ' · ' + esc(l.source || '') + '</div></div>' + A.badge(A.leadStatus, l.status) + '<span class="tiny muted">' + esc(A.ago(l.created_at)) + '</span></div>').join('') : '<div class="empty small">لا توجد طلبات بعد</div>') + '</div>' +
      '<div class="card"><div class="row"><h3 style="margin:0">المواعيد القادمة</h3><span class="sp"></span><a class="small" href="#sessions"><b>إدارة المواعيد</b></a></div>' + (up.length ? up.slice(0, 6).map((s) => '<div class="ppl"><span class="av" style="background:var(--ink)">' + A.icon('cal') + '</span><div style="flex:1;min-width:0"><b class="fh small" style="color:var(--ink)">' + esc(cTitle(s.course_code)) + '</b><div class="tiny muted">' + esc(A.fmtDT(s.starts_at)) + ' · ' + esc(uName(s.trainer_id)) + '</div></div>' + A.badge(A.sessionStatus, s.status) + '</div>').join('') : '<div class="empty small">لا توجد مواعيد قادمة</div>') + '</div></div>' +
      '<div class="grid g3" style="margin-top:18px"><div class="card"><h3>أكثر الصفحات زيارة</h3>' + A.bars(an.pages.slice(0, 6)) + '</div><div class="card"><h3>الأجهزة</h3>' + A.bars(an.devices) + '</div><div class="card"><h3>الدول</h3>' + A.bars(an.countries.slice(0, 6)) + '</div></div>';
    A.lineChart($('#ch'), an.by_day);
  };

  /* ---------- العملاء وطلبات التسجيل ---------- */
  V.leads = async function (m) {
    const leads = await A.db.list('leads', { order: ['created_at', 'desc'], limit: 2000 });
    const mode = A.ls.get('awan_leads_mode', 'kb');
    let q = '', st = '';
    m.innerHTML = head('العملاء وطلبات التسجيل', 'كل نموذج يرسله زائر في الموقع يصل هنا مع مصدره والصفحة التي جاء منها.', '<button class="btn b-line b-sm" id="mode">' + (mode === 'kb' ? 'عرض كجدول' : 'عرض كلوحة مراحل') + '</button><button class="btn b-line b-sm" id="csv">تصدير CSV</button><button class="btn b-pri b-sm" id="add">' + A.icon('plus') + 'عميل جديد</button>') +
      '<div class="row" style="margin-bottom:14px"><input class="in" id="q" placeholder="ابحث بالاسم أو الجوال أو الدورة" style="max-width:340px"><select class="in" id="st" style="max-width:200px"><option value="">كل المراحل</option>' + opt(A.leadStatus) + '</select><span class="tiny muted" id="cnt"></span></div><div id="lv"></div>';
    const filt = () => leads.filter((l) => (!st || l.status === st) && (!q || [l.name, l.phone, l.email, l.company, l.course_title, l.course_code].join(' ').toLowerCase().includes(q)));
    const card = (l) => '<div class="lead" data-l="' + esc(l.id) + '"><b>' + esc(l.name) + '</b><small>' + esc(l.course_title || l.reg_type || 'استفسار عام') + '</small><small>' + esc(l.source || '—') + ' · ' + esc(A.ago(l.created_at)) + (l.follow_up ? ' · متابعة ' + esc(A.fmtShort(l.follow_up)) : '') + '</small></div>';
    const draw = () => {
      const rows = filt(); $('#cnt').textContent = rows.length + ' طلب';
      if (A.ls.get('awan_leads_mode', 'kb') === 'kb') $('#lv').innerHTML = '<div class="kb">' + Object.keys(A.leadStatus).map((k) => { const r = rows.filter((l) => l.status === k); return '<div class="col" data-col="' + k + '"><h4>' + A.badge(A.leadStatus, k) + '<span class="tiny muted">' + r.length + '</span></h4>' + r.map(card).join('') + '</div>'; }).join('') + '</div>';
      else $('#lv').innerHTML = rows.length ? '<div class="tw"><table class="t stack"><thead><tr><th>الاسم</th><th>الجوال</th><th>الدورة</th><th>المصدر</th><th>المرحلة</th><th>التاريخ</th><th></th></tr></thead><tbody>' + rows.map((l) => '<tr><td data-l="الاسم"><b>' + esc(l.name) + '</b><div class="tiny muted">' + esc(l.company || '') + '</div></td><td data-l="الجوال" class="ltr">' + esc(l.phone || '—') + '</td><td data-l="الدورة">' + esc(l.course_title || l.reg_type || '—') + '</td><td data-l="المصدر">' + esc(l.source || '—') + '</td><td data-l="المرحلة">' + A.badge(A.leadStatus, l.status) + '</td><td data-l="التاريخ">' + esc(A.fmtShort(l.created_at)) + '</td><td><div class="act"><button class="btn b-soft b-sm" data-l="' + esc(l.id) + '">فتح</button></div></td></tr>').join('') + '</tbody></table></div>' : '<div class="card empty"><b>لا توجد طلبات مطابقة</b></div>';
    };
    draw();
    $('#q').oninput = (e) => { q = e.target.value.trim().toLowerCase(); draw(); };
    $('#st').onchange = (e) => { st = e.target.value; draw(); };
    $('#mode').onclick = () => { A.ls.set('awan_leads_mode', A.ls.get('awan_leads_mode', 'kb') === 'kb' ? 'table' : 'kb'); route(); };
    $('#csv').onclick = () => csv('awan-leads.csv', ['الاسم', 'الجوال', 'البريد', 'الجهة', 'نوع التسجيل', 'الدورة', 'المصدر', 'الصفحة', 'المرحلة', 'ملاحظات', 'التاريخ'], filt().map((l) => [l.name, l.phone, l.email, l.company, l.reg_type, l.course_title, l.source, l.page, (A.leadStatus[l.status] || [l.status])[0], l.notes, l.created_at]));
    $('#add').onclick = () => leadModal(null);
    $('#lv').addEventListener('click', (e) => { const c = e.target.closest('[data-l]'); if (c) leadModal(leads.find((l) => l.id === c.dataset.l)); });
    side.nl = leads.filter((l) => l.status === 'new').length; side();
  };
  function leadModal(l) {
    const isNew = !l; l = l || { status: 'new', source: 'إدخال يدوي' };
    const md = mdl({ title: isNew ? 'عميل جديد' : l.name, wide: true, body: '<form class="fields" id="lf"><div class="f"><label>الاسم</label><input name="name" required value="' + esc(l.name || '') + '"></div><div class="f"><label>الجوال</label><input name="phone" class="ltr" value="' + esc(l.phone || '') + '"></div><div class="f"><label>البريد</label><input name="email" type="email" class="ltr" value="' + esc(l.email || '') + '"></div><div class="f"><label>الجهة</label><input name="company" value="' + esc(l.company || '') + '"></div><div class="f full"><label>الدورة</label><select name="course_code"><option value="">استفسار عام</option>' + courseOpts(l.course_code) + '</select></div><div class="f"><label>المرحلة</label><select name="status">' + opt(A.leadStatus, l.status) + '</select></div><div class="f"><label>موعد المتابعة</label><input name="follow_up" type="date" value="' + esc((l.follow_up || '').slice(0, 10)) + '"></div><div class="f full"><label>ملاحظات</label><textarea name="notes">' + esc(l.notes || '') + '</textarea></div>' +
      (isNew ? '' : '<div class="full tiny muted">وصل ' + esc(A.fmtDT(l.created_at)) + ' من ' + esc(l.source || '—') + (l.page ? ' · صفحة ' + esc(l.page) : '') + (l.reg_type ? ' · ' + esc(l.reg_type) : '') + (l.msg ? '<br>رسالته: <span data-msg></span>' : '') + '</div><div class="full row">' + (l.phone ? '<a class="btn b-soft b-sm" target="_blank" rel="noopener" href="' + esc(A.wa(l.phone, 'السلام عليكم ' + (l.name || '') + '، معك فريق أوان للتدريب بخصوص طلبك' + (l.course_title ? ' لدورة ' + l.course_title : '') + '.')) + '">' + A.icon('wa') + 'واتساب</a><a class="btn b-soft b-sm" href="tel:' + esc(l.phone) + '">' + A.icon('phone') + 'اتصال</a>' : '') + (l.email ? '<a class="btn b-soft b-sm" href="mailto:' + esc(l.email) + '">' + A.icon('inbox') + 'بريد</a>' : '') + '<span class="sp"></span><button type="button" class="btn b-pri b-sm" data-conv>' + A.icon('users') + 'تحويله إلى متدرب وتسجيله</button></div>') + '</form>',
    actions: (isNew ? [] : [{ label: 'حذف', cls: 'b-red', onClick: async () => { if (!(await A.ask('حذف هذا العميل نهائيا؟', 'حذف', true))) return false; await A.db.remove('leads', l.id); A.toast('حذف العميل'); route(); } }]).concat([{ label: 'إلغاء' }, { label: 'حفظ', cls: 'b-pri', onClick: async () => { const f = md.querySelector('#lf'); if (!f.reportValidity()) return false; const o = A.form(f); o.course_title = o.course_code ? cTitle(o.course_code) : ''; o.follow_up = o.follow_up || null; if (isNew) await A.db.insert('leads', Object.assign({ id: A.uid(), created_at: new Date().toISOString(), source: 'إدخال يدوي', page: '' }, o)); else await A.db.update('leads', l.id, o); A.toast('حفظت البيانات'); route(); } }]) });
    const ms = md.querySelector('[data-msg]'); if (ms) ms.textContent = l.msg;
    const cv = md.querySelector('[data-conv]'); if (cv) cv.onclick = () => convertLead(l);
  }
  async function convertLead(l) {
    if (!l.email) return A.toast('أضف بريد العميل أولا ليكون اسم الدخول لحسابه', true);
    const ex = users.find((u) => String(u.email).toLowerCase() === String(l.email).toLowerCase());
    const ss = (await A.db.list('sessions', { eq: { course_code: l.course_code || '' } })).filter((s) => s.status === 'scheduled' || s.status === 'live');
    const pw = A.genPassword();
    const md = mdl({ title: 'تسجيل ' + l.name, body: '<form class="grid" style="gap:14px" id="cf">' + (ex ? '<div class="ok-box">لديه حساب بالفعل بالبريد ' + esc(l.email) + '. سيُضاف التسجيل إلى حسابه.</div>' : '<div class="f"><label>كلمة مرور مؤقتة لحسابه</label><input name="pw" class="ltr" value="' + esc(pw) + '"></div><p class="tiny muted">أرسلها له بنفسك مع رابط الدخول، ويغيرها من ملفه.</p>') +
      '<div class="f"><label>الدورة</label><select name="course_code" required><option value="">اختر الدورة</option>' + courseOpts(l.course_code) + '</select></div><div class="f"><label>الموعد</label><select name="session_id"><option value="">بدون موعد محدد (تعلم ذاتي)</option>' + ss.map((s) => '<option value="' + esc(s.id) + '">' + esc(A.fmtDT(s.starts_at) + ' · ' + A.modeName[s.mode]) + '</option>').join('') + '</select></div><label class="chk"><input type="checkbox" name="paid"> تم السداد</label><div class="f"><label>المبلغ</label><input name="amount" type="number" value="' + esc(String((courses.find((c) => c.code === l.course_code) || {}).price || window.AWAN_PRICE || 500)) + '"></div></form>',
      actions: [{ label: 'إلغاء' }, { label: 'إنشاء الحساب والتسجيل', cls: 'b-pri', onClick: async () => {
        const o = A.form(md.querySelector('#cf')); if (!o.course_code) { A.toast('اختر الدورة', true); return false; }
        let u = ex; if (!u) { u = await A.admin.createUser({ full_name: l.name, email: l.email, phone: l.phone, role: 'trainee', password: o.pw }); await refreshUsers(); }
        await A.db.insert('enrollments', { id: A.uid(), user_id: u.id, course_code: o.course_code, session_id: o.session_id || null, status: 'active', paid: !!o.paid, amount: Number(o.amount) || 0, progress: 0, created_at: new Date().toISOString() });
        await A.db.update('leads', l.id, { status: 'won', user_id: u.id });
        if (!ex) mdl({ title: 'تم إنشاء حساب ' + l.name, body: '<p>بيانات الدخول، أرسلها له بنفسك:</p><div class="card" style="margin-top:10px"><div class="ltr" style="text-align:start">' + esc(location.origin + location.pathname.replace(/[^/]*$/, '') + 'login.html') + '<br>' + esc(l.email) + '<br>' + esc(o.pw) + '</div></div>' + (l.phone ? '<p style="margin-top:12px"><a class="btn b-pri" target="_blank" rel="noopener" href="' + esc(A.wa(l.phone, 'أهلا ' + l.name + '، تم تسجيلك في أوان للتدريب. ادخل إلى حسابك من الرابط: ' + location.origin + location.pathname.replace(/[^/]*$/, '') + 'login.html' + ' ببريدك ' + l.email + ' وكلمة المرور المؤقتة ' + o.pw)) + '">' + A.icon('wa') + 'فتح رسالة واتساب جاهزة</a></p><p class="tiny muted">تفتح الرسالة في واتساب ولا تُرسل حتى تضغط إرسال.</p>' : ''), actions: [{ label: 'تم' }] });
        else A.toast('أضيف التسجيل إلى حسابه');
        route();
      } }] });
  }

  /* ---------- التسجيلات والسداد ---------- */
  V.enroll = async function (m) {
    const en = await A.db.list('enrollments', { order: ['created_at', 'desc'], limit: 5000 });
    let st = 'pending';
    m.innerHTML = head('التسجيلات والسداد', 'وافق على طلبات التسجيل، وسجّل السداد، وتابع تقدم كل متدرب.', '<button class="btn b-line b-sm" id="csv">تصدير CSV</button>') +
      '<div class="tabs" id="tb">' + [['pending', 'بانتظار التأكيد'], ['unpaid', 'غير مسدد'], ['active', 'نشط'], ['completed', 'مكتمل'], ['all', 'الكل']].map((t) => '<button data-t="' + t[0] + '" class="' + (t[0] === st ? 'on' : '') + '">' + t[1] + ' <span class="tiny">(' + en.filter((e) => fil(e, t[0])).length + ')</span></button>').join('') + '</div><div id="ev"></div>';
    function fil(e, t) { return t === 'all' || (t === 'unpaid' ? !e.paid && e.status !== 'cancelled' : e.status === t); }
    const draw = () => { const r = en.filter((e) => fil(e, st)); $('#ev').innerHTML = r.length ? '<div class="tw"><table class="t stack"><thead><tr><th>المتدرب</th><th>الدورة</th><th>الحالة</th><th>السداد</th><th>التقدم</th><th>التاريخ</th><th></th></tr></thead><tbody>' + r.map((e) => '<tr><td data-l="المتدرب"><b>' + esc(uName(e.user_id)) + '</b></td><td data-l="الدورة">' + esc(cTitle(e.course_code)) + '</td><td data-l="الحالة">' + A.badge(A.enrollStatus, e.status) + '</td><td data-l="السداد">' + (e.paid ? '<span class="badge bg-g">' + esc(A.money(e.amount)) + '</span>' : '<span class="badge bg-a">لم يسدد</span>') + '</td><td data-l="التقدم">' + (e.progress || 0) + '%</td><td data-l="التاريخ">' + esc(A.fmtShort(e.created_at)) + '</td><td><div class="act">' + (e.status === 'pending' ? '<button class="btn b-pri b-sm" data-a="ok" data-id="' + esc(e.id) + '">تفعيل</button>' : '') + (!e.paid ? '<button class="btn b-soft b-sm" data-a="paid" data-id="' + esc(e.id) + '">تسجيل السداد</button>' : '') + (e.status !== 'cancelled' && e.status !== 'completed' ? '<button class="btn b-red b-sm" data-a="x" data-id="' + esc(e.id) + '">إلغاء</button>' : '') + '</div></td></tr>').join('') + '</tbody></table></div>' : '<div class="card empty"><b>لا توجد تسجيلات هنا</b></div>'; };
    draw();
    $('#tb').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; st = b.dataset.t; document.querySelectorAll('#tb button').forEach((x) => x.classList.toggle('on', x === b)); draw(); };
    $('#ev').onclick = async (e) => {
      const b = e.target.closest('[data-a]'); if (!b) return; const row = en.find((x) => x.id === b.dataset.id);
      try {
        if (b.dataset.a === 'ok') { await A.db.update('enrollments', row.id, { status: 'active' }); row.status = 'active'; A.toast('تفعّل التسجيل ويستطيع المتدرب دخول الدورة'); }
        if (b.dataset.a === 'paid') { const md = mdl({ title: 'تسجيل السداد', body: '<div class="f"><label>المبلغ المستلم</label><input id="amt" type="number" value="' + esc(String(row.amount || (courses.find((c) => c.code === row.course_code) || {}).price || 500)) + '"></div>', actions: [{ label: 'إلغاء' }, { label: 'حفظ', cls: 'b-pri', onClick: async () => { const a = Number(md.querySelector('#amt').value) || 0; await A.db.update('enrollments', row.id, { paid: true, amount: a }); row.paid = true; row.amount = a; draw(); A.toast('سُجل السداد'); } }] }); return; }
        if (b.dataset.a === 'x') { if (!(await A.ask('إلغاء هذا التسجيل؟ يفقد المتدرب الوصول إلى الدورة.', 'إلغاء التسجيل', true))) return; await A.db.update('enrollments', row.id, { status: 'cancelled' }); row.status = 'cancelled'; }
        draw();
      } catch (er) { A.fail(er); }
    };
    $('#csv').onclick = () => csv('awan-enrollments.csv', ['المتدرب', 'الدورة', 'الحالة', 'مسدد', 'المبلغ', 'التقدم', 'التاريخ'], en.map((e) => [uName(e.user_id), cTitle(e.course_code), (A.enrollStatus[e.status] || [e.status])[0], e.paid ? 'نعم' : 'لا', e.amount, e.progress, e.created_at]));
  };

  /* ---------- الدورات ---------- */
  V.courses = async function (m, arg) {
    if (arg) return courseContent(m, arg);
    let q = '', cat = '', n = 40;
    m.innerHTML = head('الدورات', courses.length + ' دورة في ' + A.cats.length + ' مجالا. أضف دورة أو عدّلها أو أخفها، وأدر محتواها المسجل.', '<button class="btn b-line b-sm" id="csv">تصدير CSV</button><button class="btn b-pri b-sm" id="add">' + A.icon('plus') + 'دورة جديدة</button>') +
      '<div class="row" style="margin-bottom:14px"><input class="in" id="q" placeholder="ابحث باسم الدورة أو رمزها" style="max-width:340px"><select class="in" id="ct" style="max-width:260px"><option value="">كل المجالات</option>' + A.cats.map((c) => '<option value="' + esc(c.c) + '">' + esc(c.n) + '</option>').join('') + '</select><span class="tiny muted" id="cnt"></span></div><div id="cv"></div><div style="text-align:center;margin-top:14px"><button class="btn b-line hide" id="more">عرض المزيد</button></div>';
    const filt = () => courses.filter((c) => (!cat || c.cat === cat) && (!q || (c.title + ' ' + c.code).toLowerCase().includes(q)));
    const draw = () => { const r = filt(); $('#cnt').textContent = r.length + ' دورة'; $('#cv').innerHTML = '<div class="tw"><table class="t stack"><thead><tr><th>الدورة</th><th>المجال</th><th>النمط</th><th>السعر</th><th>الحالة</th><th></th></tr></thead><tbody>' + r.slice(0, n).map((c) => '<tr><td data-l="الدورة"><b>' + esc(c.title) + '</b><div class="tiny muted ltr" style="text-align:start">' + esc(c.code) + '</div></td><td data-l="المجال">' + esc(A.catOf(c.code).n) + '</td><td data-l="النمط">' + esc(A.modeName[c.mode] || '—') + '</td><td data-l="السعر">' + esc(A.money(c.price)) + '</td><td data-l="الحالة">' + (c.status === 'hidden' ? '<span class="badge bg-a">مخفية</span>' : '<span class="badge bg-g">منشورة</span>') + '</td><td><div class="act"><a class="btn b-soft b-sm" href="#courses/' + esc(c.code) + '">المحتوى</a><button class="btn b-soft b-sm" data-e="' + esc(c.code) + '">تعديل</button></div></td></tr>').join('') + '</tbody></table></div>'; $('#more').classList.toggle('hide', r.length <= n); };
    draw();
    $('#q').oninput = (e) => { q = e.target.value.trim().toLowerCase(); n = 40; draw(); };
    $('#ct').onchange = (e) => { cat = e.target.value; n = 40; draw(); };
    $('#more').onclick = () => { n += 60; draw(); };
    $('#add').onclick = () => courseModal(null);
    $('#cv').onclick = (e) => { const b = e.target.closest('[data-e]'); if (b) courseModal(courses.find((c) => c.code === b.dataset.e)); };
    $('#csv').onclick = () => csv('awan-courses.csv', ['الرمز', 'الدورة', 'المجال', 'السعر', 'النمط', 'الحالة'], courses.map((c) => [c.code, c.title, A.catOf(c.code).n, c.price, A.modeName[c.mode], c.status]));
  };
  function courseModal(c) {
    const isNew = !c; c = c || { price: window.AWAN_PRICE || 500, status: 'published', mode: 'hybrid', topics: [] };
    const md = mdl({ title: isNew ? 'دورة جديدة' : 'تعديل الدورة', wide: true, body: '<form class="fields" id="cf"><div class="f full"><label>اسم الدورة</label><input name="title" required value="' + esc(c.title || '') + '"></div><div class="f"><label>المجال</label><select name="cat"' + (isNew ? '' : ' disabled') + '>' + A.cats.map((x) => '<option value="' + esc(x.c) + '"' + (x.c === (c.cat || A.catOf(c.code).c) ? ' selected' : '') + '>' + esc(x.n) + '</option>').join('') + '</select></div><div class="f"><label>الرمز</label><input name="code" class="ltr" ' + (isNew ? 'placeholder="يُنشأ تلقائيا"' : 'disabled value="' + esc(c.code) + '"') + '></div><div class="f"><label>السعر (ريال)</label><input name="price" type="number" min="0" value="' + esc(String(c.price)) + '"></div><div class="f"><label>عدد الساعات</label><input name="hours" type="number" min="0" value="' + esc(String(c.hours || '')) + '"></div><div class="f"><label>النمط</label><select name="mode">' + opt(A.modeName, c.mode) + '</select></div><div class="f"><label>الحالة</label><select name="status"><option value="published"' + (c.status !== 'hidden' ? ' selected' : '') + '>منشورة</option><option value="hidden"' + (c.status === 'hidden' ? ' selected' : '') + '>مخفية</option></select></div><div class="f full"><label>نبذة الدورة</label><textarea name="summary">' + esc(c.summary || '') + '</textarea></div><div class="f full"><label>المحاور (محور في كل سطر)</label><textarea name="topics">' + esc((c.topics || []).join('\n')) + '</textarea></div></form>' + (A.live ? '' : '<p class="tiny muted" style="margin-top:10px">صفحات الدورات العامة في الموقع ثابتة الآن، وتظهر التعديلات في المنصة فورا. بعد التشغيل الحقيقي تقرأ صفحة الدورة السعر والمواعيد من قاعدة البيانات.</p>'),
      actions: (isNew ? [] : [{ label: 'حذف', cls: 'b-red', onClick: async () => { const n = (await A.db.list('enrollments', { eq: { course_code: c.code } })).length; if (n) { A.toast('في الدورة ' + n + ' تسجيل. أخفها بدلا من حذفها', true); return false; } if (!(await A.ask('حذف الدورة ' + c.title + ' نهائيا؟', 'حذف', true))) return false; await A.db.remove('courses', c.code); A.dropCourseCache(); courses = await A.courses(true); A.toast('حذفت الدورة'); route(); } }]).concat([{ label: 'إلغاء' }, { label: 'حفظ', cls: 'b-pri', onClick: async () => {
        const f = md.querySelector('#cf'); if (!f.reportValidity()) return false; const o = A.form(f);
        const row = { title: o.title, summary: o.summary, topics: o.topics.split('\n').map((x) => x.trim()).filter(Boolean), price: Number(o.price) || 0, hours: Number(o.hours) || null, mode: o.mode, status: o.status };
        if (isNew) { const cat = f.querySelector('[name=cat]').value; const nums = courses.filter((x) => x.cat === cat).map((x) => parseInt(String(x.code).split('-')[1], 10) || 0); row.code = cat + '-' + String(Math.max(0, ...nums) + 1).padStart(2, '0'); row.cat = cat; if (!(await A.db.list('courses', { limit: 1 })).length) await seedCourses(); await A.db.insert('courses', row); }
        else { if (!(await A.db.get('courses', c.code))) await seedCourses(); await A.db.update('courses', c.code, row); }
        A.dropCourseCache(); courses = await A.courses(true); A.toast('حفظت الدورة'); route();
      } }]) });
  }
  async function seedCourses() { for (const c of courses) { try { await A.db.insert('courses', c); } catch (e) {} } }
  async function courseContent(m, code) {
    const c = courses.find((x) => x.code === code); if (!c) { location.hash = 'courses'; return; }
    m.innerHTML = '<a class="small" href="#courses">→ كل الدورات</a>' + head(c.title, 'الدروس المسجلة والملفات والاختبارات لهذه الدورة. تظهر للمتدربين المسجلين في قاعة التعلم.', '<a class="btn b-line b-sm" href="learn.html#' + esc(code) + '">معاينة كمتدرب</a><a class="btn b-line b-sm" target="_blank" rel="noopener" href="' + esc(A.coursePage(code)) + '">صفحة الدورة في الموقع</a>') + '<div id="ed"></div>';
    K.editor($('#ed'), code, {});
  }

  /* ---------- المواعيد ---------- */
  V.sessions = async function (m) {
    const ss = await A.db.list('sessions', { order: ['starts_at', 'asc'], limit: 2000 });
    const en = await A.db.list('enrollments', { limit: 5000 });
    const now = new Date().toISOString(); let t = 'up';
    m.innerHTML = head('المواعيد القادمة', 'جدول الدورات القادمة، المدرب، النمط، والمقاعد. الجلسات عن بعد تُعقد داخل المنصة مباشرة.', '<button class="btn b-pri b-sm" id="add">' + A.icon('plus') + 'موعد جديد</button>') + '<div class="tabs" id="tb"><button data-t="up" class="on">القادمة</button><button data-t="past">السابقة</button><button data-t="all">الكل</button></div><div id="sv"></div>';
    const draw = () => { const r = ss.filter((s) => t === 'all' || (t === 'up' ? s.ends_at >= now && s.status !== 'done' : s.ends_at < now || s.status === 'done')); if (t === 'past') r.reverse(); $('#sv').innerHTML = r.length ? '<div class="tw"><table class="t stack"><thead><tr><th>الدورة</th><th>الموعد</th><th>المدرب</th><th>النمط</th><th>المقاعد</th><th>الحالة</th><th></th></tr></thead><tbody>' + r.map((s) => { const n = en.filter((e) => e.session_id === s.id && e.status !== 'cancelled').length; return '<tr><td data-l="الدورة"><b>' + esc(cTitle(s.course_code)) + '</b></td><td data-l="الموعد">' + esc(A.fmtDT(s.starts_at)) + '</td><td data-l="المدرب">' + esc(uName(s.trainer_id)) + '</td><td data-l="النمط">' + esc(A.modeName[s.mode] || '') + '</td><td data-l="المقاعد">' + n + (s.capacity ? ' / ' + esc(String(s.capacity)) : '') + '</td><td data-l="الحالة">' + A.badge(A.sessionStatus, s.status) + '</td><td><div class="act">' + (s.mode !== 'onsite' && s.status !== 'done' && s.status !== 'cancelled' ? '<a class="btn b-pri b-sm" href="live.html#' + esc(s.id) + '">' + A.icon('live') + 'دخول الفصل</a>' : '') + '<button class="btn b-soft b-sm" data-e="' + esc(s.id) + '">تعديل</button></div></td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="card empty"><b>لا توجد مواعيد هنا</b></div>'; };
    draw();
    $('#tb').onclick = (e) => { const b = e.target.closest('[data-t]'); if (!b) return; t = b.dataset.t; document.querySelectorAll('#tb button').forEach((x) => x.classList.toggle('on', x === b)); draw(); };
    $('#add').onclick = () => sessionModal(null);
    $('#sv').onclick = (e) => { const b = e.target.closest('[data-e]'); if (b) sessionModal(ss.find((s) => s.id === b.dataset.e)); };
  };
  function sessionModal(s) {
    const isNew = !s; const d0 = new Date(Date.now() + 7 * 864e5); d0.setHours(17, 0, 0, 0);
    s = s || { mode: 'online', status: 'scheduled', starts_at: d0.toISOString(), ends_at: new Date(d0.getTime() + 3 * 36e5).toISOString(), capacity: 20 };
    const md = mdl({ title: isNew ? 'موعد جديد' : 'تعديل الموعد', wide: true, body: '<form class="fields" id="sf"><div class="f full"><label>الدورة</label><select name="course_code" required><option value="">اختر الدورة</option>' + courseOpts(s.course_code) + '</select></div><div class="f"><label>البداية</label><input name="starts_at" type="datetime-local" required value="' + esc(A.toLocalInput(s.starts_at)) + '"></div><div class="f"><label>النهاية</label><input name="ends_at" type="datetime-local" required value="' + esc(A.toLocalInput(s.ends_at)) + '"></div><div class="f"><label>المدرب</label><select name="trainer_id"><option value="">بدون مدرب بعد</option>' + trainers().map((u) => '<option value="' + esc(u.id) + '"' + (u.id === s.trainer_id ? ' selected' : '') + '>' + esc(u.full_name) + '</option>').join('') + '</select></div><div class="f"><label>النمط</label><select name="mode">' + opt(A.modeName, s.mode) + '</select></div><div class="f"><label>المقاعد</label><input name="capacity" type="number" min="1" value="' + esc(String(s.capacity || '')) + '"></div><div class="f"><label>الحالة</label><select name="status">' + opt(A.sessionStatus, s.status) + '</select></div><div class="f full"><label>المكان (للحضوري)</label><input name="location" value="' + esc(s.location || '') + '" placeholder="مقر أوان، حي الربيع، الرياض"></div><div class="f full"><label>ملاحظات للمتدربين</label><textarea name="notes">' + esc(s.notes || '') + '</textarea></div></form>',
      actions: (isNew ? [] : [{ label: 'حذف', cls: 'b-red', onClick: async () => { if (!(await A.ask('حذف هذا الموعد؟ الأفضل تغيير حالته إلى ملغاة ليعرف المتدربون.', 'حذف', true))) return false; await A.db.remove('sessions', s.id); route(); } }]).concat([{ label: 'إلغاء' }, { label: 'حفظ', cls: 'b-pri', onClick: async () => {
        const f = md.querySelector('#sf'); if (!f.reportValidity()) return false; const o = A.form(f);
        const row = { course_code: o.course_code, starts_at: new Date(o.starts_at).toISOString(), ends_at: new Date(o.ends_at).toISOString(), trainer_id: o.trainer_id || null, mode: o.mode, capacity: Number(o.capacity) || null, status: o.status, location: o.location, notes: o.notes };
        if (row.ends_at <= row.starts_at) { A.toast('النهاية يجب أن تكون بعد البداية', true); return false; }
        if (isNew) await A.db.insert('sessions', Object.assign({ id: A.uid(), room_key: A.uid() }, row)); else await A.db.update('sessions', s.id, row);
        A.toast('حفظ الموعد'); route();
      } }]) });
  }

  /* ---------- المدربون ---------- */
  V.trainers = async function (m) {
    const ss = await A.db.list('sessions', { limit: 5000 });
    const tr = trainers();
    m.innerHTML = head('المدربون', 'أنشئ حساب دخول لكل مدرب، ويدخل به إلى مساحة المدرب لإدارة دوراته وفصوله.', '<button class="btn b-pri b-sm" id="add">' + A.icon('plus') + 'حساب مدرب جديد</button>') +
      (tr.length ? '<div class="grid g3">' + tr.map((u) => { const n = ss.filter((s) => s.trainer_id === u.id); return '<div class="card"><div class="row"><span class="av lg">' + esc(A.initials(u.full_name)) + '</span><div style="flex:1;min-width:0"><b class="fh" style="color:var(--ink);font-size:17px">' + esc(u.full_name) + '</b><div class="tiny muted">' + esc(u.specialty || 'مدرب') + '</div>' + (u.active === false ? '<span class="badge bg-r">موقوف</span>' : '') + '</div></div><div class="tiny muted ltr" style="text-align:start;margin-top:12px">' + esc(u.email) + '</div><div class="row small" style="margin-top:10px"><span>' + n.length + ' جلسة</span><span>·</span><span>' + n.filter((s) => s.status === 'done').length + ' منتهية</span></div><div class="row" style="margin-top:14px"><button class="btn b-soft b-sm" data-u="' + esc(u.id) + '">تعديل</button><button class="btn b-soft b-sm" data-pw="' + esc(u.id) + '">كلمة مرور جديدة</button>' + (u.phone ? '<a class="btn b-soft b-sm" target="_blank" rel="noopener" href="' + esc(A.wa(u.phone)) + '">' + A.icon('wa') + '</a>' : '') + '</div></div>'; }).join('') + '</div>' : '<div class="card empty"><b>لا يوجد مدربون بعد</b>أنشئ أول حساب مدرب.</div>') +
      '<div class="card" style="margin-top:18px"><h3>عن بريد المدرب</h3><p class="small muted">الحساب هنا هو حساب دخول إلى منصة أوان ببريد المدرب وكلمة مرور. إنشاء صندوق بريد حقيقي باسم ‎@awan.com.sa‎ يتم من مزود بريد الشركة (مثل Google Workspace أو Microsoft 365)، ثم تستخدمه هنا كاسم دخول.</p></div>';
    $('#add').onclick = () => userModal(null, 'trainer');
    m.onclick = (e) => { const u = e.target.closest('[data-u]'); if (u) userModal(users.find((x) => x.id === u.dataset.u)); const p = e.target.closest('[data-pw]'); if (p) pwModal(users.find((x) => x.id === p.dataset.pw)); };
  };
  function userModal(u, role) {
    const isNew = !u; u = u || { role: role || 'trainee', active: true };
    const pw = A.genPassword();
    const md = mdl({ title: isNew ? (u.role === 'trainer' ? 'حساب مدرب جديد' : 'مستخدم جديد') : u.full_name, wide: true, body: '<form class="fields" id="uf"><div class="f"><label>الاسم الكامل</label><input name="full_name" required value="' + esc(u.full_name || '') + '"></div><div class="f"><label>البريد (اسم الدخول)</label><input name="email" type="email" class="ltr" required ' + (isNew ? '' : 'disabled ') + 'value="' + esc(u.email || '') + '"></div><div class="f"><label>الجوال</label><input name="phone" class="ltr" value="' + esc(u.phone || '') + '" placeholder="9665xxxxxxxx"></div><div class="f"><label>الدور</label><select name="role"' + (u.id === me.id ? ' disabled' : '') + '>' + opt(A.roleName, u.role) + '</select></div><div class="f"><label>التخصص</label><input name="specialty" value="' + esc(u.specialty || '') + '"></div><div class="f"><label>الجهة</label><input name="org" value="' + esc(u.org || '') + '"></div><div class="f full"><label>نبذة</label><textarea name="bio">' + esc(u.bio || '') + '</textarea></div>' + (isNew ? '<div class="f full"><label>كلمة مرور مؤقتة</label><input name="password" class="ltr" value="' + esc(pw) + '"><span class="tiny muted">تظهر مرة واحدة. أرسلها للمستخدم بنفسك، ويغيرها من ملفه.</span></div>' : '<label class="chk full"><input type="checkbox" name="active"' + (u.active !== false ? ' checked' : '') + (u.id === me.id ? ' disabled' : '') + '> الحساب فعّال</label>') + '</form>',
      actions: [{ label: 'إلغاء' }, { label: isNew ? 'إنشاء الحساب' : 'حفظ', cls: 'b-pri', onClick: async () => {
        const f = md.querySelector('#uf'); if (!f.reportValidity()) return false; const o = A.form(f);
        if (isNew) { await A.admin.createUser(o); await refreshUsers(); mdl({ title: 'تم إنشاء الحساب', body: '<p>بيانات دخول ' + esc(o.full_name) + ':</p><div class="card ltr" style="margin-top:10px;text-align:start">' + esc(location.origin + location.pathname.replace(/[^/]*$/, '') + 'login.html') + '<br>' + esc(o.email) + '<br>' + esc(o.password) + '</div><p class="tiny muted" style="margin-top:10px">انسخها الآن، فلن تظهر كلمة المرور مرة أخرى.</p>', actions: [{ label: 'تم' }] }); }
        else { const p = { full_name: o.full_name, phone: o.phone, specialty: o.specialty, org: o.org, bio: o.bio }; if (u.id !== me.id) { p.role = o.role; p.active = !!o.active; } await A.admin.update(u.id, p); await refreshUsers(); A.toast('حفظت البيانات'); }
        route();
      } }] });
  }
  function pwModal(u) {
    const pw = A.genPassword();
    const md = mdl({ title: 'كلمة مرور جديدة لـ ' + u.full_name, body: '<div class="f"><label>كلمة المرور الجديدة</label><input id="np" class="ltr" value="' + esc(pw) + '"></div><p class="tiny muted" style="margin-top:8px">تلغي كلمة المرور القديمة. أرسل الجديدة للمستخدم بنفسك.</p>', actions: [{ label: 'إلغاء' }, { label: 'تعيين', cls: 'b-pri', onClick: async () => { await A.admin.setPassword(u.id, md.querySelector('#np').value.trim()); A.toast('تغيرت كلمة المرور'); } }] });
  }

  /* ---------- المستخدمون ---------- */
  V.users = async function (m) {
    const en = await A.db.list('enrollments', { limit: 5000 });
    let q = '', r = 'trainee';
    m.innerHTML = head('المتدربون والمستخدمون', 'كل الحسابات في المنصة، ودورات كل متدرب وتقدمه.', '<button class="btn b-line b-sm" id="csv">تصدير CSV</button><button class="btn b-pri b-sm" id="add">' + A.icon('plus') + 'مستخدم جديد</button>') +
      '<div class="row" style="margin-bottom:14px"><input class="in" id="q" placeholder="ابحث بالاسم أو البريد أو الجوال" style="max-width:340px"><select class="in" id="rl" style="max-width:180px"><option value="">كل الأدوار</option>' + opt(A.roleName, 'trainee') + '</select><span class="tiny muted" id="cnt"></span></div><div id="uv"></div>';
    const draw = () => { const rows = users.filter((u) => (!r || u.role === r) && (!q || [u.full_name, u.email, u.phone].join(' ').toLowerCase().includes(q))); $('#cnt').textContent = rows.length + ' حساب'; $('#uv').innerHTML = rows.length ? '<div class="tw"><table class="t stack"><thead><tr><th>الاسم</th><th>البريد</th><th>الجوال</th><th>الدور</th><th>الدورات</th><th></th></tr></thead><tbody>' + rows.slice(0, 300).map((u) => { const e = en.filter((x) => x.user_id === u.id && x.status !== 'cancelled'); return '<tr><td data-l="الاسم"><b>' + esc(u.full_name) + '</b>' + (u.active === false ? ' <span class="badge bg-r">موقوف</span>' : '') + '</td><td data-l="البريد" class="ltr">' + esc(u.email) + '</td><td data-l="الجوال" class="ltr">' + esc(u.phone || '—') + '</td><td data-l="الدور">' + esc(A.roleName[u.role] || '') + '</td><td data-l="الدورات">' + (e.length ? e.map((x) => '<div class="tiny">' + esc(cTitle(x.course_code)) + ' · ' + (x.progress || 0) + '%</div>').join('') : '—') + '</td><td><div class="act"><button class="btn b-soft b-sm" data-u="' + esc(u.id) + '">تعديل</button><button class="btn b-soft b-sm" data-en="' + esc(u.id) + '">تسجيل في دورة</button></div></td></tr>'; }).join('') + '</tbody></table></div>' : '<div class="card empty"><b>لا توجد حسابات مطابقة</b></div>'; };
    draw();
    $('#q').oninput = (e) => { q = e.target.value.trim().toLowerCase(); draw(); };
    $('#rl').onchange = (e) => { r = e.target.value; draw(); };
    $('#add').onclick = () => userModal(null, 'trainee');
    $('#uv').onclick = (e) => { const u = e.target.closest('[data-u]'); if (u) userModal(users.find((x) => x.id === u.dataset.u)); const n = e.target.closest('[data-en]'); if (n) { const p = users.find((x) => x.id === n.dataset.en); convertLead({ id: null, name: p.full_name, email: p.email, phone: p.phone }); } };
    $('#csv').onclick = () => csv('awan-users.csv', ['الاسم', 'البريد', 'الجوال', 'الدور', 'الجهة'], users.map((u) => [u.full_name, u.email, u.phone, A.roleName[u.role], u.org]));
  };

  /* ---------- التسويق والزوار ---------- */
  V.analytics = async function (m) {
    const days = A.ls.get('awan_an_days', 30);
    const [an, leads] = await Promise.all([A.analytics(days), A.db.list('leads', { gte: { created_at: new Date(Date.now() - days * 864e5).toISOString() }, limit: 5000 })]);
    const ls = {}; leads.forEach((l) => { const k = l.source || 'مباشر'; ls[k] = (ls[k] || 0) + 1; });
    const conv = an.sources.map((s) => ({ k: s.k, n: s.n, l: ls[s.k] || 0 }));
    const mm = Math.floor(an.avg_seconds / 60), sc = an.avg_seconds % 60;
    m.innerHTML = head('التسويق والزوار', 'عدد الزوار، الصفحات التي يزورونها، ومن أين جاؤوا، وأي مصدر يجلب طلبات تسجيل.', '<div class="tabs" id="rg" style="margin:0;border:0;padding:0">' + [7, 30, 90].map((d) => '<button data-d="' + d + '" class="' + (d === days ? 'on' : '') + '">' + d + ' يوما</button>').join('') + '</div>') +
      (A.live ? '' : '<div class="ok-box" style="margin-bottom:16px">بيانات تجريبية للمعاينة. بعد الربط يُسجَّل كل زائر لموقع أوان هنا تلقائيا، دون ملفات تعريف إعلانية.</div>') +
      '<div class="grid g4">' + kpi('الزوار', A.num(an.visitors), 'users') + kpi('الزيارات', A.num(an.sessions), 'eye') + kpi('مشاهدات الصفحات', A.num(an.views), 'file') + kpi('متوسط مدة الصفحة', (mm ? mm + ' د ' : '') + sc + ' ث', 'cal') + '</div>' +
      '<div class="card" style="margin-top:18px"><h3>الزيارات اليومية</h3><svg class="chart" id="ch"></svg></div>' +
      '<div class="grid g2" style="margin-top:18px"><div class="card"><h3>المصادر وطلبات التسجيل</h3>' + (conv.length ? '<div class="tw"><table class="t"><thead><tr><th>المصدر</th><th>زيارات صفحات</th><th>طلبات</th><th>التحويل</th></tr></thead><tbody>' + conv.map((c) => '<tr><td>' + esc(c.k) + '</td><td>' + A.num(c.n) + '</td><td>' + A.num(c.l) + '</td><td>' + (c.n ? ((c.l / c.n) * 100).toFixed(1) : 0) + '%</td></tr>').join('') + '</tbody></table></div>' : '<div class="empty small">لا توجد بيانات بعد</div>') + '</div><div class="card"><h3>أكثر الصفحات زيارة</h3>' + A.bars(an.pages) + '</div></div>' +
      '<div class="grid g3" style="margin-top:18px"><div class="card"><h3>الدول (تقريبي)</h3>' + A.bars(an.countries) + '<p class="tiny muted" style="margin-top:8px">تُقدَّر الدولة من المنطقة الزمنية لجهاز الزائر.</p></div><div class="card"><h3>الأجهزة</h3>' + A.bars(an.devices) + '<h3 style="margin-top:18px">المتصفحات</h3>' + A.bars(an.browsers) + '</div><div class="card"><h3>الحملات الإعلانية</h3>' + A.bars(an.campaigns) + '<p class="tiny muted" style="margin-top:8px">أضف ‎?utm_source=instagram&utm_campaign=اسم_الحملة‎ إلى رابط الإعلان ليظهر هنا.</p></div></div>' +
      '<div class="card" style="margin-top:18px"><h3>صانع روابط الحملات</h3><form class="fields" id="uf"><div class="f"><label>الصفحة</label><select name="p"><option value="index.html">الرئيسية</option><option value="programs.html">الدورات</option>' + courses.slice(0, 400).map((c) => '<option value="' + esc(A.coursePage(c.code)) + '">' + esc(c.title) + '</option>').join('') + '</select></div><div class="f"><label>المنصة</label><select name="s"><option>instagram</option><option>x</option><option>snapchat</option><option>tiktok</option><option>linkedin</option><option>google</option><option>whatsapp</option><option>email</option></select></div><div class="f full"><label>اسم الحملة</label><input name="c" placeholder="مثل: دورات_يناير"></div></form><div class="row" style="margin-top:12px"><input class="in ltr" id="ul" readonly><button class="btn b-ink b-sm" id="cp">نسخ</button></div></div>';
    A.lineChart($('#ch'), an.by_day);
    $('#rg').onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) { A.ls.set('awan_an_days', +b.dataset.d); route(); } };
    const mk = () => { const o = A.form($('#uf')); $('#ul').value = (A.cfg.siteUrl || location.origin) + '/' + o.p + '?utm_source=' + encodeURIComponent(o.s) + '&utm_medium=' + (o.s === 'google' ? 'cpc' : o.s === 'email' ? 'email' : 'social') + (o.c ? '&utm_campaign=' + encodeURIComponent(o.c.replace(/\s+/g, '_')) : ''); };
    $('#uf').oninput = mk; $('#uf').onchange = mk; mk();
    $('#cp').onclick = async () => { try { await navigator.clipboard.writeText($('#ul').value); A.toast('نُسخ الرابط'); } catch (e) { $('#ul').select(); A.toast('حدد الرابط وانسخه'); } };
  };

  /* ---------- الإعدادات والربط ---------- */
  V.settings = async function (m) {
    const st = (ok, t) => '<div class="row small" style="margin-bottom:8px"><span class="badge ' + (ok ? 'bg-g' : 'bg-a') + '">' + (ok ? 'جاهز' : 'بانتظار') + '</span>' + t + '</div>';
    m.innerHTML = head('الإعدادات والربط', 'حالة تشغيل المنصة والخطوات المتبقية لتعمل على موقع أوان الحقيقي.') +
      '<div class="grid g2"><div class="card"><h3>حالة المنصة</h3>' + st(A.live, A.live ? 'متصلة بقاعدة البيانات الحقيقية' : 'تعمل في وضع المعاينة: البيانات محفوظة في هذا المتصفح فقط') + st(true, 'تسجيل الدخول والحسابات وصفحات المتدرب والمدرب') + st(true, 'قاعة الدروس المسجلة والاختبارات والشهادات') + st(A.live, 'الفصل المباشر بالكاميرا والصوت ومشاركة الشاشة') + st(A.live, 'تسجيل زوار الموقع الحقيقيين وطلبات التسجيل') + st(true, 'ملفات محركات البحث وبوتات الذكاء الاصطناعي') + '</div>' +
      '<div class="card"><h3>خطوات التشغيل الحقيقي</h3><ol class="small" style="padding-inline-start:20px;display:grid;gap:8px"><li>إنشاء مشروع Supabase مجاني لأوان وتشغيل ملف قاعدة البيانات المرفق.</li><li>وضع رابط المشروع ومفتاحه العام في ملف awan-config.js.</li><li>نشر الموقع على استضافة عامة وربطه بنطاق awan.com.sa.</li><li>اختياري: خادم بريد للشركة لرسائل التفعيل، وخادم TURN للفصول الكبيرة أو الشبكات المقيدة.</li></ol></div></div>' +
      '<div class="grid g2" style="margin-top:18px"><div class="card"><h3>ملفات محركات البحث والذكاء الاصطناعي</h3><p class="small muted">تساعد جوجل وبوتات ChatGPT وClaude وPerplexity وGemini على فهم أوان ودوراتها.</p><div class="row" style="margin-top:12px">' + [['robots.txt', 'robots.txt'], ['sitemap.xml', 'sitemap.xml'], ['llms.txt', 'llms.txt'], ['llms-full.txt', 'llms-full.txt'], ['api/courses.json', 'courses.json']].map((x) => '<a class="btn b-soft b-sm ltr" target="_blank" rel="noopener" href="' + x[0] + '">' + x[1] + '</a>').join('') + '</div></div>' +
      '<div class="card"><h3>حسابات المعاينة</h3>' + (A.live ? '<p class="small muted">لا توجد بيانات تجريبية في الوضع الحقيقي.</p>' : '<p class="small muted">كلمة المرور لكل الحسابات: <b class="ltr">Awan@2026</b></p><div class="small ltr" style="text-align:start;margin-top:8px">admin@awan.demo<br>trainer@awan.demo<br>trainee@awan.demo</div><div class="row" style="margin-top:14px"><button class="btn b-red b-sm" id="clr">حذف البيانات التجريبية</button></div>') + '</div></div>';
    const c = $('#clr'); if (c) c.onclick = async () => { if (!(await A.ask('حذف كل البيانات التجريبية (العملاء والمواعيد والزيارات والمتدربين) من هذا المتصفح؟ يبقى حسابك والدورات.', 'حذف', true))) return; await A.clearSamples(); await refreshUsers(); A.toast('حُذفت البيانات التجريبية'); location.hash = 'home'; };
  };

  function csv(name, headr, rows) {
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1") + '"';
    const s = '﻿' + [headr].concat(rows).map((r) => r.map(q).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    if (!A.live) A.toast('إذا لم يبدأ التنزيل في المعاينة فسيعمل بعد النشر على نطاق أوان');
  }

  async function route() {
    const [h, arg] = A.hashArg().split('/');
    const ev = E() ? E().views : {};
    const allowed = E() ? [].concat(...E().nav().map((g) => g[1].map((n) => n[0]))) : [];
    view = (me.role === 'admin' && NAV.some((n) => n[0] === h)) || allowed.includes(h) ? h : (E() ? 'dash' : 'home'); side();
    const m = $('#main'); m.innerHTML = '<div class="empty">جار التحميل…</div>'; m.onclick = null; scrollTo(0, 0);
    try { await (V[view] || ev[view])(m, arg); } catch (e) { A.fail(e); m.innerHTML = '<div class="card empty"><b>تعذر تحميل هذا القسم</b>' + esc((e && e.message) || '') + '</div>'; }
  }
  window.AwanAdmin = { start: async () => {
    me = await A.require(window.AwanERP ? window.AwanERP.PANEL : ['admin']);
    await A.shell('admin.html');
    if (window.AwanERP) await window.AwanERP.init(me, route);
    [courses] = await Promise.all([A.courses(), refreshUsers()]);
    side.nl = me.role === 'admin' ? (await A.db.list('leads', { eq: { status: 'new' } })).length : 0;
    addEventListener('hashchange', route); route();
  } };
  function V() {}
})();
