/* منصة أوان: وحدات إدارة التدريب (العمليات، التنفيذ، الاعتمادات، المالية، المحاسبة، الموارد البشرية، التقارير)
   تُضاف إلى لوحة التحكم وتعمل على قاعدة البيانات نفسها. */
(function () {
  'use strict';
  const A = window.Awan, esc = A.esc, $ = (s, r) => (r || document).querySelector(s);
  const STAFF = ['admin', 'training_manager', 'coordinator', 'accountant', 'hr_manager'];
  const PANEL = STAFF.concat(['trainer', 'client_manager', 'client_coordinator']);
  Object.assign(A.roleName, { training_manager: 'مدير التدريب', coordinator: 'منسق الدورة', accountant: 'المحاسب', hr_manager: 'مدير الموارد البشرية', client_manager: 'مدير مشروع المالك', client_coordinator: 'منسق مشروع المالك' });

  let me = null, perms = {}, cache = {};
  const can = (mod, act) => me && (me.role === 'admin' || !!(perms[mod] && perms[mod]['can_' + (act || 'view')]));
  const isClient = () => me && (me.role === 'client_manager' || me.role === 'client_coordinator');
  const needLive = () => { if (!A.live) throw new Error('هذه العملية تعمل على قاعدة البيانات الحقيقية فقط، وليست متاحة في وضع المعاينة'); };
  const rpc = async (fn, args) => { needLive(); return A.rpc(fn, args); };
  const today = () => new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);

  /* ---------- تنسيق ---------- */
  const hijri = (d) => { try { return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d)); } catch (e) { return ''; } };
  const dual = (d) => d ? A.fmtDate(d) + '<span class="tiny muted" style="display:block">' + esc(hijri(d)) + ' هـ</span>' : '—';
  const sar = (n) => (Number(n) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' ر.س';
  const pct = (n) => (n == null ? '—' : (Number(n) || 0).toFixed(1) + '%');
  const B = (map) => (k) => A.badge(map, k);
  const ST = {
    opp: { spotted: ['رصد', ''], preparing: ['قيد الإعداد', 'bg-a'], submitted: ['مقدمة', 'bg-i'], negotiation: ['تفاوض', 'bg-i'], won: ['ترسية', 'bg-g'], lost: ['لم تُرسَ', 'bg-r'] },
    project: { draft: ['مسودة', 'bg-a'], approved: ['معتمد', 'bg-i'], active: ['قيد التنفيذ', 'bg-g'], closed: ['مغلق', ''], archived: ['مؤرشف', ''] },
    req: { pending: ['بانتظار الاعتماد', 'bg-a'], approved: ['معتمد', 'bg-g'], rejected: ['مرفوض', 'bg-r'], paid: ['مصروف', 'bg-i'], enrolled: ['مسجل', 'bg-i'], draft: ['مسودة', ''] },
    inv: { draft: ['مسودة', ''], issued: ['مصدرة', 'bg-a'], partial: ['محصلة جزئيا', 'bg-i'], paid: ['محصلة', 'bg-g'], cancelled: ['ملغاة', 'bg-r'] },
    quote: { draft: ['مسودة', ''], sent: ['مرسل', 'bg-i'], accepted: ['مقبول', 'bg-g'], rejected: ['مرفوض', 'bg-r'] },
    task: { todo: ['لم تبدأ', ''], doing: ['جارية', 'bg-a'], done: ['منجزة', 'bg-g'] },
    ms: { pending: ['قادمة', ''], done: ['منجزة', 'bg-g'], invoiced: ['مفوترة', 'bg-i'] },
    risk: { low: ['منخفض', 'bg-g'], medium: ['متوسط', 'bg-a'], high: ['مرتفع', 'bg-r'] },
    acc: { active: ['سارٍ', 'bg-g'], renewing: ['قيد التجديد', 'bg-a'], expired: ['منتهٍ', 'bg-r'] },
    emp: { active: ['على رأس العمل', 'bg-g'], on_leave: ['في إجازة', 'bg-a'], terminated: ['منتهية خدمته', 'bg-r'] },
    pay: { draft: ['مسودة', 'bg-a'], approved: ['معتمد', 'bg-i'], paid: ['مصروف', 'bg-g'] }
  };
  const L = {
    sector: { government: 'حكومي', semi_government: 'شبه حكومي', private: 'خاص', nonprofit: 'غير ربحي' },
    oppKind: { competition: 'منافسة', direct: 'تعميد مباشر', renewal: 'تجديد' },
    leave: { annual: 'سنوية', sick: 'مرضية', unpaid: 'بدون راتب', emergency: 'اضطرارية', other: 'أخرى' },
    method: { transfer: 'تحويل بنكي', cash: 'نقدي', card: 'بطاقة', cheque: 'شيك' },
    expense: { general: 'عام', venue: 'قاعات', catering: 'ضيافة', materials: 'مواد تدريبية', travel: 'سفر وتنقل', marketing: 'تسويق' },
    assess: { pre: 'قبلي', post: 'بعدي', survey: 'استبيان' },
    acType: { asset: 'أصول', liability: 'خصوم', equity: 'حقوق ملكية', revenue: 'إيرادات', expense: 'مصروفات' }
  };

  /* ---------- بيانات مرجعية ---------- */
  async function ref(table, force) {
    if (!cache[table] || force) {
      const order = { profiles: ['full_name', 'asc'], courses: ['code', 'asc'], accounts: ['code', 'asc'] }[table] || ['created_at', 'desc'];
      try { cache[table] = await A.db.list(table, { order, limit: 5000 }); } catch (e) { cache[table] = []; }
      cache[table] = cache[table].filter((r) => !r.deleted_at);
    }
    return cache[table];
  }
  const nameOf = (table, id, key) => { const r = (cache[table] || []).find((x) => (x.id || x.code) === id); return r ? (r[key || 'name'] || r.title || r.full_name || r.code) : '—'; };
  const opts = (rows, cur, label, val) => '<option value="">—</option>' + rows.map((r) => { const v = r[val || 'id']; return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(label(r)) + '</option>'; }).join('');
  const mapOpts = (map, cur) => Object.keys(map).map((k) => '<option value="' + esc(k) + '"' + (k === cur ? ' selected' : '') + '>' + esc(Array.isArray(map[k]) ? map[k][0] : map[k]) + '</option>').join('');

  /* ---------- واجهة ---------- */
  const head = (t, p, btns) => '<div class="ph-head"><div><h1>' + esc(t) + '</h1>' + (p ? '<p>' + p + '</p>' : '') + '</div><div class="row">' + (btns || '') + '</div></div>';
  const kpi = (label, val, ic, sub) => '<div class="card kpi"><i>' + A.icon(ic) + '</i><small>' + esc(label) + '</small><b>' + val + '</b>' + (sub ? '<span class="d">' + sub + '</span>' : '') + '</div>';
  const btn = (id, label, cls, ic) => '<button class="btn ' + (cls || 'b-line') + ' b-sm" id="' + id + '">' + (ic ? A.icon(ic) : '') + esc(label) + '</button>';
  const empty = (t) => '<div class="card empty"><b>' + esc(t) + '</b></div>';
  const liveNote = () => A.live ? '' : '<div class="ok-box" style="margin-bottom:14px">وضع المعاينة: الجداول تعمل ببيانات تجريبية في متصفحك. الحسابات الآلية (القيود، الزكاة، الرواتب، رموز الحضور، الاعتماد) تعمل بعد الربط بقاعدة البيانات، وهي مربوطة في النسخة المنشورة.</div>';
  const mdl = (o) => A.modal(o).el;

  /* حقل نموذج: [name, label, type, extra] */
  function field(f, row) {
    const [name, label, type, x] = f; const v = row[name] == null ? '' : row[name];
    const full = x && x.full ? ' full' : '';
    let inp;
    if (type === 'sel') inp = '<select name="' + name + '">' + mapOpts(x.map, v) + '</select>';
    else if (type === 'ref') inp = '<select name="' + name + '"' + (x.req ? ' required' : '') + '>' + opts(x.rows(), v, x.label, x.val) + '</select>';
    else if (type === 'area') inp = '<textarea name="' + name + '" rows="3">' + esc(v) + '</textarea>';
    else if (type === 'bool') inp = '<label class="row"><input type="checkbox" name="' + name + '"' + (v ? ' checked' : '') + '> ' + esc(x && x.text || 'نعم') + '</label>';
    else if (type === 'dt') inp = '<input type="datetime-local" name="' + name + '" value="' + esc(A.toLocalInput(v)) + '">';
    else inp = '<input name="' + name + '" type="' + ({ num: 'number', money: 'number', date: 'date', email: 'email' }[type] || 'text') + '"' + (type === 'money' || type === 'num' ? ' step="any" min="0"' : '') + (x && x.req ? ' required' : '') + ' value="' + esc(type === 'date' && v ? String(v).slice(0, 10) : v) + '">';
    return '<div class="f' + full + '"><label>' + esc(label) + '</label>' + inp + '</div>';
  }
  function readForm(root, fields) {
    const o = A.form(root);
    fields.forEach(([n, , t]) => {
      if (t === 'num' || t === 'money') o[n] = o[n] === '' ? 0 : Number(o[n]);
      if ((t === 'ref' || t === 'date' || t === 'dt') && o[n] === '') o[n] = null;
      if (t === 'dt' && o[n]) o[n] = new Date(o[n]).toISOString();
    });
    return o;
  }
  function editModal(title, fields, row, save, extraActions) {
    row = row || {};
    const md = mdl({ title, wide: fields.length > 4, body: '<form class="fields">' + fields.map((f) => field(f, row)).join('') + '</form>',
      actions: (extraActions || []).concat([{ label: 'إلغاء' }, { label: 'حفظ', cls: 'b-pri', onClick: async (m) => {
        const f = m.querySelector('form'); if (!f.reportValidity()) return false;
        await save(readForm(f, fields)); A.toast('تم الحفظ');
      } }]) });
    return md;
  }

  /* ---------- التصدير والطباعة ---------- */
  function loadJs(src, globalName) {
    if (window[globalName]) return Promise.resolve(window[globalName]);
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = () => res(window[globalName]); s.onerror = () => rej(new Error('تعذر تحميل مكتبة ' + globalName)); document.head.appendChild(s); });
  }
  const XLSX_SRC = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
  const QR_SRC = 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
  async function exportRows(kind, name, header, rows, title) {
    if (kind === 'xlsx') {
      const X = await loadJs(XLSX_SRC, 'XLSX');
      const ws = X.utils.aoa_to_sheet([header].concat(rows)); ws['!cols'] = header.map(() => ({ wch: 22 }));
      const wb = X.utils.book_new(); wb.Workbook = { Views: [{ RTL: true }] }; X.utils.book_append_sheet(wb, ws, 'تقرير'); X.writeFile(wb, name + '.xlsx');
    } else if (kind === 'csv') {
      const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
      download(name + '.csv', '\ufeff' + [header].concat(rows).map((r) => r.map(q).join(',')).join('\r\n'), 'text/csv;charset=utf-8');
    } else {
      const html = await printHtml(title || name, tableHtml(header, rows));
      if (kind === 'doc') download(name + '.doc', html, 'application/msword');
      else openPrint(html);
    }
  }
  function download(name, content, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  const tableHtml = (h, rows) => '<table><thead><tr>' + h.map((x) => '<th>' + esc(x) + '</th>').join('') + '</tr></thead><tbody>' + rows.map((r) => '<tr>' + r.map((c) => '<td>' + esc(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
  async function org() { try { const s = await A.db.get('settings', 'org'); return Object.assign({ name: 'شركة أوان للتدريب والاستشارات المحدودة', cr: '7005381517', vat: '302104125400003' }, s && s.value); } catch (e) { return { name: 'شركة أوان للتدريب والاستشارات المحدودة', cr: '7005381517', vat: '302104125400003' }; } }
  /* كل مطبوعة: الشعار، الختم، التوقيع، اسم المعتمد وصفته */
  async function printHtml(title, body, opt) {
    const o = await org(); opt = opt || {};
    const base = location.href.replace(/[^/]*$/, '');
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(title) + '</title><base href="' + esc(base) + '"><style>' +
      'body{font-family:"IBM Plex Sans Arabic",Tahoma,Arial,sans-serif;color:#0E3B39;margin:28px;font-size:13px}h1{font-size:20px;margin:0 0 4px}' +
      '.hd{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #27BCA8;padding-bottom:12px;margin-bottom:18px}.hd img{height:56px;background:#0E3B39;padding:8px;border-radius:8px}' +
      'table{width:100%;border-collapse:collapse;margin:10px 0}th,td{border:1px solid #cfe6e1;padding:7px 9px;text-align:right}th{background:#EEF9F7}' +
      '.ft{display:flex;justify-content:space-between;align-items:flex-end;margin-top:40px;gap:20px}.sig{text-align:center;min-width:220px}.sig img{max-height:80px}.muted{color:#5b7774;font-size:11px}' +
      '.box{border:1px solid #cfe6e1;border-radius:8px;padding:12px;margin:10px 0}@media print{body{margin:12mm}}</style></head><body>' +
      '<div class="hd"><div><h1>' + esc(title) + '</h1><div class="muted">' + esc(o.name) + ' · س.ت ' + esc(o.cr) + ' · الرقم الضريبي ' + esc(o.vat) + '</div><div class="muted">' + esc(A.fmtDate(new Date())) + ' · ' + esc(hijri(new Date())) + ' هـ</div></div>' + (o.logo ? '<img src="' + esc(o.logo) + '" alt="">' : '') + '</div>' +
      body +
      '<div class="ft"><div>' + (opt.qr || '') + '</div><div class="sig">' + (o.stamp ? '<img src="' + esc(o.stamp) + '" alt="الختم">' : '<div class="muted">الختم</div>') + '</div>' +
      '<div class="sig">' + (o.signature ? '<img src="' + esc(o.signature) + '" alt="التوقيع">' : '<div style="height:50px"></div>') + '<div><b>' + esc(opt.signatory || o.signatory_name || '') + '</b></div><div class="muted">' + esc(opt.signatoryTitle || o.signatory_title || '') + '</div></div></div>' +
      '</body></html>';
  }
  function openPrint(html) {
    const w = window.open('', '_blank'); if (!w) return A.toast('اسمح بالنوافذ المنبثقة للطباعة', true);
    w.document.open(); w.document.write(html); w.document.close(); setTimeout(() => { try { w.focus(); w.print(); } catch (e) {} }, 600);
  }
  const exportBtns = (mod) => can(mod, 'export') || me.role === 'admin' ? '<div class="row" style="gap:6px">' + btn('x-xlsx', 'Excel', 'b-line', 'file') + btn('x-doc', 'Word', 'b-line') + btn('x-pdf', 'PDF / طباعة', 'b-line') + '</div>' : '';
  function wireExport(m, name, title, getter) {
    [['x-xlsx', 'xlsx'], ['x-doc', 'doc'], ['x-pdf', 'pdf']].forEach(([id, k]) => { const b = $('#' + id, m); if (b) b.onclick = () => { const [h, r] = getter(); exportRows(k, name, h, r, title).catch(A.fail); }; });
  }
  async function qrSvg(text, cell) { const Q = await loadJs(QR_SRC, 'qrcode'); const q = Q(0, 'M'); q.addData(unescape(encodeURIComponent(text)), 'Byte'); q.make(); return q.createSvgTag({ cellSize: cell || 4, margin: 2, scalable: true }); }
  /* رمز الفاتورة المبسطة وفق هيئة الزكاة (TLV بترميز Base64) */
  function zatcaTlv(seller, vat, ts, total, vatAmt) {
    const enc = new TextEncoder(); const parts = [];
    [[1, seller], [2, vat], [3, ts], [4, Number(total).toFixed(2)], [5, Number(vatAmt).toFixed(2)]].forEach(([t, v]) => { const b = enc.encode(String(v)); parts.push(t, b.length, ...b); });
    let s = ''; new Uint8Array(parts).forEach((x) => { s += String.fromCharCode(x); }); return btoa(s);
  }

  /* ---------- جدول عام بالبحث والتصفية والتصدير ---------- */
  async function crud(m, cfg) {
    const rows = (await A.db.list(cfg.table, Object.assign({ order: cfg.order || ['created_at', 'desc'], limit: 3000 }, cfg.query || {}))).filter((r) => !r.deleted_at && (!cfg.filter || cfg.filter(r)));
    let q = '', st = '';
    const canAdd = cfg.add !== false && can(cfg.mod, 'create');
    m.innerHTML = head(cfg.title, cfg.desc, exportBtns(cfg.mod) + (cfg.btns || '') + (canAdd ? btn('add', cfg.addLabel || 'إضافة', 'b-pri', 'plus') : '')) + (cfg.note || '') +
      '<div class="row" style="margin-bottom:12px"><input class="in" id="q" placeholder="بحث" style="max-width:300px">' + (cfg.status ? '<select class="in" id="st" style="max-width:200px"><option value="">كل الحالات</option>' + mapOpts(cfg.status.map, '') + '</select>' : '') + '<span class="sp"></span><span class="tiny muted" id="cnt"></span></div><div id="tv"></div>';
    const filt = () => rows.filter((r) => (!st || r[cfg.status.key] === st) && (!q || cfg.cols.map((c) => c[2] ? c[2](r) : r[c[1]]).join(' ').toLowerCase().includes(q)));
    const plain = (s) => String(s == null ? '' : s).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const draw = () => {
      const r = filt(); $('#cnt', m).textContent = r.length + ' سجل';
      $('#tv', m).innerHTML = r.length ? '<div class="tw"><table class="t stack"><thead><tr>' + cfg.cols.map((c) => '<th>' + esc(c[0]) + '</th>').join('') + '<th></th></tr></thead><tbody>' +
        r.map((x) => '<tr data-id="' + esc(x.id || x.code) + '">' + cfg.cols.map((c) => '<td data-l="' + esc(c[0]) + '">' + (c[3] ? c[3](x) : esc(c[2] ? c[2](x) : (x[c[1]] == null ? '—' : x[c[1]]))) + '</td>').join('') +
          '<td class="act">' + (cfg.rowBtns ? cfg.rowBtns(x) : '') + (cfg.edit !== false && can(cfg.mod, 'update') ? '<button class="btn b-soft ib" data-ed title="تعديل">' + A.icon('edit') + '</button>' : '') + (can(cfg.mod, 'delete') && cfg.del !== false ? '<button class="btn b-soft ib" data-del title="حذف">' + A.icon('trash') + '</button>' : '') + '</td></tr>').join('') + '</tbody></table></div>' : empty(cfg.empty || 'لا توجد سجلات بعد');
    };
    draw();
    $('#q', m).oninput = (e) => { q = e.target.value.trim().toLowerCase(); draw(); };
    if (cfg.status) $('#st', m).onchange = (e) => { st = e.target.value; draw(); };
    const save = async (o, old) => { if (!old && cfg.defaults) o = Object.assign({}, cfg.defaults(), o); if (cfg.before) o = await cfg.before(o, old); if (old) await A.db.update(cfg.table, old.id || old.code, o); else await A.db.insert(cfg.table, o); route(); };
    if (canAdd) $('#add', m).onclick = () => editModal(cfg.addLabel || 'إضافة', cfg.fields, cfg.defaults ? cfg.defaults() : {}, (o) => save(o, null));
    $('#tv', m).addEventListener('click', async (e) => {
      const tr = e.target.closest('[data-id]'); if (!tr) return; const x = rows.find((r) => (r.id || r.code) === tr.dataset.id);
      if (e.target.closest('[data-ed]')) return editModal('تعديل', cfg.fields, x, (o) => save(o, x));
      if (e.target.closest('[data-del]')) { if (await A.ask('حذف هذا السجل؟', 'حذف', true)) { if ('deleted_at' in x) await A.db.update(cfg.table, x.id, { deleted_at: new Date().toISOString() }); else await A.db.remove(cfg.table, x.id || x.code); A.toast('تم الحذف'); route(); } return; }
      const b = e.target.closest('[data-act]'); if (b && cfg.onAct) { try { await cfg.onAct(b.dataset.act, x, b); } catch (er) { A.fail(er); } return; }
      if (cfg.open && !e.target.closest('button,a')) cfg.open(x);
    });
    wireExport(m, cfg.table, cfg.title, () => [cfg.cols.map((c) => c[0]), filt().map((x) => cfg.cols.map((c) => plain(c[3] ? c[3](x) : (c[2] ? c[2](x) : x[c[1]]))))]);
    return rows;
  }
  const act = (a, label, cls) => '<button class="btn ' + (cls || 'b-soft') + ' b-sm" data-act="' + a + '">' + esc(label) + '</button>';

  const V = {};

  /* ===================== الرئيسية: لوحة لكل دور ===================== */
  V.dash = async function (m) {
    const role = me.role, out = [];
    const L1 = (t, q) => A.db.list(t, Object.assign({ limit: 3000 }, q || {})).catch(() => []);
    const [pr, op, ss, inv, nom, lv, hr, ex, du, emp, acc] = await Promise.all([
      can('projects') ? L1('projects') : [], can('opportunities') ? L1('opportunities') : [], L1('sessions', { order: ['starts_at', 'asc'] }),
      can('finance') ? L1('invoices') : [], can('nominations') ? L1('nominations') : [], can('hr') ? L1('leave_requests') : [], can('hr_forms') ? L1('hr_requests') : [],
      can('finance') ? L1('expense_requests') : [], (can('finance') || role === 'trainer') ? L1('trainer_dues') : [], can('hr') ? L1('employees') : [], can('accreditations') ? L1('accreditations') : []]);
    const now = new Date().toISOString(), soon = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
    const pend = (a) => a.filter((x) => x.status === 'pending').length;
    if (can('projects')) out.push(kpi(isClient() ? 'مشاريعنا' : 'المشاريع القائمة', A.num(pr.filter((p) => p.status === 'active' || p.status === 'approved').length), 'book', A.num(pr.length) + ' إجمالا'));
    if (can('opportunities')) { const open = op.filter((o) => !['won', 'lost'].includes(o.stage)); out.push(kpi('فرص مفتوحة', A.num(open.length), 'inbox', sar(open.reduce((t, o) => t + Number(o.value || 0), 0)))); }
    const up = ss.filter((s) => (s.ends_at || s.starts_at) >= now && s.status !== 'cancelled' && (role !== 'trainer' || s.trainer_id === me.id));
    out.push(kpi(role === 'trainer' ? 'دوراتي القادمة' : 'الدورات القادمة', A.num(up.length), 'cal'));
    if (can('finance') && !isClient()) { const due = inv.filter((i) => ['issued', 'partial'].includes(i.status)); out.push(kpi('ذمم غير محصلة', sar(due.reduce((t, i) => t + Number(i.total || 0) - Number(i.paid_amount || 0), 0)), 'chart', due.length + ' فاتورة')); }
    if (isClient() && can('finance')) out.push(kpi('فواتير جهتنا', A.num(inv.length), 'file', sar(inv.reduce((t, i) => t + Number(i.total || 0), 0))));
    if (can('nominations')) out.push(kpi('ترشيحات بانتظار المراجعة', A.num(pend(nom)), 'users'));
    if (can('hr')) out.push(kpi('الموظفون', A.num(emp.filter((e) => e.status !== 'terminated').length), 'user', pend(lv) + ' إجازة معلقة'));
    if (role === 'trainer') out.push(kpi('مستحقاتي', sar(du.filter((d) => d.trainer_id === me.id && d.status !== 'paid').reduce((t, d) => t + Number(d.amount || 0), 0)), 'chart'));
    const approvals = pend(lv) + pend(hr) + pend(ex) + pend(du) + pend(nom);
    if (approvals && !isClient() && role !== 'trainer') out.push(kpi('بانتظار قرارك', A.num(approvals), 'check', '<a href="#approvals"><b>صندوق الاعتمادات</b></a>'));
    const expiring = acc.filter((a) => a.expires_on && a.expires_on <= soon && a.status !== 'expired');
    const deadlines = op.filter((o) => o.deadline && o.deadline >= today() && o.deadline <= new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10) && !['won', 'lost', 'submitted'].includes(o.stage));
    m.innerHTML = head('لوحة المعلومات', esc(A.roleName[role] || '') + ' · ' + esc(A.fmtDate(new Date())) + ' · ' + esc(hijri(new Date())) + ' هـ') + liveNote() +
      '<div class="grid g4">' + out.join('') + '</div>' +
      '<div class="grid g2" style="margin-top:18px"><div class="card"><h3>الدورات القادمة</h3>' + (up.length ? up.slice(0, 8).map((s) => '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)"><b>' + esc(s.title || s.course_code) + '</b><span class="sp"></span><span class="tiny muted">' + esc(A.fmtDT(s.starts_at)) + '</span></div>').join('') : '<p class="muted small">لا توجد دورات قادمة</p>') + '</div>' +
      '<div class="card"><h3>تنبيهات</h3>' + (deadlines.map((o) => '<div class="err-box" style="margin-bottom:8px">آخر موعد لتقديم «' + esc(o.title) + '» يوم ' + esc(A.fmtDate(o.deadline)) + (o.prep_owner_id ? ' · المسؤول: ' + esc(nameOf('profiles', o.prep_owner_id, 'full_name')) : '') + '</div>').join('') +
        expiring.map((a) => '<div class="err-box" style="margin-bottom:8px">اعتماد «' + esc(a.body + ' ' + a.program) + '» ينتهي ' + esc(A.fmtDate(a.expires_on)) + '</div>').join('') || '<p class="muted small">لا توجد تنبيهات عاجلة</p>') + '</div></div>';
  };

  /* ===================== صندوق الاعتمادات ===================== */
  const APPROVAL_SRC = [
    ['leave_requests', 'hr', 'طلب إجازة', (r) => nameOf('employees', r.employee_id, 'full_name') + ' · ' + (L.leave[r.kind] || r.kind) + ' · ' + r.days + ' يوم'],
    ['hr_requests', 'hr_forms', 'نموذج موارد بشرية', (r) => (FORMS[r.form_type] || { t: r.form_type }).t + ' · ' + nameOf('employees', r.employee_id, 'full_name')],
    ['expense_requests', 'finance', 'طلب مصروف', (r) => r.title + ' · ' + sar(r.amount)],
    ['trainer_dues', 'finance', 'مستحقات مدرب', (r) => nameOf('profiles', r.trainer_id, 'full_name') + ' · ' + r.days + ' يوم · ' + sar(r.amount)],
    ['nominations', 'nominations', 'ترشيح متدرب', (r) => r.full_name + ' · ' + nameOf('clients', r.client_id)],
    ['course_reports', 'reports', 'تقرير دورة', (r) => nameOf('sessions', r.session_id, 'title')],
    ['owner_requests', 'projects', 'طلب من الجهة المالكة', (r) => r.title + ' · ' + nameOf('projects', r.project_id, 'title')],
    ['projects', 'projects', 'اعتماد مشروع', (r) => (r.number || '') + ' ' + r.title, 'draft']
  ];
  V.approvals = async function (m) {
    await Promise.all(['employees', 'profiles', 'clients', 'sessions', 'projects'].map((t) => ref(t)));
    const lists = await Promise.all(APPROVAL_SRC.map(([t, mod, , , s]) => can(mod, 'approve') ? A.db.list(t, { eq: { status: s || 'pending' }, limit: 500 }).catch(() => []) : []));
    const items = []; lists.forEach((rows, i) => rows.filter((r) => !r.deleted_at).forEach((r) => items.push({ src: APPROVAL_SRC[i], r })));
    items.sort((a, b) => (a.r.created_at < b.r.created_at ? -1 : 1));
    m.innerHTML = head('صندوق الاعتمادات', 'كل ما ينتظر قرارك في مكان واحد. القرار يغير حالة الطلب في وحدته ويُشعر صاحبه.') + liveNote() +
      (items.length ? '<div class="tw"><table class="t stack"><thead><tr><th>النوع</th><th>التفاصيل</th><th>التاريخ</th><th></th></tr></thead><tbody>' + items.map((it, i) =>
        '<tr data-i="' + i + '"><td data-l="النوع">' + A.badge({ x: [it.src[2], 'bg-a'] }, 'x') + '</td><td data-l="التفاصيل">' + esc(it.src[3](it.r)) + '</td><td data-l="التاريخ">' + esc(A.ago(it.r.created_at)) + '</td><td class="act">' + act('ok', 'اعتماد', 'b-pri') + act('no', 'رفض', 'b-red') + '</td></tr>').join('') + '</tbody></table></div>' : empty('لا توجد طلبات بانتظار قرارك'));
    m.onclick = async (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return; const it = items[b.closest('[data-i]').dataset.i];
      const dec = b.dataset.act === 'ok' ? 'approved' : 'rejected';
      const md = mdl({ title: dec === 'approved' ? 'اعتماد' : 'رفض', body: '<div class="f"><label>ملاحظة (اختيارية، تصل لصاحب الطلب)</label><textarea id="nt" rows="3"></textarea></div>', actions: [{ label: 'إلغاء' }, { label: 'تأكيد', cls: dec === 'approved' ? 'b-pri' : 'b-red', onClick: async (mm) => {
        if (A.live) await rpc('decide', { p_table: it.src[0], p_id: it.r.id, p_decision: dec, p_note: $('#nt', mm).value.trim() });
        else await A.db.update(it.src[0], it.r.id, { status: it.src[0] === 'projects' ? (dec === 'approved' ? 'approved' : 'draft') : dec });
        A.toast('تم تسجيل القرار'); route();
      } }] });
      return md;
    };
  };

  /* ===================== العمليات ===================== */
  V.clients = (m) => crud(m, { title: 'الجهات المالكة', desc: 'الجهات المستفيدة وجهات الاتصال فيها.', table: 'clients', mod: 'opportunities', addLabel: 'جهة جديدة',
    cols: [['الجهة', 'name'], ['القطاع', 'sector', (r) => L.sector[r.sector]], ['جهة الاتصال', 'contact_name'], ['الجوال', 'contact_phone'], ['البريد', 'contact_email'], ['المدينة', 'city']],
    fields: [['name', 'اسم الجهة', 'text', { req: true, full: true }], ['sector', 'القطاع', 'sel', { map: L.sector }], ['city', 'المدينة', 'text'], ['contact_name', 'اسم جهة الاتصال', 'text'], ['contact_phone', 'الجوال', 'text'], ['contact_email', 'البريد', 'email'], ['notes', 'ملاحظات', 'area', { full: true }]],
    defaults: () => ({ sector: 'government', city: 'الرياض' }) });

  V.opportunities = async function (m) {
    await Promise.all([ref('clients'), ref('profiles')]);
    const rows = (await A.db.list('opportunities', { order: ['created_at', 'desc'], limit: 2000 })).filter((r) => !r.deleted_at);
    const F = [['title', 'عنوان الفرصة', 'text', { req: true, full: true }], ['client_id', 'الجهة', 'ref', { rows: () => cache.clients, label: (r) => r.name }], ['kind', 'النوع', 'sel', { map: L.oppKind }], ['stage', 'المرحلة', 'sel', { map: ST.opp }],
      ['value', 'القيمة التقديرية (ريال)', 'money'], ['deadline', 'آخر موعد للتقديم', 'date'], ['prep_owner_id', 'الموظف المسؤول عن الإعداد والتقديم', 'ref', { rows: () => cache.profiles.filter((p) => STAFF.includes(p.role)), label: (r) => r.full_name }], ['notes', 'ملاحظات', 'area', { full: true }]];
    const save = async (o, old) => { if (old) await A.db.update('opportunities', old.id, o); else await A.db.insert('opportunities', o); if (o.prep_owner_id && (!old || old.prep_owner_id !== o.prep_owner_id) && A.live) A.toast('سيصل تنبيه موعد التقديم للموظف المسؤول'); route(); };
    m.innerHTML = head('الفرص والمنافسات', 'اسحب البطاقة بين المراحل. الترسية تنشئ المشروع وتنقلك إليه.', exportBtns('opportunities') + (can('opportunities', 'create') ? btn('add', 'فرصة جديدة', 'b-pri', 'plus') : '')) + liveNote() +
      '<div class="kb">' + Object.keys(ST.opp).map((k) => { const r = rows.filter((o) => o.stage === k); return '<div class="col" data-col="' + k + '"><h4>' + A.badge(ST.opp, k) + ' <span class="tiny muted">' + r.length + ' · ' + esc(sar(r.reduce((t, o) => t + Number(o.value || 0), 0))) + '</span></h4>' +
        r.map((o) => '<div class="lead" draggable="true" data-o="' + esc(o.id) + '"><b>' + esc(o.title) + '</b><small>' + esc(nameOf('clients', o.client_id)) + ' · ' + esc(sar(o.value)) + '</small>' + (o.deadline ? '<small' + (o.deadline < today() && !['won', 'lost'].includes(o.stage) ? ' style="color:#c0392b"' : '') + '>آخر موعد ' + esc(A.fmtDate(o.deadline)) + '</small>' : '') + (o.prep_owner_id ? '<small>المسؤول: ' + esc(nameOf('profiles', o.prep_owner_id, 'full_name')) + '</small>' : '') + '</div>').join('') + '</div>'; }).join('') + '</div>';
    if ($('#add', m)) $('#add', m).onclick = () => editModal('فرصة جديدة', F, { stage: 'spotted', kind: 'competition' }, (o) => save(o));
    let drag = null;
    m.addEventListener('dragstart', (e) => { const c = e.target.closest('[data-o]'); if (c) drag = c.dataset.o; });
    m.querySelectorAll('[data-col]').forEach((c) => { c.addEventListener('dragover', (e) => e.preventDefault()); c.addEventListener('drop', async (e) => {
      e.preventDefault(); if (!drag || !can('opportunities', 'update')) return; const st = c.dataset.col;
      try { if (st === 'won') { await award(drag); } else { await A.db.update('opportunities', drag, { stage: st }); route(); } } catch (er) { A.fail(er); }
    }); });
    m.onclick = (e) => { const c = e.target.closest('[data-o]'); if (!c) return; const o = rows.find((r) => r.id === c.dataset.o);
      editModal(o.title, F, o, (x) => save(x, o), o.stage !== 'won' && can('opportunities', 'update') ? [{ label: 'ترسية وإنشاء المشروع', cls: 'b-soft', onClick: () => award(o.id) }] : []); };
    wireExport(m, 'opportunities', 'الفرص والمنافسات', () => [['الفرصة', 'الجهة', 'المرحلة', 'القيمة', 'آخر موعد', 'المسؤول'], rows.map((o) => [o.title, nameOf('clients', o.client_id), ST.opp[o.stage][0], o.value, o.deadline || '', nameOf('profiles', o.prep_owner_id, 'full_name')])]);
  };
  async function award(id) {
    let pid;
    if (A.live) pid = await rpc('award_opportunity', { p_id: id });
    else { const o = await A.db.get('opportunities', id); const p = await A.db.insert('projects', { number: 'PRJ-' + new Date().getFullYear() + '-' + String(Math.floor(Math.random() * 9000) + 1000), client_id: o.client_id, opportunity_id: id, title: o.title, budget: o.value, status: 'draft' }); pid = p.id; await A.db.update('opportunities', id, { stage: 'won', project_id: pid }); }
    A.toast('تمت الترسية وأُنشئ المشروع'); cache.projects = null; location.hash = 'projects/' + pid;
  }

  const projFields = () => [['title', 'اسم المشروع', 'text', { req: true, full: true }], ['client_id', 'الجهة المالكة', 'ref', { rows: () => cache.clients, label: (r) => r.name }], ['status', 'الحالة', 'sel', { map: ST.project }],
    ['start_date', 'البداية', 'date'], ['end_date', 'النهاية', 'date'], ['budget', 'قيمة المشروع (ريال)', 'money'], ['manager_id', 'مدير المشروع', 'ref', { rows: () => cache.profiles.filter((p) => STAFF.includes(p.role)), label: (r) => r.full_name }], ['notes', 'ملاحظات', 'area', { full: true }]];
  V.projects = async function (m, arg) {
    await Promise.all([ref('clients'), ref('profiles')]);
    if (arg) return projectDetail(m, arg);
    await crud(m, { title: isClient() ? 'مشاريعنا' : 'المشاريع', desc: 'دورة حياة المشروع: مسودة، اعتماد، تنفيذ، إغلاق، أرشفة. اضغط على المشروع لفتح تفاصيله.', table: 'projects', mod: 'projects', addLabel: 'مشروع جديد',
      status: { key: 'status', map: ST.project },
      cols: [['الرقم', 'number'], ['المشروع', 'title'], ['الجهة', 'client_id', (r) => nameOf('clients', r.client_id)], ['الفترة', 'start_date', (r) => (r.start_date || '') + (r.end_date ? ' ← ' + r.end_date : '')], ['القيمة', 'budget', (r) => sar(r.budget)], ['الحالة', 'status', (r) => ST.project[r.status][0], (r) => A.badge(ST.project, r.status)]],
      fields: projFields(), defaults: () => ({ status: 'draft' }), before: (o, old) => (old || A.live ? o : Object.assign(o, { number: 'PRJ-' + new Date().getFullYear() + '-' + String(Math.floor(Math.random() * 9000) + 1000) })),
      open: (r) => { location.hash = 'projects/' + r.id; } });
  };
  async function projectDetail(m, id) {
    const p = await A.db.get('projects', id); if (!p) { m.innerHTML = empty('المشروع غير موجود'); return; }
    const [ms, tk, rk, orq, ss, inv] = await Promise.all(['milestones', 'project_tasks', 'risks', 'owner_requests'].map((t) => A.db.list(t, { eq: { project_id: id }, limit: 500 }).catch(() => [])).concat([A.db.list('sessions', { eq: { project_id: id } }).catch(() => []), can('finance') ? A.db.list('invoices', { eq: { project_id: id } }).catch(() => []) : []]));
    let fin = null; if (A.live && can('finance')) { try { fin = await A.rpc('project_financials', { p_project: id }); } catch (e) { fin = null; } }
    if (!fin) fin = { invoiced: inv.filter((i) => !['draft', 'cancelled'].includes(i.status)).reduce((t, i) => t + Number(i.total || 0), 0), collected: inv.reduce((t, i) => t + Number(i.paid_amount || 0), 0), revenue: 0, costs: 0 };
    const next = { draft: null, approved: ['active', 'بدء التنفيذ'], active: ['closed', 'إغلاق المشروع'], closed: ['archived', 'أرشفة'], archived: null }[p.status];
    const sec = (t, key, rows, cols, addF) => '<div class="card"><div class="row"><h3 style="margin:0">' + t + '</h3><span class="sp"></span>' + (can('projects', 'create') && !isClient() ? '<button class="btn b-soft b-sm" data-add="' + key + '">' + A.icon('plus') + 'إضافة</button>' : '') + '</div>' +
      (rows.filter((r) => !r.deleted_at).length ? '<table class="t" style="margin-top:8px"><tbody>' + rows.filter((r) => !r.deleted_at).map((r) => '<tr data-k="' + key + '" data-r="' + esc(r.id) + '">' + cols.map((c) => '<td>' + c(r) + '</td>').join('') + '</tr>').join('') + '</tbody></table>' : '<p class="muted small">لا يوجد</p>') + '</div>';
    m.innerHTML = head((p.number ? p.number + ' · ' : '') + p.title, esc(nameOf('clients', p.client_id)) + ' · ' + A.badge(ST.project, p.status),
      '<a class="btn b-line b-sm" href="#projects">كل المشاريع</a>' + (p.status === 'draft' && !isClient() && can('projects', 'update') ? '<span class="tiny muted">يرسل للاعتماد من صندوق الاعتمادات</span>' : '') + (next && can('projects', 'update') && !isClient() ? btn('nx', next[1], 'b-pri') : '') + (can('projects', 'update') && !isClient() ? btn('ed', 'تعديل', 'b-line', 'edit') : '') + btn('pf', 'الكشف المالي PDF', 'b-line', 'file')) +
      '<div class="grid g4">' + kpi('قيمة المشروع', sar(p.budget), 'chart') + kpi('المفوتر', sar(fin.invoiced), 'file') + kpi('المحصل', sar(fin.collected), 'check') + kpi('صافي النتيجة', sar(Number(fin.revenue) - Number(fin.costs)), 'chart', 'إيرادات ' + sar(fin.revenue) + ' · تكاليف ' + sar(fin.costs)) + '</div>' +
      '<div class="grid g2" style="margin-top:18px">' +
      sec('مراحل الدفع', 'milestones', ms, [(r) => esc(r.title), (r) => esc(r.due_date || ''), (r) => esc(sar(r.amount)), (r) => A.badge(ST.ms, r.status)]) +
      sec('المهام', 'project_tasks', tk, [(r) => esc(r.title), (r) => esc(nameOf('profiles', r.assignee_id, 'full_name')), (r) => esc(r.due_date || ''), (r) => A.badge(ST.task, r.status)]) +
      sec('المخاطر', 'risks', rk, [(r) => esc(r.title), (r) => A.badge(ST.risk, r.level), (r) => esc(r.mitigation)]) +
      sec('طلبات الجهة المالكة', 'owner_requests', orq, [(r) => esc(r.title), (r) => A.badge(ST.req, r.status), (r) => esc(r.decision_note || '')]) +
      '<div class="card"><h3>الدورات التدريبية في المشروع</h3>' + (ss.length ? ss.map((s) => '<div class="row" style="padding:6px 0"><a href="#cohorts/' + esc(s.id) + '"><b>' + esc(s.title || s.course_code) + '</b></a><span class="sp"></span><span class="tiny muted">' + esc(A.fmtDate(s.starts_at)) + '</span></div>').join('') : '<p class="muted small">اربط الدورات بالمشروع من صفحة الدورة</p>') + '</div>' +
      '<div class="card"><h3>الفواتير</h3>' + (inv.length ? inv.map((i) => '<div class="row" style="padding:6px 0"><b>' + esc(i.number || '') + '</b><span class="sp"></span>' + esc(sar(i.total)) + ' ' + A.badge(ST.inv, i.status) + '</div>').join('') : '<p class="muted small">لا توجد فواتير</p>') + '</div></div>';
    const SUB = {
      milestones: [['title', 'المرحلة', 'text', { req: true, full: true }], ['due_date', 'الاستحقاق', 'date'], ['amount', 'المبلغ', 'money'], ['status', 'الحالة', 'sel', { map: ST.ms }]],
      project_tasks: [['title', 'المهمة', 'text', { req: true, full: true }], ['assignee_id', 'المسند إليه', 'ref', { rows: () => cache.profiles.filter((x) => STAFF.includes(x.role)), label: (r) => r.full_name }], ['due_date', 'الموعد', 'date'], ['status', 'الحالة', 'sel', { map: ST.task }]],
      risks: [['title', 'الخطر', 'text', { req: true, full: true }], ['level', 'المستوى', 'sel', { map: ST.risk }], ['status', 'الحالة', 'sel', { map: { open: 'مفتوح', closed: 'مغلق' } }], ['mitigation', 'خطة المعالجة', 'area', { full: true }]],
      owner_requests: [['title', 'الطلب', 'text', { req: true, full: true }], ['body', 'التفاصيل', 'area', { full: true }]]
    };
    const all = { milestones: ms, project_tasks: tk, risks: rk, owner_requests: orq };
    m.onclick = async (e) => {
      const a = e.target.closest('[data-add]'); if (a) return editModal('إضافة', SUB[a.dataset.add], {}, async (o) => { o.project_id = id; await A.db.insert(a.dataset.add, o); route(); });
      const r = e.target.closest('[data-r]'); if (r && can('projects', 'update') && !isClient()) { const k = r.dataset.k, x = all[k].find((y) => y.id === r.dataset.r); return editModal('تعديل', SUB[k], x, async (o) => { await A.db.update(k, x.id, o); route(); }); }
    };
    if ($('#ed', m)) $('#ed', m).onclick = () => editModal('تعديل المشروع', projFields(), p, async (o) => { await A.db.update('projects', id, o); route(); });
    if ($('#nx', m)) $('#nx', m).onclick = async () => { if (!(await A.ask(next[1] + '؟', 'تأكيد'))) return; await A.db.update('projects', id, { status: next[0] }); A.toast('تم تحديث حالة المشروع'); route(); };
    $('#pf', m).onclick = async () => openPrint(await printHtml('الكشف المالي للمشروع ' + (p.number || ''), '<div class="box"><b>' + esc(p.title) + '</b><br>الجهة: ' + esc(nameOf('clients', p.client_id)) + '</div>' +
      tableHtml(['البند', 'المبلغ'], [['قيمة المشروع', sar(p.budget)], ['إجمالي المفوتر', sar(fin.invoiced)], ['إجمالي المحصل', sar(fin.collected)], ['المتبقي للتحصيل', sar(fin.invoiced - fin.collected)], ['الإيرادات المرحلة', sar(fin.revenue)], ['التكاليف المرحلة', sar(fin.costs)], ['صافي النتيجة', sar(fin.revenue - fin.costs)]]) +
      '<h3>الفواتير</h3>' + tableHtml(['الرقم', 'التاريخ', 'الإجمالي', 'المحصل', 'الحالة'], inv.map((i) => [i.number || '', i.issue_date, sar(i.total), sar(i.paid_amount), ST.inv[i.status][0]]))));
  }

  /* التقويم الشهري لأيام الدورات */
  V.calendar = async function (m, arg) {
    const base = arg ? new Date(arg + '-01T12:00:00') : new Date(); base.setDate(1);
    const y = base.getFullYear(), mo = base.getMonth();
    const from = new Date(y, mo, 1).toISOString(), to = new Date(y, mo + 1, 1).toISOString();
    const [days, ss] = await Promise.all([A.db.list('session_days', { gte: { starts_at: from }, lte: { starts_at: to }, limit: 3000 }).catch(() => []), A.db.list('sessions', { limit: 3000 })]);
    await ref('profiles');
    const items = days.length ? days.map((d) => ({ date: d.day_date, s: ss.find((x) => x.id === d.session_id) || {}, t: d.trainer_id })) :
      ss.filter((s) => s.starts_at >= from && s.starts_at < to).map((s) => ({ date: s.starts_at.slice(0, 10), s, t: s.trainer_id }));
    const mine = me.role === 'trainer' ? items.filter((i) => i.t === me.id) : items;
    const first = new Date(y, mo, 1).getDay(), n = new Date(y, mo + 1, 0).getDate();
    const p2 = (x) => String(x).padStart(2, '0'), key = (d) => y + '-' + p2(mo + 1) + '-' + p2(d);
    const prev = new Date(y, mo - 1, 1), nx = new Date(y, mo + 1, 1);
    let cells = ''; for (let i = 0; i < first; i++) cells += '<div></div>';
    for (let d = 1; d <= n; d++) { const wd = new Date(y, mo, d).getDay(); const it = mine.filter((i) => i.date === key(d));
      cells += '<div class="card" style="min-height:92px;padding:8px;' + (wd === 5 || wd === 6 ? 'background:var(--mist,#f3f6f6)' : '') + '"><b class="tiny">' + d + '</b>' + it.map((i) => '<a href="#cohorts/' + esc(i.s.id || '') + '" class="badge bg-i" style="display:block;margin-top:4px;white-space:normal">' + esc(i.s.title || i.s.course_code || '') + '</a>').join('') + '</div>'; }
    m.innerHTML = head('التقويم', new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', { month: 'long', year: 'numeric' }).format(base) + ' · ' + esc(hijri(base)), '<a class="btn b-line b-sm" href="#calendar/' + prev.getFullYear() + '-' + p2(prev.getMonth() + 1) + '">السابق</a><a class="btn b-line b-sm" href="#calendar/' + nx.getFullYear() + '-' + p2(nx.getMonth() + 1) + '">التالي</a>') +
      '<div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px">' + ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'].map((d) => '<div class="tiny muted" style="text-align:center"><b>' + d + '</b></div>').join('') + cells + '</div><p class="tiny muted" style="margin-top:8px">الجمعة والسبت عطلة نهاية الأسبوع ولا تُجدول فيهما أيام تدريب.</p>';
  };

  /* ===================== التنفيذ ===================== */
  V.trainerProfiles = async function (m) {
    await ref('profiles', true);
    const tps = await A.db.list('trainer_profiles', { limit: 2000 }).catch(() => []);
    const trs = cache.profiles.filter((p) => p.role === 'trainer');
    m.innerHTML = head('ملفات المدربين', 'سعر اليوم والتخصصات والتقييم، وتُستخدم في ترشيح المدرب الأنسب وحساب أتعابه.', btn('sg', 'ترشيح مدرب لفترة', 'b-pri', 'search')) +
      (trs.length ? '<div class="tw"><table class="t stack"><thead><tr><th>المدرب</th><th>التخصص</th><th>التخصصات (تصنيفات)</th><th>سعر اليوم</th><th>التقييم</th><th></th></tr></thead><tbody>' + trs.map((u) => { const t = tps.find((x) => x.user_id === u.id) || {}; return '<tr data-u="' + esc(u.id) + '"><td data-l="المدرب"><b>' + esc(u.full_name) + '</b></td><td data-l="التخصص">' + esc(u.specialty) + '</td><td data-l="التخصصات">' + esc((t.specialties || []).join('، ')) + '</td><td data-l="سعر اليوم">' + esc(sar(t.day_rate)) + '</td><td data-l="التقييم">' + esc(Number(t.rating || 0).toFixed(1)) + ' / 5</td><td class="act">' + (can('programs', 'update') ? '<button class="btn b-soft ib" data-ed>' + A.icon('edit') + '</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>' : empty('أضف المدربين من قسم «المدربون» أولا'));
    m.onclick = (e) => { const r = e.target.closest('[data-u]'); if (!r || !e.target.closest('[data-ed]')) return; const t = tps.find((x) => x.user_id === r.dataset.u) || {};
      editModal('ملف المدرب', [['day_rate', 'سعر اليوم (ريال)', 'money'], ['specialties', 'رموز التصنيفات مفصولة بفاصلة (مثل M, IT, FA)', 'text', { full: true }], ['rating', 'التقييم من 5', 'num'], ['notes', 'ملاحظات', 'area', { full: true }]], Object.assign({}, t, { specialties: (t.specialties || []).join(', ') }), async (o) => {
        o.specialties = String(o.specialties || '').split(/[,،]/).map((s) => s.trim().toUpperCase()).filter(Boolean); o.rating = Math.min(5, Number(o.rating) || 0);
        if (t.user_id) await A.db.update('trainer_profiles', t.user_id, o); else { o.user_id = r.dataset.u; await A.db.insert('trainer_profiles', o); } route(); }); };
    $('#sg', m).onclick = () => { const md = mdl({ title: 'ترشيح المدرب الأنسب', body: '<form class="fields"><div class="f"><label>رمز التصنيف</label><input name="cat" placeholder="M"></div><div class="f"><label>من</label><input type="datetime-local" name="s" required></div><div class="f"><label>إلى</label><input type="datetime-local" name="e" required></div></form><div id="res" style="margin-top:12px"></div>', actions: [{ label: 'إغلاق' }, { label: 'اعرض المتاحين', cls: 'b-pri', onClick: async (mm) => {
      const o = A.form(mm.querySelector('form')); if (!o.s || !o.e) { A.toast('حدد الفترة', true); return false; }
      const list = await rpc('suggest_trainers', { p_cat: o.cat.toUpperCase(), p_start: new Date(o.s).toISOString(), p_end: new Date(o.e).toISOString() });
      $('#res', mm).innerHTML = list.length ? '<table class="t"><thead><tr><th>المدرب</th><th>مطابق للتخصص</th><th>التقييم</th><th>سعر اليوم</th></tr></thead><tbody>' + list.map((x) => '<tr><td>' + esc(x.name) + '</td><td>' + (x.match ? 'نعم' : '—') + '</td><td>' + esc(x.rating) + '</td><td>' + esc(sar(x.day_rate)) + '</td></tr>').join('') + '</tbody></table>' : '<p class="muted">لا يوجد مدرب متاح في هذه الفترة</p>';
      return false; } }] }); return md; };
  };

  V.halls = (m) => crud(m, { title: 'القاعات', desc: 'القاعات وسعتها، ويُمنع حجز القاعة نفسها في وقتين متداخلين.', table: 'halls', mod: 'cohorts', addLabel: 'قاعة جديدة',
    cols: [['القاعة', 'name'], ['السعة', 'capacity'], ['الموقع', 'location']], fields: [['name', 'اسم القاعة', 'text', { req: true }], ['capacity', 'السعة', 'num'], ['location', 'الموقع', 'text', { full: true }]], defaults: () => ({ capacity: 25 }) });

  /* الدورات التدريبية (الدفعات): تفاصيل الدفعة، توليد الأيام، QR، الاختبارات، التقرير */
  V.cohorts = async function (m, arg) {
    await Promise.all([ref('profiles'), ref('projects'), ref('halls'), ref('clients')]);
    if (arg) return cohortDetail(m, arg);
    let ss = await A.db.list('sessions', { order: ['starts_at', 'desc'], limit: 3000 });
    if (me.role === 'trainer') ss = ss.filter((s) => s.trainer_id === me.id);
    if (me.role === 'coordinator') ss = ss.filter((s) => !s.coordinator_id || s.coordinator_id === me.id);
    m.innerHTML = head(me.role === 'trainer' || me.role === 'coordinator' ? 'دوراتي' : 'الدورات التدريبية', 'كل دفعة: موعدها ومدربها وقاعتها ومشروعها. اضغط الدفعة للجدولة والحضور والاختبارات والتقرير. لإضافة دفعة جديدة استخدم «المواعيد القادمة».', exportBtns('cohorts')) +
      (ss.length ? '<div class="tw"><table class="t stack"><thead><tr><th>الدورة</th><th>البداية</th><th>المدرب</th><th>القاعة</th><th>المشروع</th><th>الحالة</th></tr></thead><tbody>' + ss.map((s) => '<tr data-s="' + esc(s.id) + '" style="cursor:pointer"><td data-l="الدورة"><b>' + esc(s.title || s.course_code) + '</b><div class="tiny muted">' + esc(s.course_code) + '</div></td><td data-l="البداية">' + dual(s.starts_at) + '</td><td data-l="المدرب">' + esc(nameOf('profiles', s.trainer_id, 'full_name')) + '</td><td data-l="القاعة">' + esc(s.hall_id ? nameOf('halls', s.hall_id) : (A.modeName[s.mode] || '')) + '</td><td data-l="المشروع">' + esc(s.project_id ? nameOf('projects', s.project_id, 'title') : '—') + '</td><td data-l="الحالة">' + A.badge(A.sessionStatus, s.status) + '</td></tr>').join('') + '</tbody></table></div>' : empty('لا توجد دورات'));
    m.onclick = (e) => { const r = e.target.closest('[data-s]'); if (r) location.hash = 'cohorts/' + r.dataset.s; };
    wireExport(m, 'cohorts', 'الدورات التدريبية', () => [['الدورة', 'الرمز', 'البداية', 'المدرب', 'المشروع', 'الحالة'], ss.map((s) => [s.title || '', s.course_code, s.starts_at, nameOf('profiles', s.trainer_id, 'full_name'), nameOf('projects', s.project_id, 'title'), (A.sessionStatus[s.status] || [s.status])[0]])]);
  };
  async function cohortDetail(m, id) {
    const s = await A.db.get('sessions', id); if (!s) { m.innerHTML = empty('الدفعة غير موجودة'); return; }
    const [days, en, att, asm, rep, nom] = await Promise.all([A.db.list('session_days', { eq: { session_id: id }, order: ['day_date', 'asc'] }).catch(() => []), A.db.list('enrollments', { eq: { session_id: id } }).catch(() => []), A.db.list('attendance', { eq: { session_id: id }, limit: 5000 }).catch(() => []),
      A.db.list('assessments', { eq: { session_id: id } }).catch(() => []), A.db.list('course_reports', { eq: { session_id: id } }).catch(() => []), can('nominations') ? A.db.list('nominations', { eq: { session_id: id } }).catch(() => []) : []]);
    await ref('profiles');
    const canOp = can('cohorts', 'update') || s.trainer_id === me.id;
    const report = rep[0];
    m.innerHTML = head(s.title || s.course_code, esc(s.course_code) + ' · ' + A.badge(A.sessionStatus, s.status) + ' · المدرب: ' + esc(nameOf('profiles', s.trainer_id, 'full_name')),
      '<a class="btn b-line b-sm" href="#cohorts">كل الدورات</a>' + (can('cohorts', 'update') ? btn('link', 'المشروع والقاعة والمنسق', 'b-line', 'edit') + btn('gen', 'توليد الأيام', 'b-line', 'cal') : '') + (canOp ? btn('qr', 'رمز الحضور QR', 'b-pri', 'key') : '') + btn('att', 'سجل الحضور', 'b-line', 'file')) + liveNote() +
      '<div class="grid g4">' + kpi('المسجلون', A.num(en.length), 'users') + kpi('أيام التدريب', A.num(days.length), 'cal') + kpi('سجلات الحضور', A.num(att.length), 'check') + kpi('الاختبارات', A.num(asm.length), 'quiz') + '</div>' +
      '<div class="grid g2" style="margin-top:18px"><div class="card"><h3>الأيام</h3>' + (days.length ? '<table class="t"><tbody>' + days.map((d) => '<tr><td>' + dual(d.day_date) + '</td><td>' + esc(A.fmtTime(d.starts_at)) + ' - ' + esc(A.fmtTime(d.ends_at)) + '</td><td>' + att.filter((a) => a.day_date === d.day_date).length + ' حاضر</td></tr>').join('') + '</tbody></table>' : '<p class="muted small">لم تُولَّد الأيام بعد. اضغط «توليد الأيام».</p>') + '</div>' +
      '<div class="card"><div class="row"><h3 style="margin:0">الاختبارات والاستبيانات</h3><span class="sp"></span>' + (can('assessments', 'create') || s.trainer_id === me.id ? '<button class="btn b-soft b-sm" id="na">' + A.icon('plus') + 'اختبار</button>' : '') + '</div>' +
        (asm.length ? asm.map((a) => '<div class="row" style="padding:8px 0;border-bottom:1px solid var(--line)"><b>' + esc(a.title) + '</b> <span class="badge">' + esc(L.assess[a.kind]) + '</span><span class="sp"></span><span class="tiny muted">' + a.question_ids.length + ' سؤال · ' + a.duration_min + ' دقيقة</span><button class="btn b-soft b-sm" data-lnk="' + esc(a.id) + '">رابط المتدرب</button></div>').join('') : '<p class="muted small">لا توجد اختبارات</p>') + '</div>' +
      '<div class="card"><div class="row"><h3 style="margin:0">تقرير الدورة</h3><span class="sp"></span>' + (report ? A.badge(ST.req, report.status) : '') + '</div>' +
        (can('reports', 'create') || s.trainer_id === me.id ? '<div class="row" style="margin-top:10px;gap:8px">' + btn('rp', report ? 'تحديث التقرير' : 'إعداد التقرير', 'b-pri') + (report && report.status === 'draft' ? btn('rs', 'إرسال للاعتماد', 'b-line') : '') + (report ? btn('rpp', 'طباعة التقرير', 'b-line', 'file') : '') + '</div>' : '') +
        (report ? '<p class="small" style="margin-top:10px">' + esc(report.summary) + '</p>' : '<p class="muted small">بعد انتهاء الدورة: يُحسب الحضور ومتوسط القبلي والبعدي والتقييم تلقائيا.</p>') + '</div>' +
      '<div class="card"><h3>الترشيحات</h3>' + (nom.length ? nom.map((n) => '<div class="row" style="padding:6px 0"><b>' + esc(n.full_name) + '</b><span class="tiny muted">' + esc(nameOf('clients', n.client_id)) + '</span><span class="sp"></span>' + A.badge(ST.req, n.status) + '</div>').join('') : '<p class="muted small">لا توجد ترشيحات لهذه الدفعة</p>') + '</div></div>';
    const on = (sel, fn) => { const b = $(sel, m); if (b) b.onclick = () => fn().catch(A.fail); };
    on('#link', async () => { editModal('ربط الدفعة', [['project_id', 'المشروع', 'ref', { rows: () => cache.projects, label: (r) => (r.number || '') + ' ' + r.title }], ['hall_id', 'القاعة', 'ref', { rows: () => cache.halls, label: (r) => r.name + ' (' + r.capacity + ')' }], ['coordinator_id', 'منسق الدورة', 'ref', { rows: () => cache.profiles.filter((p) => p.role === 'coordinator' || p.role === 'training_manager'), label: (r) => r.full_name }]], s, async (o) => { await A.db.update('sessions', id, o); route(); }); });
    on('#gen', async () => { const d0 = s.starts_at ? s.starts_at.slice(0, 10) : today();
      mdl({ title: 'توليد أيام الدفعة', body: '<form class="fields"><div class="f"><label>أول يوم</label><input type="date" name="d" value="' + d0 + '" required></div><div class="f"><label>عدد الأيام</label><input type="number" name="n" value="5" min="1" max="60" required></div><div class="f"><label>من الساعة</label><input type="time" name="a" value="09:00"></div><div class="f"><label>إلى الساعة</label><input type="time" name="b" value="13:00"></div></form><p class="tiny muted">تُتخطى الجمعة والسبت. إذا كان المدرب أو القاعة محجوزين يُرفض التوليد وتظهر البدائل المتاحة.</p>',
        actions: [{ label: 'إلغاء' }, { label: 'توليد', cls: 'b-pri', onClick: async (mm) => { const o = A.form(mm.querySelector('form')); const r = await rpc('generate_session_days', { p_session: id, p_first: o.d, p_days: Number(o.n), p_from: o.a, p_to: o.b }); A.toast('تم توليد ' + r.days + ' أيام'); route(); } }] }); });
    on('#qr', () => qrScreen(s));
    on('#att', async () => { const h = ['المتدرب'].concat(days.map((d) => d.day_date)).concat(['نسبة الحضور']);
      const rows = en.map((e) => { const mine = att.filter((a) => a.user_id === e.user_id); const marks = days.map((d) => mine.some((a) => a.day_date === d.day_date) ? '✓' : '✗'); return [nameOf('profiles', e.user_id, 'full_name')].concat(marks).concat([days.length ? Math.round(marks.filter((x) => x === '✓').length * 100 / days.length) + '%' : '—']); });
      mdl({ title: 'سجل الحضور', wide: true, body: '<div class="tw">' + tableHtml(h, rows).replace('<table>', '<table class="t">') + '</div>', actions: [{ label: 'Excel', onClick: () => exportRows('xlsx', 'attendance', h, rows) }, { label: 'طباعة', cls: 'b-pri', onClick: () => exportRows('pdf', 'attendance', h, rows, 'سجل حضور ' + (s.title || s.course_code)) }] }); });
    on('#na', async () => { const qb = (await A.db.list('question_bank', { eq: { course_code: s.course_code }, limit: 500 }).catch(() => [])).filter((q) => !q.deleted_at);
      mdl({ title: 'اختبار جديد', wide: true, body: '<form class="fields"><div class="f full"><label>العنوان</label><input name="title" required value="اختبار بعدي"></div><div class="f"><label>النوع</label><select name="kind">' + mapOpts(L.assess, 'post') + '</select></div><div class="f"><label>المدة بالدقائق</label><input type="number" name="duration_min" value="20" min="1"></div><div class="f full"><label>الأسئلة من بنك أسئلة الدورة ' + esc(s.course_code) + '</label>' + (qb.length ? qb.map((q) => '<label class="row"><input type="checkbox" name="q_' + esc(q.id) + '" checked> ' + esc(q.question) + '</label>').join('') : '<p class="muted small">لا توجد أسئلة. أضفها من «بنك الأسئلة».</p>') + '</div></form>',
        actions: [{ label: 'إلغاء' }, { label: 'حفظ', cls: 'b-pri', onClick: async (mm) => { const o = A.form(mm.querySelector('form')); const ids = Object.keys(o).filter((k) => k.startsWith('q_') && o[k]).map((k) => k.slice(2)); if (!ids.length) { A.toast('اختر سؤالا واحدا على الأقل', true); return false; }
          await A.db.insert('assessments', { session_id: id, title: o.title, kind: o.kind, duration_min: Number(o.duration_min) || 20, question_ids: ids }); route(); } }] }); });
    m.querySelectorAll('[data-lnk]').forEach((b) => { b.onclick = () => { const u = location.href.replace(/[^/]*$/, '') + 'exam.html?id=' + b.dataset.lnk; navigator.clipboard && navigator.clipboard.writeText(u); A.toast('نُسخ رابط الاختبار للمتدربين'); }; });
    on('#rp', async () => { let st = {}; if (A.live) st = await A.rpc('cohort_stats', { p_session: id }) || {};
      const body = '<div class="grid g4">' + kpi('الحضور', pct(st.attendance_rate), 'check') + kpi('متوسط القبلي', pct(st.avg_pre), 'quiz') + kpi('متوسط البعدي', pct(st.avg_post), 'quiz') + kpi('التقييم', st.rating == null ? '—' : st.rating + ' / 5', 'chart') + '</div>' +
        '<form class="fields" style="margin-top:12px"><div class="f full"><label>ملخص التنفيذ</label><textarea name="summary" rows="4">' + esc(report ? report.summary : '') + '</textarea></div><div class="f full"><label>التوصيات</label><textarea name="recommendations" rows="3">' + esc(report ? report.recommendations : '') + '</textarea></div></form>';
      mdl({ title: 'تقرير الدورة', wide: true, body, actions: [{ label: 'إلغاء' }, { label: 'حفظ مسودة', cls: 'b-pri', onClick: async (mm) => { const o = A.form(mm.querySelector('form')); o.stats = st;
        if (report) await A.db.update('course_reports', report.id, o); else await A.db.insert('course_reports', Object.assign(o, { session_id: id, status: 'draft' })); route(); } }] }); });
    on('#rs', async () => { await A.db.update('course_reports', report.id, { status: 'pending' }); A.toast('أُرسل التقرير للاعتماد'); route(); });
    on('#rpp', async () => { const st = report.stats || {};
      openPrint(await printHtml('تقرير دورة: ' + (s.title || s.course_code), '<div class="box">الدورة: <b>' + esc(s.title || s.course_code) + '</b> (' + esc(s.course_code) + ')<br>المدرب: ' + esc(nameOf('profiles', s.trainer_id, 'full_name')) + '<br>الفترة: ' + esc(A.fmtDate(s.starts_at)) + ' - ' + esc(A.fmtDate(s.ends_at)) + '<br>الحالة: ' + esc(ST.req[report.status][0]) + '</div>' +
        tableHtml(['المؤشر', 'القيمة'], [['عدد المسجلين', st.enrolled || en.length], ['أيام التدريب', st.days || days.length], ['نسبة الحضور', pct(st.attendance_rate)], ['متوسط الاختبار القبلي', pct(st.avg_pre)], ['متوسط الاختبار البعدي', pct(st.avg_post)], ['تقييم المتدربين', st.rating == null ? '—' : st.rating + ' / 5']]) +
        '<h3>ملخص التنفيذ</h3><div class="box">' + esc(report.summary) + '</div><h3>التوصيات</h3><div class="box">' + esc(report.recommendations) + '</div>')); });
  }
  /* شاشة رمز الحضور: يتجدد كل 30 ثانية */
  async function qrScreen(s) {
    let timer = null;
    const md = A.modal({ title: 'حضور: ' + (s.title || s.course_code), wide: true, body: '<div style="text-align:center"><div id="qrbox" style="max-width:340px;margin:0 auto"></div><p class="small" id="qrt"></p><p class="tiny muted">يمسح المتدرب الرمز بكاميرا الجوال وهو مسجل الدخول. الرمز يتغير كل 30 ثانية، والرمز المنسوخ من جلسة أخرى أو المنتهي يُرفض.</p></div>', onClose: () => clearTimeout(timer) });
    const tick = async () => {
      try {
        const t = await rpc('qr_token', { p_session: s.id });
        const url = location.href.replace(/[^/]*$/, '') + 'checkin.html?s=' + s.id + '&w=' + t.w + '&t=' + t.t;
        $('#qrbox', md.el).innerHTML = await qrSvg(url, 8); $('#qrt', md.el).textContent = 'يتجدد خلال ' + t.ttl + ' ثانية';
        timer = setTimeout(tick, Math.max(2, t.ttl) * 1000);
      } catch (e) { $('#qrbox', md.el).innerHTML = '<div class="err-box">' + esc(e.message) + '</div>'; }
    };
    tick();
  }

  V.nominations = async function (m) {
    await Promise.all([ref('clients'), ref('projects')]); const ss = (await A.db.list('sessions', { order: ['starts_at', 'desc'], limit: 2000 })).filter((x) => x.status !== 'cancelled');
    const F = [['full_name', 'اسم المتدرب', 'text', { req: true }], ['national_id', 'رقم الهوية', 'text'], ['phone', 'الجوال', 'text'], ['email', 'البريد', 'email'], ['job_title', 'المسمى الوظيفي', 'text'],
      ['session_id', 'الدفعة', 'ref', { rows: () => ss, label: (r) => (r.title || r.course_code) + ' · ' + A.fmtDate(r.starts_at), req: true }]].concat(isClient() ? [] : [['client_id', 'الجهة', 'ref', { rows: () => cache.clients, label: (r) => r.name }], ['project_id', 'المشروع', 'ref', { rows: () => cache.projects, label: (r) => r.title }]]);
    const rows = await crud(m, { title: isClient() ? 'الدورات والترشيح' : 'الترشيح والتسجيل', desc: 'الجهة المالكة ترشح متدربيها، ثم يراجع المنسق الترشيح فيُسجَّل المتدرب. البيانات الشخصية تظهر لمن يحتاجها فقط.', table: 'nominations', mod: 'nominations', addLabel: 'ترشيح متدرب',
      status: { key: 'status', map: ST.req }, btns: can('nominations', 'create') ? btn('imp', 'استيراد Excel', 'b-line', 'file') : '',
      cols: [['المتدرب', 'full_name'], ['الهوية', 'national_id', (r) => r.national_id ? r.national_id.replace(/^(\d{2})\d+(\d{2})$/, '$1••••••$2') : ''], ['الجوال', 'phone'], ['الدفعة', 'session_id', (r) => { const s = ss.find((x) => x.id === r.session_id); return s ? (s.title || s.course_code) : '—'; }], ['الجهة', 'client_id', (r) => nameOf('clients', r.client_id)], ['الحالة', 'status', (r) => ST.req[r.status][0], (r) => A.badge(ST.req, r.status)]],
      fields: F, before: (o) => { if (isClient()) o.client_id = me.client_id; return o; },
      rowBtns: (r) => r.status === 'approved' && can('nominations', 'approve') && !isClient() ? act('enr', 'تسجيل في الدفعة', 'b-pri') : '',
      onAct: async (a, r) => { if (a !== 'enr') return; await enrollNominee(r, ss); } });
    const ib = $('#imp', m); if (ib) ib.onclick = () => importNominations(ss, rows);
  };
  async function enrollNominee(r, ss) {
    const s = ss.find((x) => x.id === r.session_id); if (!s) throw new Error('الدفعة غير موجودة');
    if (!r.email) throw new Error('أضف بريد المتدرب ليكون اسم الدخول لحسابه');
    const users = await ref('profiles', true); let u = users.find((x) => String(x.email).toLowerCase() === r.email.toLowerCase()); let pw = null;
    if (!u) { pw = A.genPassword(); u = await A.admin.createUser({ full_name: r.full_name, email: r.email, phone: r.phone, role: 'trainee', password: pw }); }
    await A.db.insert('enrollments', { id: A.uid(), user_id: u.id, course_code: s.course_code, session_id: s.id, status: 'active', paid: true, amount: 0 });
    await A.db.update('nominations', r.id, { status: 'enrolled', user_id: u.id });
    mdl({ title: 'تم التسجيل', body: pw ? '<p>أُنشئ حساب للمتدرب. أرسل له بيانات الدخول بنفسك:</p><div class="card ltr" style="margin-top:8px">' + esc(r.email) + '<br>' + esc(pw) + '</div>' : '<p>أضيف التسجيل إلى حساب المتدرب الموجود.</p>', actions: [{ label: 'تم', cls: 'b-pri', onClick: () => route() }] });
  }
  /* استيراد: الأعمدة الاسم، الهوية، الجوال، البريد، المسمى. تُعرض الأخطاء سطرا سطرا */
  function importNominations(ss) {
    mdl({ title: 'استيراد ترشيحات من Excel', wide: true, body: '<p class="small">الأعمدة بالترتيب: الاسم، رقم الهوية، الجوال، البريد، المسمى الوظيفي. السطر الأول عناوين.</p><form class="fields"><div class="f full"><label>الدفعة</label><select name="sid" required>' + opts(ss, '', (r) => (r.title || r.course_code) + ' · ' + A.fmtDate(r.starts_at)) + '</select></div>' + (isClient() ? '' : '<div class="f full"><label>الجهة</label><select name="cid">' + opts(cache.clients, '', (r) => r.name) + '</select></div>') + '<div class="f full"><label>الملف (xlsx أو csv)</label><input type="file" name="file" accept=".xlsx,.xls,.csv" required></div></form><div id="log" style="margin-top:12px"></div>',
      actions: [{ label: 'إغلاق', onClick: () => route() }, { label: 'استيراد', cls: 'b-pri', onClick: async (mm) => {
        const f = mm.querySelector('form'); if (!f.reportValidity()) return false; const o = A.form(f); const file = f.querySelector('[type=file]').files[0];
        const X = await loadJs(XLSX_SRC, 'XLSX'); const wb = X.read(await file.arrayBuffer()); const data = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false }).slice(1).filter((r) => r.some((c) => String(c || '').trim()));
        const ok = [], bad = [];
        data.forEach((r, i) => { const [name, nid, phone, email, job] = r.map((c) => String(c == null ? '' : c).trim()); const errs = [];
          if (!name) errs.push('الاسم مطلوب'); if (nid && !/^[12]\d{9}$/.test(nid)) errs.push('رقم الهوية يجب أن يكون 10 أرقام يبدأ بـ 1 أو 2'); if (phone && !/^(05\d{8}|9665\d{8}|\+9665\d{8})$/.test(phone.replace(/\s/g, ''))) errs.push('الجوال بصيغة 05xxxxxxxx');
          if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) errs.push('البريد غير صحيح');
          if (errs.length) bad.push([i + 2, errs.join('، ')]); else ok.push({ full_name: name, national_id: nid, phone, email, job_title: job, session_id: o.sid, client_id: isClient() ? me.client_id : (o.cid || null), status: 'pending' }); });
        let saved = 0; for (const row of ok) { try { await A.db.insert('nominations', row); saved++; } catch (e) { bad.push(['—', row.full_name + ': ' + e.message]); } }
        $('#log', mm).innerHTML = '<div class="ok-box">أُضيف ' + saved + ' ترشيح من ' + data.length + ' سطر</div>' + (bad.length ? '<table class="t" style="margin-top:8px"><thead><tr><th>السطر</th><th>الخطأ</th></tr></thead><tbody>' + bad.map((b) => '<tr><td>' + esc(b[0]) + '</td><td>' + esc(b[1]) + '</td></tr>').join('') + '</tbody></table>' : '');
        return false; } }] });
  }

  V.qbank = async function (m) {
    const courses = await A.courses();
    await crud(m, { title: 'بنك الأسئلة', desc: 'أسئلة كل دورة. الإجابة الصحيحة لا تظهر للمتدرب، والتصحيح يتم في الخادم.', table: 'question_bank', mod: 'assessments', addLabel: 'سؤال جديد',
      cols: [['الدورة', 'course_code'], ['السؤال', 'question'], ['الخيارات', 'options', (r) => (r.options || []).join(' | ')], ['الإجابة', 'answer', (r) => r.options && r.answer != null ? r.options[r.answer] : '']],
      fields: [['course_code', 'الدورة', 'ref', { rows: () => courses, label: (r) => r.code + ' · ' + r.title, val: 'code', req: true }], ['question', 'السؤال', 'area', { full: true }], ['options', 'الخيارات، كل خيار في سطر', 'area', { full: true }], ['answer', 'رقم الخيار الصحيح (1، 2، 3...)', 'num']],
      before: (o) => { o.options = String(o.options || '').split('\n').map((x) => x.trim()).filter(Boolean); o.answer = o.answer ? Number(o.answer) - 1 : null; o.kind = o.options.length === 2 ? 'truefalse' : 'mcq'; return o; } });
    m.querySelectorAll('[data-ed]').forEach((b) => b.addEventListener('click', () => setTimeout(() => { const t = document.querySelector('.modal textarea[name=options]'); if (t && t.value.startsWith('[')) { try { t.value = JSON.parse(t.value).join('\n'); } catch (e) {} } const a = document.querySelector('.modal input[name=answer]'); if (a && a.value !== '') a.value = Number(a.value) + 1; }, 40), true));
  };

  V.accreditations = (m) => crud(m, { title: 'جهات الاعتماد', desc: 'اعتمادات المنشأة وبرامجها، مع تنبيه قبل الانتهاء بـ 60 يوما في لوحة المعلومات.', table: 'accreditations', mod: 'accreditations', addLabel: 'اعتماد جديد',
    status: { key: 'status', map: ST.acc },
    cols: [['الجهة', 'body'], ['البرنامج', 'program'], ['رقم الاعتماد', 'ref_no'], ['الإصدار', 'issued_on'], ['الانتهاء', 'expires_on', null, (r) => r.expires_on ? dual(r.expires_on) : '—'], ['الحالة', 'status', (r) => ST.acc[r.status][0], (r) => A.badge(ST.acc, r.status)]],
    fields: [['body', 'جهة الاعتماد', 'text', { req: true }], ['program', 'البرنامج أو الشهادة', 'text'], ['ref_no', 'رقم الاعتماد', 'text'], ['status', 'الحالة', 'sel', { map: ST.acc }], ['issued_on', 'تاريخ الإصدار', 'date'], ['expires_on', 'تاريخ الانتهاء', 'date'], ['file_url', 'رابط الشهادة', 'text', { full: true }], ['notes', 'ملاحظات', 'area', { full: true }]],
    defaults: () => ({ status: 'active' }) });

  /* ===================== المالية ===================== */
  /* حاسبة التكاليف: كل بند بالهللة، ثم هامش الربح وضريبة القيمة المضافة 15% */
  function calcCost(i) {
    const n = (k) => Number(i[k]) || 0, r2 = (x) => Math.round(x * 100) / 100;
    const trainer = n('days') * n('trainer_rate'), hall = n('days') * n('hall_rate'), materials = n('trainees') * n('material'), catering = n('trainees') * n('days') * n('catering'), cert = n('trainees') * n('cert'), other = n('other');
    const direct = r2(trainer + hall + materials + catering + cert + other), overhead = r2(direct * n('overhead') / 100), cost = r2(direct + overhead);
    const price = n('margin') >= 100 ? cost : r2(cost / (1 - n('margin') / 100)), vat = r2(price * 0.15);
    return { trainer: r2(trainer), hall: r2(hall), materials: r2(materials), catering: r2(catering), cert: r2(cert), other: r2(other), direct, overhead, cost, price, vat, total: r2(price + vat), per_trainee: n('trainees') ? r2((price + vat) / n('trainees')) : 0, profit: r2(price - cost) };
  }
  A.calcCost = calcCost;
  V.costcalc = async function (m) {
    await Promise.all([ref('projects'), ref('clients')]);
    const saved = (await A.db.list('cost_scenarios', { order: ['created_at', 'desc'], limit: 200 }).catch(() => [])).filter((x) => !x.deleted_at);
    const I = [['trainees', 'عدد المتدربين', 20], ['days', 'عدد الأيام', 5], ['trainer_rate', 'أتعاب المدرب لليوم', 3000], ['hall_rate', 'إيجار القاعة لليوم', 1500], ['material', 'المادة التدريبية للمتدرب', 150], ['catering', 'الضيافة للمتدرب لليوم', 60], ['cert', 'الشهادة للمتدرب', 25], ['other', 'تكاليف أخرى (مقطوعة)', 0], ['overhead', 'المصاريف الإدارية %', 10], ['margin', 'هامش الربح %', 25]];
    m.innerHTML = head('حاسبة التكاليف', 'تسعير دقيق حتى الهللة، ثم إنشاء عرض سعر من النتيجة.') +
      '<div class="grid" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)"><div class="card"><form class="fields" id="cf">' + I.map(([k, l, d]) => '<div class="f"><label>' + esc(l) + '</label><input type="number" step="any" min="0" name="' + k + '" value="' + d + '"></div>').join('') +
      '<div class="f full"><label>المشروع (اختياري)</label><select name="project_id">' + opts(cache.projects, '', (r) => (r.number || '') + ' ' + r.title) + '</select></div></form></div><div class="card" id="out"></div></div>' +
      '<div class="card" style="margin-top:18px"><h3>سيناريوهات محفوظة</h3>' + (saved.length ? '<table class="t"><tbody>' + saved.map((x) => '<tr><td>' + esc(x.title) + '</td><td>' + esc(sar(x.result.total)) + '</td><td>' + esc(A.fmtDate(x.created_at)) + '</td></tr>').join('') + '</tbody></table>' : '<p class="muted small">لا يوجد</p>') + '</div>';
    const f = $('#cf', m);
    const draw = () => { const r = calcCost(A.form(f)); const row = (l, v, b) => '<tr' + (b ? ' style="font-weight:700"' : '') + '><td>' + l + '</td><td style="text-align:left">' + esc(sar(v)) + '</td></tr>';
      $('#out', m).innerHTML = '<h3>النتيجة</h3><table class="t"><tbody>' + row('أتعاب المدرب', r.trainer) + row('القاعة', r.hall) + row('المواد التدريبية', r.materials) + row('الضيافة', r.catering) + row('الشهادات', r.cert) + row('أخرى', r.other) + row('التكلفة المباشرة', r.direct, 1) + row('المصاريف الإدارية', r.overhead) + row('إجمالي التكلفة', r.cost, 1) + row('سعر البيع قبل الضريبة', r.price, 1) + row('ضريبة القيمة المضافة 15%', r.vat) + row('الإجمالي شامل الضريبة', r.total, 1) + row('للمتدرب الواحد', r.per_trainee) + row('صافي الربح', r.profit) + '</tbody></table>' +
        '<div class="row" style="margin-top:12px;gap:8px">' + (can('finance', 'create') ? btn('sv', 'حفظ السيناريو', 'b-line') + btn('mq', 'إنشاء عرض سعر', 'b-pri') : '') + '</div>';
      const sv = $('#sv', m); if (sv) sv.onclick = async () => { const t = prompt('اسم السيناريو', 'سيناريو ' + A.fmtDate(new Date())); if (!t) return; const i = A.form(f); await A.db.insert('cost_scenarios', { title: t, project_id: i.project_id || null, inputs: i, result: r }); A.toast('حُفظ السيناريو'); route(); };
      const mq = $('#mq', m); if (mq) mq.onclick = async () => { const i = A.form(f); const p = cache.projects.find((x) => x.id === i.project_id); const q = await A.db.insert('quotes', { title: 'عرض سعر تدريب ' + (p ? p.title : ''), project_id: p ? p.id : null, client_id: p ? p.client_id : null, subtotal: r.price, vat_rate: 15, status: 'draft', notes: i.trainees + ' متدرب · ' + i.days + ' أيام' }); A.toast('أُنشئ عرض السعر ' + (q.number || '')); location.hash = 'quotes'; };
    };
    f.oninput = draw; draw();
  };

  const vatOf = (r) => Number(r.vat != null ? r.vat : Math.round(Number(r.subtotal || 0) * Number(r.vat_rate || 15)) / 100);
  const totalOf = (r) => Number(r.total != null ? r.total : Number(r.subtotal || 0) + vatOf(r));
  async function printInvoice(inv, kind) {
    const o = await org(); const isInv = kind === 'invoice';
    const ts = new Date(inv.created_at || Date.now()).toISOString();
    const qr = isInv ? '<div style="text-align:center">' + (await qrSvg(zatcaTlv(o.name, o.vat, ts, totalOf(inv), vatOf(inv)), 3)).replace('<svg', '<svg style="width:120px;height:120px"') + '<div class="muted">رمز التحقق (هيئة الزكاة والضريبة والجمارك)</div></div>' : '';
    openPrint(await printHtml(isInv ? 'فاتورة ضريبية ' + (inv.number || '') : 'عرض سعر ' + (inv.number || ''), '<div class="box">العميل: <b>' + esc(nameOf('clients', inv.client_id)) + '</b>' + (inv.project_id ? '<br>المشروع: ' + esc(nameOf('projects', inv.project_id, 'title')) : '') + '<br>التاريخ: ' + esc(inv.issue_date || String(inv.created_at || '').slice(0, 10)) + (inv.due_date ? ' · الاستحقاق: ' + esc(inv.due_date) : '') + (inv.valid_until ? ' · صالح حتى: ' + esc(inv.valid_until) : '') + '</div>' +
      tableHtml(['البيان', 'المبلغ'], [[inv.title || inv.notes || 'خدمات تدريب', sar(inv.subtotal)], ['ضريبة القيمة المضافة ' + (inv.vat_rate || 15) + '%', sar(vatOf(inv))], ['الإجمالي شامل الضريبة', sar(totalOf(inv))]].concat(isInv ? [['المحصل', sar(inv.paid_amount)], ['المتبقي', sar(totalOf(inv) - Number(inv.paid_amount || 0))]] : [])) + (inv.notes ? '<p class="muted">' + esc(inv.notes) + '</p>' : ''), { qr }));
  }
  V.quotes = async function (m) {
    await Promise.all([ref('clients'), ref('projects')]);
    await crud(m, { title: 'عروض الأسعار', table: 'quotes', mod: 'finance', addLabel: 'عرض سعر', status: { key: 'status', map: ST.quote },
      cols: [['الرقم', 'number'], ['العنوان', 'title'], ['العميل', 'client_id', (r) => nameOf('clients', r.client_id)], ['قبل الضريبة', 'subtotal', (r) => sar(r.subtotal)], ['الإجمالي', 'total', (r) => sar(totalOf(r))], ['الحالة', 'status', (r) => ST.quote[r.status][0], (r) => A.badge(ST.quote, r.status)]],
      fields: [['title', 'العنوان', 'text', { req: true, full: true }], ['client_id', 'العميل', 'ref', { rows: () => cache.clients, label: (r) => r.name }], ['project_id', 'المشروع', 'ref', { rows: () => cache.projects, label: (r) => r.title }], ['subtotal', 'المبلغ قبل الضريبة', 'money'], ['status', 'الحالة', 'sel', { map: ST.quote }], ['valid_until', 'صالح حتى', 'date'], ['notes', 'ملاحظات', 'area', { full: true }]],
      defaults: () => ({ status: 'draft' }), rowBtns: (r) => act('pr', 'طباعة') + (r.status === 'accepted' && can('finance', 'create') ? act('inv', 'فاتورة', 'b-pri') : ''),
      onAct: async (a, r) => { if (a === 'pr') return printInvoice(r, 'quote'); if (a === 'inv') { await A.db.insert('invoices', { client_id: r.client_id, project_id: r.project_id, quote_id: r.id, subtotal: r.subtotal, vat_rate: r.vat_rate, status: 'draft', notes: r.title }); A.toast('أُنشئت مسودة الفاتورة'); location.hash = 'invoices'; } } });
  };
  V.invoices = async function (m) {
    await Promise.all([ref('clients'), ref('projects')]);
    await crud(m, { title: isClient() ? 'الفواتير' : 'الفواتير', desc: 'إصدار الفاتورة ينشئ قيدها آليا، والتحصيل ينشئ قيد التحصيل. رمز QR متوافق مع هيئة الزكاة (المرحلة الأولى).', table: 'invoices', mod: 'finance', addLabel: 'فاتورة', add: !isClient(), edit: !isClient(), del: !isClient(),
      status: { key: 'status', map: ST.inv }, note: liveNote(),
      cols: [['الرقم', 'number'], ['العميل', 'client_id', (r) => nameOf('clients', r.client_id)], ['التاريخ', 'issue_date'], ['الإجمالي', 'total', (r) => sar(totalOf(r))], ['المحصل', 'paid_amount', (r) => sar(r.paid_amount)], ['الحالة', 'status', (r) => ST.inv[r.status][0], (r) => A.badge(ST.inv, r.status)]],
      fields: [['client_id', 'العميل', 'ref', { rows: () => cache.clients, label: (r) => r.name, req: true }], ['project_id', 'المشروع', 'ref', { rows: () => cache.projects, label: (r) => r.title }], ['subtotal', 'المبلغ قبل الضريبة', 'money', { req: true }], ['vat_rate', 'نسبة الضريبة %', 'num'], ['issue_date', 'تاريخ الإصدار', 'date'], ['due_date', 'تاريخ الاستحقاق', 'date'], ['notes', 'البيان', 'area', { full: true }]],
      defaults: () => ({ status: 'draft', vat_rate: 15, issue_date: today() }),
      rowBtns: (r) => act('pr', 'طباعة') + (!isClient() && r.status === 'draft' && can('finance', 'update') ? act('iss', 'إصدار', 'b-pri') : '') + (!isClient() && ['issued', 'partial'].includes(r.status) && can('finance', 'create') ? act('pay', 'تحصيل', 'b-pri') : '') + (!isClient() && ['issued', 'partial'].includes(r.status) && can('finance', 'approve') ? act('cn', 'إلغاء', 'b-red') : ''),
      onAct: async (a, r) => {
        if (a === 'pr') return printInvoice(r, 'invoice');
        if (a === 'iss') { if (!(await A.ask('إصدار الفاتورة؟ بعد الإصدار يُرحَّل قيدها ولا تُعدَّل.', 'إصدار'))) return; await A.db.update('invoices', r.id, { status: 'issued' }); A.toast('صدرت الفاتورة ورُحِّل قيدها'); route(); }
        if (a === 'cn') { if (!(await A.ask('إلغاء الفاتورة؟ يُنشأ قيد عكسي.', 'إلغاء الفاتورة', true))) return; await A.db.update('invoices', r.id, { status: 'cancelled' }); route(); }
        if (a === 'pay') editModal('تحصيل الفاتورة ' + (r.number || ''), [['amount', 'المبلغ', 'money', { req: true }], ['paid_on', 'التاريخ', 'date'], ['method', 'الطريقة', 'sel', { map: L.method }], ['ref', 'المرجع', 'text']], { amount: totalOf(r) - Number(r.paid_amount || 0), paid_on: today(), method: 'transfer' }, async (o) => {
          o.invoice_id = r.id; await A.db.insert('payments', o);
          if (!A.live) { const pa = Number(r.paid_amount || 0) + o.amount; await A.db.update('invoices', r.id, { paid_amount: pa, status: pa >= totalOf(r) ? 'paid' : 'partial' }); }
          route(); });
      } });
  };
  V.payments = async function (m) {
    const invs = await A.db.list('invoices', { limit: 5000 }).catch(() => []);
    await crud(m, { title: 'المقبوضات', table: 'payments', mod: 'finance', add: false, edit: false, del: false,
      cols: [['الفاتورة', 'invoice_id', (r) => (invs.find((i) => i.id === r.invoice_id) || {}).number || '—'], ['المبلغ', 'amount', (r) => sar(r.amount)], ['التاريخ', 'paid_on'], ['الطريقة', 'method', (r) => L.method[r.method]], ['المرجع', 'ref']] });
  };
  V.expenses = async function (m) {
    await ref('projects');
    await crud(m, { title: 'طلبات المصروفات', desc: 'يُعتمد الطلب من صندوق الاعتمادات، وعند الصرف يُرحَّل قيده آليا.', table: 'expense_requests', mod: 'finance', addLabel: 'طلب مصروف', status: { key: 'status', map: ST.req },
      cols: [['البيان', 'title'], ['التصنيف', 'category', (r) => L.expense[r.category] || r.category], ['المشروع', 'project_id', (r) => r.project_id ? nameOf('projects', r.project_id, 'title') : '—'], ['المبلغ', 'amount', (r) => sar(r.amount)], ['الحالة', 'status', (r) => ST.req[r.status][0], (r) => A.badge(ST.req, r.status)]],
      fields: [['title', 'البيان', 'text', { req: true, full: true }], ['category', 'التصنيف', 'sel', { map: L.expense }], ['project_id', 'المشروع', 'ref', { rows: () => cache.projects, label: (r) => r.title }], ['amount', 'المبلغ', 'money', { req: true }]],
      defaults: () => ({ category: 'general', status: 'pending' }), edit: false,
      rowBtns: (r) => r.status === 'approved' && can('finance', 'update') ? act('paid', 'تم الصرف', 'b-pri') : '',
      onAct: async (a, r) => { if (a === 'paid') { await A.db.update('expense_requests', r.id, { status: 'paid' }); A.toast('صُرف المصروف ورُحِّل قيده'); route(); } } });
  };
  V.dues = async function (m) {
    await ref('profiles'); const ss = await A.db.list('sessions', { order: ['starts_at', 'desc'], limit: 2000 }); const tps = await A.db.list('trainer_profiles', { limit: 2000 }).catch(() => []);
    await crud(m, { title: me.role === 'trainer' ? 'مستحقاتي' : 'مستحقات المدربين', desc: 'أتعاب المدرب = عدد الأيام × سعر اليوم من ملفه. الاعتماد يُرحِّل الاستحقاق، والصرف يُرحِّل الدفع.', table: 'trainer_dues', mod: 'finance', addLabel: 'استحقاق جديد', status: { key: 'status', map: ST.req },
      filter: me.role === 'trainer' ? (r) => r.trainer_id === me.id : null, edit: false,
      cols: [['المدرب', 'trainer_id', (r) => nameOf('profiles', r.trainer_id, 'full_name')], ['الدفعة', 'session_id', (r) => { const s = ss.find((x) => x.id === r.session_id); return s ? (s.title || s.course_code) : '—'; }], ['الأيام', 'days'], ['سعر اليوم', 'day_rate', (r) => sar(r.day_rate)], ['المبلغ', 'amount', (r) => sar(r.amount != null ? r.amount : r.days * r.day_rate)], ['الحالة', 'status', (r) => ST.req[r.status][0], (r) => A.badge(ST.req, r.status)]],
      fields: [['trainer_id', 'المدرب', 'ref', { rows: () => cache.profiles.filter((p) => p.role === 'trainer'), label: (r) => r.full_name, req: true }], ['session_id', 'الدفعة', 'ref', { rows: () => ss, label: (r) => (r.title || r.course_code) + ' · ' + A.fmtDate(r.starts_at) }], ['days', 'عدد الأيام', 'num', { req: true }], ['day_rate', 'سعر اليوم (يُملأ من ملف المدرب إن تُرك صفرا)', 'money']],
      before: async (o) => { if (!o.day_rate) { const t = tps.find((x) => x.user_id === o.trainer_id); o.day_rate = t ? Number(t.day_rate) : 0; } if (!o.days && o.session_id && A.live) { const d = await A.db.list('session_days', { eq: { session_id: o.session_id } }); o.days = d.length || 1; } o.status = 'pending'; return o; },
      rowBtns: (r) => r.status === 'approved' && can('finance', 'update') ? act('paid', 'تم الصرف', 'b-pri') : '',
      onAct: async (a, r) => { if (a === 'paid') { await A.db.update('trainer_dues', r.id, { status: 'paid' }); route(); } } });
  };

  /* ===================== النظام المحاسبي ===================== */
  V.accounts = (m) => crud(m, { title: 'دليل الحسابات', desc: 'شجرة الحسابات. الحسابات المتداولة تدخل في وعاء الزكاة.', table: 'accounts', mod: 'accounting', addLabel: 'حساب جديد', order: ['code', 'asc'], del: false,
    cols: [['الرمز', 'code'], ['الحساب', 'name', null, (r) => (r.parent_code ? '<span class="muted">' + '— '.repeat(Math.max(0, r.code.replace(/0+$/, '').length - 1)) + '</span>' : '') + '<b>' + esc(r.name) + '</b>'], ['النوع', 'type', (r) => L.acType[r.type]], ['الأب', 'parent_code'], ['متداول', 'current', (r) => r.current ? 'نعم' : 'لا']],
    fields: [['code', 'الرمز', 'text', { req: true }], ['name', 'اسم الحساب', 'text', { req: true }], ['type', 'النوع', 'sel', { map: L.acType }], ['parent_code', 'رمز الحساب الأب', 'text'], ['current', 'متداول', 'bool', { text: 'حساب متداول' }]],
    before: (o) => { if (!o.parent_code) o.parent_code = null; return o; } });

  V.journal = async function (m) {
    const [es, ls, ac] = await Promise.all([A.db.list('journal_entries', { order: ['entry_date', 'desc'], limit: 1000 }).catch(() => []), A.db.list('journal_lines', { limit: 10000 }).catch(() => []), ref('accounts')]);
    const SRC = { manual: 'يدوي', invoice: 'فاتورة', invoice_cancel: 'إلغاء فاتورة', payment: 'تحصيل', expense: 'مصروف', trainer_due: 'استحقاق مدرب', trainer_due_paid: 'صرف مدرب', payroll: 'رواتب', zakat: 'زكاة' };
    m.innerHTML = head('القيود اليومية', 'القيود الآلية تُنشأ من الفواتير والتحصيل والمصروفات ومستحقات المدربين والرواتب. القيد اليدوي يجب أن يتوازن.', exportBtns('accounting') + (can('accounting', 'create') ? btn('mn', 'قيد يدوي', 'b-pri', 'plus') : '')) + liveNote() +
      (es.length ? es.map((e) => { const L2 = ls.filter((l) => l.entry_id === e.id); return '<div class="card" style="margin-bottom:10px"><div class="row"><b>' + esc(e.number || '') + '</b><span class="badge">' + esc(SRC[e.source_type] || e.source_type) + '</span><span class="small">' + esc(e.memo) + '</span><span class="sp"></span><span class="tiny muted">' + esc(e.entry_date) + '</span></div><table class="t" style="margin-top:6px"><tbody>' + L2.map((l) => '<tr><td>' + esc(l.account_code + ' · ' + nameOf('accounts', l.account_code)) + '</td><td style="text-align:left">' + (Number(l.debit) ? esc(sar(l.debit)) : '') + '</td><td style="text-align:left">' + (Number(l.credit) ? esc(sar(l.credit)) : '') + '</td></tr>').join('') + '</tbody></table></div>'; }).join('') : empty('لا توجد قيود بعد'));
    wireExport(m, 'journal', 'القيود اليومية', () => [['رقم القيد', 'التاريخ', 'البيان', 'الحساب', 'مدين', 'دائن'], ls.map((l) => { const e = es.find((x) => x.id === l.entry_id) || {}; return [e.number, e.entry_date, e.memo, l.account_code + ' ' + nameOf('accounts', l.account_code), l.debit, l.credit]; })]);
    const mb = $('#mn', m); if (mb) mb.onclick = () => {
      const lineRow = () => '<div class="row jl" style="gap:6px;margin-bottom:6px"><select class="in" style="flex:2">' + opts(ac.filter((a) => a.parent_code), '', (r) => r.code + ' · ' + r.name, 'code') + '</select><input class="in" type="number" step="0.01" min="0" placeholder="مدين" style="flex:1"><input class="in" type="number" step="0.01" min="0" placeholder="دائن" style="flex:1"></div>';
      const md = mdl({ title: 'قيد يدوي', wide: true, body: '<form class="fields"><div class="f"><label>التاريخ</label><input type="date" name="d" value="' + today() + '"></div><div class="f"><label>البيان</label><input name="memo" required></div></form><div id="lines">' + lineRow() + lineRow() + '</div><button class="btn b-soft b-sm" id="al">' + A.icon('plus') + 'سطر</button><p class="small" id="bal" style="margin-top:8px"></p>',
        actions: [{ label: 'إلغاء' }, { label: 'ترحيل القيد', cls: 'b-pri', onClick: async (mm) => { const f = mm.querySelector('form'); if (!f.reportValidity()) return false; const o = A.form(f);
          const lines = [...mm.querySelectorAll('.jl')].map((r) => { const [s, d, c] = r.querySelectorAll('select,input'); return { a: s.value, d: Number(d.value) || 0, c: Number(c.value) || 0 }; }).filter((l) => l.a && (l.d || l.c));
          const td = lines.reduce((t, l) => t + l.d, 0), tc = lines.reduce((t, l) => t + l.c, 0); if (Math.round(td * 100) !== Math.round(tc * 100) || !td) { A.toast('القيد غير متوازن', true); return false; }
          await rpc('manual_entry', { p_date: o.d, p_memo: o.memo, p_lines: lines }); A.toast('رُحِّل القيد'); route(); } }] });
      const upd = () => { let d = 0, c = 0; md.querySelectorAll('.jl').forEach((r) => { const i = r.querySelectorAll('input'); d += Number(i[0].value) || 0; c += Number(i[1].value) || 0; }); $('#bal', md).innerHTML = 'مدين ' + esc(sar(d)) + ' · دائن ' + esc(sar(c)) + (Math.round(d * 100) === Math.round(c * 100) && d ? ' · <b style="color:#1C9A89">متوازن</b>' : ' · <b style="color:#c0392b">غير متوازن</b>'); };
      md.addEventListener('input', upd); $('#al', md).onclick = () => { $('#lines', md).insertAdjacentHTML('beforeend', lineRow()); };
    };
  };

  const periodBar = (from, to) => '<div class="row" style="margin-bottom:14px;gap:8px"><label class="small">من <input class="in" type="date" id="pf" value="' + from + '"></label><label class="small">إلى <input class="in" type="date" id="pt" value="' + to + '"></label><button class="btn b-line b-sm" id="pg">عرض</button></div>';
  const yStart = () => new Date().getFullYear() + '-01-01';
  function wirePeriod(m, name) { $('#pg', m).onclick = () => { location.hash = name + '/' + $('#pf', m).value + '_' + $('#pt', m).value; }; }
  const parsePeriod = (arg) => { const [a, b] = String(arg || '').split('_'); return [a || yStart(), b || today()]; };

  V.trial = async function (m, arg) {
    const [from, to] = parsePeriod(arg);
    if (!A.live) { m.innerHTML = head('ميزان المراجعة', 'مجاميع وأرصدة الحسابات للفترة.') + liveNote(); return; }
    const rows = await A.rpc('trial_balance', { p_from: from, p_to: to }) || [];
    const td = rows.reduce((t, r) => t + Number(r.debit), 0), tc = rows.reduce((t, r) => t + Number(r.credit), 0);
    m.innerHTML = head('ميزان المراجعة', 'مجاميع وأرصدة الحسابات للفترة.', exportBtns('accounting')) + periodBar(from, to) +
      '<div class="tw"><table class="t"><thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>' + rows.map((r) => '<tr><td>' + esc(r.code + ' · ' + r.name) + '</td><td>' + esc(sar(r.debit)) + '</td><td>' + esc(sar(r.credit)) + '</td><td>' + esc(sar(Number(r.debit) - Number(r.credit))) + '</td></tr>').join('') +
      '<tr style="font-weight:700"><td>المجموع</td><td>' + esc(sar(td)) + '</td><td>' + esc(sar(tc)) + '</td><td>' + (Math.round(td * 100) === Math.round(tc * 100) ? '<span class="badge bg-g">متوازن</span>' : '<span class="badge bg-r">غير متوازن</span>') + '</td></tr></tbody></table></div>';
    wirePeriod(m, 'trial');
    wireExport(m, 'trial-balance', 'ميزان المراجعة ' + from + ' إلى ' + to, () => [['الرمز', 'الحساب', 'مدين', 'دائن', 'الرصيد'], rows.map((r) => [r.code, r.name, r.debit, r.credit, Number(r.debit) - Number(r.credit)]).concat([['', 'المجموع', td, tc, td - tc]])]);
  };
  V.statements = async function (m, arg) {
    const [from, to] = parsePeriod(arg);
    if (!A.live) { m.innerHTML = head('القوائم المالية', 'قائمة الدخل للفترة والمركز المالي في نهايتها.') + liveNote(); return; }
    const s = await A.rpc('financial_statements', { p_from: from, p_to: to });
    const by = (t) => (s.accounts || []).filter((a) => a.type === t && Number(a.balance));
    const sect = (t, list, total) => '<h3 style="margin-top:12px">' + t + '</h3><table class="t"><tbody>' + list.map((a) => '<tr><td>' + esc(a.code + ' · ' + a.name) + '</td><td style="text-align:left">' + esc(sar(a.balance)) + '</td></tr>').join('') + '<tr style="font-weight:700"><td>الإجمالي</td><td style="text-align:left">' + esc(sar(total)) + '</td></tr></tbody></table>';
    const inc = '<div class="card"><h2 style="margin:0">قائمة الدخل</h2>' + sect('الإيرادات', by('revenue'), s.revenue) + sect('المصروفات', by('expense'), s.expenses) + '<p style="font-size:18px;margin-top:10px"><b>صافي الربح: ' + esc(sar(s.net_income)) + '</b></p></div>';
    const bs = '<div class="card"><h2 style="margin:0">قائمة المركز المالي في ' + esc(to) + '</h2>' + sect('الأصول', by('asset'), s.assets) + sect('الخصوم', by('liability'), s.liabilities) + sect('حقوق الملكية (تشمل صافي ربح الفترة)', by('equity').concat([{ code: '', name: 'صافي الربح غير المقفل', balance: s.equity - by('equity').reduce((t, a) => t + Number(a.balance), 0) }]), s.equity) +
      '<p style="margin-top:10px">' + (s.balanced ? '<span class="badge bg-g">الأصول = الخصوم + حقوق الملكية</span>' : '<span class="badge bg-r">غير متوازن</span>') + '</p></div>';
    m.innerHTML = head('القوائم المالية', 'قائمة الدخل للفترة والمركز المالي في نهايتها.', btn('pp', 'طباعة / PDF', 'b-line', 'file')) + periodBar(from, to) + '<div class="grid g2">' + inc + bs + '</div>';
    wirePeriod(m, 'statements');
    $('#pp', m).onclick = async () => openPrint(await printHtml('القوائم المالية من ' + from + ' إلى ' + to, inc.replace(/class="card"/g, 'class="box"') + bs.replace(/class="card"/g, 'class="box"')));
  };
  V.ledger = async function (m, arg) {
    const [code, period] = String(arg || '').split('/'); const [from, to] = parsePeriod(period); const ac = await ref('accounts');
    m.innerHTML = head('كشف حساب', 'حركة حساب واحد ورصيده المتراكم.', exportBtns('accounting')) + '<div class="row" style="gap:8px;margin-bottom:12px"><select class="in" id="ac" style="max-width:320px">' + opts(ac, code || '1120', (r) => r.code + ' · ' + r.name, 'code') + '</select><input class="in" type="date" id="pf" value="' + from + '"><input class="in" type="date" id="pt" value="' + to + '"><button class="btn b-line b-sm" id="pg">عرض</button></div><div id="lv"></div>';
    $('#pg', m).onclick = () => { location.hash = 'ledger/' + $('#ac', m).value + '/' + $('#pf', m).value + '_' + $('#pt', m).value; };
    if (!code) return; needLive();
    const r = await A.rpc('account_statement', { p_code: code, p_from: from, p_to: to }); let bal = Number(r.opening);
    const rows = r.lines.map((l) => { bal += Number(l.debit) - Number(l.credit); return [l.date, l.number, l.memo, l.debit, l.credit, Math.round(bal * 100) / 100]; });
    $('#lv', m).innerHTML = '<div class="tw"><table class="t"><thead><tr><th>التاريخ</th><th>القيد</th><th>البيان</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody><tr><td colspan="5">الرصيد الافتتاحي</td><td>' + esc(sar(r.opening)) + '</td></tr>' + rows.map((x) => '<tr><td>' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td><td>' + esc(x[2]) + '</td><td>' + esc(sar(x[3])) + '</td><td>' + esc(sar(x[4])) + '</td><td>' + esc(sar(x[5])) + '</td></tr>').join('') + '</tbody></table></div>';
    wireExport(m, 'account-' + code, 'كشف حساب ' + code + ' ' + nameOf('accounts', code), () => [['التاريخ', 'القيد', 'البيان', 'مدين', 'دائن', 'الرصيد'], rows]);
  };
  V.zakat = async function (m) {
    const hist = await A.db.list('zakat_calculations', { order: ['period_end', 'desc'] }).catch(() => []);
    m.innerHTML = head('حاسبة الزكاة', 'وعاء تقديري بطريقة صافي الأصول المتداولة، بنسبة 2.5775% للسنة الميلادية.') + liveNote() +
      '<div class="card"><div class="row" style="gap:8px"><label class="small">نهاية الفترة <input class="in" type="date" id="pe" value="' + new Date().getFullYear() + '-12-31"></label><button class="btn b-line b-sm" id="cz">احسب</button>' + (can('accounting', 'approve') ? '<button class="btn b-pri b-sm" id="pz">احسب ورحّل القيد</button>' : '') + '</div><div id="zr" style="margin-top:12px"></div></div>' +
      '<div class="card" style="margin-top:18px"><h3>الحسابات السابقة</h3>' + (hist.length ? '<table class="t"><thead><tr><th>الفترة</th><th>الوعاء</th><th>الزكاة</th><th>مرحّلة</th></tr></thead><tbody>' + hist.map((h) => '<tr><td>' + esc(h.period_end) + '</td><td>' + esc(sar(h.base)) + '</td><td>' + esc(sar(h.zakat)) + '</td><td>' + (h.posted ? 'نعم' : 'لا') + '</td></tr>').join('') + '</tbody></table>' : '<p class="muted small">لا يوجد</p>') + '</div>';
    const run = async (save) => { const r = await rpc('calc_zakat', { p_period_end: $('#pe', m).value, p_save: save });
      $('#zr', m).innerHTML = '<table class="t"><tbody><tr><td>الأصول المتداولة</td><td>' + esc(sar(r.current_assets)) + '</td></tr><tr><td>الخصوم المتداولة</td><td>' + esc(sar(r.current_liabilities)) + '</td></tr><tr style="font-weight:700"><td>الوعاء الزكوي</td><td>' + esc(sar(r.base)) + '</td></tr><tr style="font-weight:700"><td>الزكاة المستحقة (' + r.rate + '%)</td><td>' + esc(sar(r.zakat)) + '</td></tr></tbody></table><p class="tiny muted" style="margin-top:8px">' + esc(r.note) + '</p>';
      if (save) { A.toast('حُفظ الحساب ورُحِّل قيد الزكاة'); setTimeout(route, 800); } };
    $('#cz', m).onclick = () => run(false).catch(A.fail); const pz = $('#pz', m); if (pz) pz.onclick = async () => { if (await A.ask('ترحيل قيد الزكاة لهذه الفترة؟', 'ترحيل')) run(true).catch(A.fail); };
  };

  /* ===================== الموارد البشرية ===================== */
  V.departments = async function (m) { await ref('profiles'); return crud(m, { title: 'الأقسام', table: 'departments', mod: 'hr', addLabel: 'قسم جديد', cols: [['القسم', 'name'], ['المدير', 'manager_id', (r) => nameOf('profiles', r.manager_id, 'full_name')]], fields: [['name', 'اسم القسم', 'text', { req: true }], ['manager_id', 'مدير القسم', 'ref', { rows: () => cache.profiles.filter((p) => p.role !== 'trainee'), label: (r) => r.full_name }]] }); };
  V.employees = async function (m) {
    await Promise.all([ref('departments', true), ref('profiles')]);
    await crud(m, { title: 'الموظفون', desc: 'ملفات موظفي المنشأة. ربط الموظف بحسابه في المنصة يتيح له تقديم إجازاته ونماذجه بنفسه.', table: 'employees', mod: 'hr', addLabel: 'موظف جديد', order: ['full_name', 'asc'], status: { key: 'status', map: ST.emp },
      cols: [['الموظف', 'full_name'], ['القسم', 'department_id', (r) => nameOf('departments', r.department_id)], ['المسمى', 'job_title'], ['تاريخ المباشرة', 'hire_date'], ['الراتب الشامل', 'basic_salary', (r) => sar(Number(r.basic_salary) + Number(r.housing) + Number(r.transport))], ['الحالة', 'status', (r) => ST.emp[r.status][0], (r) => A.badge(ST.emp, r.status)]],
      fields: [['full_name', 'الاسم', 'text', { req: true }], ['national_id', 'الهوية / الإقامة', 'text'], ['phone', 'الجوال', 'text'], ['email', 'البريد', 'email'], ['department_id', 'القسم', 'ref', { rows: () => cache.departments, label: (r) => r.name }], ['job_title', 'المسمى الوظيفي', 'text'], ['hire_date', 'تاريخ المباشرة', 'date'], ['status', 'الحالة', 'sel', { map: ST.emp }],
        ['basic_salary', 'الراتب الأساسي', 'money'], ['housing', 'بدل السكن', 'money'], ['transport', 'بدل النقل', 'money'], ['iban', 'الآيبان', 'text'], ['user_id', 'حسابه في المنصة', 'ref', { rows: () => cache.profiles.filter((p) => p.role !== 'trainee'), label: (r) => r.full_name + ' · ' + r.email }]],
      defaults: () => ({ status: 'active' }) });
  };
  V.leaves = async function (m) {
    await ref('employees', true); const myEmp = cache.employees.find((e) => e.user_id === me.id);
    await crud(m, { title: 'الإجازات', desc: 'الإجازة بدون راتب تُخصم آليا في مسير الشهر بعد اعتمادها.', table: 'leave_requests', mod: 'hr', addLabel: 'طلب إجازة', status: { key: 'status', map: ST.req }, edit: false,
      cols: [['الموظف', 'employee_id', (r) => nameOf('employees', r.employee_id, 'full_name')], ['النوع', 'kind', (r) => L.leave[r.kind]], ['من', 'from_date'], ['إلى', 'to_date'], ['الأيام', 'days', (r) => r.days != null ? r.days : Math.round((new Date(r.to_date) - new Date(r.from_date)) / 864e5) + 1], ['الحالة', 'status', (r) => ST.req[r.status][0], (r) => A.badge(ST.req, r.status)]],
      fields: (can('hr', 'create') ? [['employee_id', 'الموظف', 'ref', { rows: () => cache.employees, label: (r) => r.full_name, req: true }]] : []).concat([['kind', 'النوع', 'sel', { map: L.leave }], ['from_date', 'من', 'date', { req: true }], ['to_date', 'إلى', 'date', { req: true }], ['reason', 'السبب', 'area', { full: true }]]),
      defaults: () => ({ kind: 'annual', employee_id: myEmp ? myEmp.id : null }), before: (o) => { if (!o.employee_id && myEmp) o.employee_id = myEmp.id; if (!o.employee_id) throw new Error('حسابك غير مربوط بملف موظف'); o.status = 'pending'; return o; } });
    if (!can('hr', 'create') && myEmp && !$('#add', m)) { m.querySelector('.ph-head .row').insertAdjacentHTML('beforeend', btn('add2', 'طلب إجازة', 'b-pri', 'plus')); $('#add2', m).onclick = () => editModal('طلب إجازة', [['kind', 'النوع', 'sel', { map: L.leave }], ['from_date', 'من', 'date', { req: true }], ['to_date', 'إلى', 'date', { req: true }], ['reason', 'السبب', 'area', { full: true }]], { kind: 'annual' }, async (o) => { o.employee_id = myEmp.id; o.status = 'pending'; await A.db.insert('leave_requests', o); route(); }); }
  };
  V.payroll = async function (m, arg) {
    await ref('employees', true); const runs = await A.db.list('payroll_runs', { order: ['month', 'desc'] }).catch(() => []);
    const run = arg ? runs.find((r) => r.id === arg) : runs[0];
    const items = run ? await A.db.list('payroll_items', { eq: { run_id: run.id }, limit: 2000 }).catch(() => []) : [];
    const net = (i) => i.net != null ? Number(i.net) : Number(i.basic) + Number(i.allowances) + Number(i.bonus) + Number(i.incentives) - Number(i.deductions) - Number(i.unpaid_deduction);
    m.innerHTML = head('الرواتب والمكافآت', 'توليد مسير الشهر يحسب خصم الإجازات غير المدفوعة، وتُضاف المكافآت والحوافز والخصومات لكل موظف قبل الصرف.', (can('hr', 'create') ? '<input class="in" type="month" id="mo" value="' + today().slice(0, 7) + '" style="max-width:170px">' + btn('gen', 'توليد المسير', 'b-pri') : '') + exportBtns('hr')) + liveNote() +
      '<div class="row" style="gap:6px;margin-bottom:12px">' + runs.map((r) => '<a class="btn b-sm ' + (run && r.id === run.id ? 'b-ink' : 'b-line') + '" href="#payroll/' + esc(r.id) + '">' + esc(String(r.month).slice(0, 7)) + ' ' + A.badge(ST.pay, r.status) + '</a>').join('') + '</div>' +
      (run ? '<div class="tw"><table class="t stack"><thead><tr><th>الموظف</th><th>الأساسي</th><th>البدلات</th><th>المكافآت</th><th>الحوافز</th><th>الخصومات</th><th>أيام بدون راتب</th><th>خصم الإجازة</th><th>الصافي</th><th></th></tr></thead><tbody>' +
        items.map((i) => '<tr data-i="' + esc(i.id) + '"><td data-l="الموظف"><b>' + esc(nameOf('employees', i.employee_id, 'full_name')) + '</b></td><td data-l="الأساسي">' + esc(sar(i.basic)) + '</td><td data-l="البدلات">' + esc(sar(i.allowances)) + '</td><td data-l="المكافآت">' + esc(sar(i.bonus)) + '</td><td data-l="الحوافز">' + esc(sar(i.incentives)) + '</td><td data-l="الخصومات">' + esc(sar(i.deductions)) + '</td><td data-l="أيام">' + i.unpaid_days + '</td><td data-l="خصم الإجازة">' + esc(sar(i.unpaid_deduction)) + '</td><td data-l="الصافي"><b>' + esc(sar(net(i))) + '</b></td><td class="act">' + (run.status === 'draft' && can('hr', 'update') ? '<button class="btn b-soft ib" data-ed>' + A.icon('edit') + '</button>' : '') + '<button class="btn b-soft b-sm" data-slip>قسيمة</button></td></tr>').join('') +
        '<tr style="font-weight:700"><td>الإجمالي</td><td colspan="7"></td><td>' + esc(sar(items.reduce((t, i) => t + net(i), 0))) + '</td><td></td></tr></tbody></table></div>' + (run.status !== 'paid' && can('hr', 'approve') ? '<div class="row" style="margin-top:12px">' + btn('pay', 'اعتماد وصرف المسير', 'b-pri', 'check') + '</div>' : '') : empty('لم يُولَّد أي مسير بعد'));
    const g = $('#gen', m); if (g) g.onclick = async () => { try { const r = await rpc('generate_payroll', { p_month: $('#mo', m).value + '-01' }); A.toast('وُلِّد المسير: ' + sar(r.total)); location.hash = 'payroll/' + r.run_id; route(); } catch (e) { A.fail(e); } };
    const p = $('#pay', m); if (p) p.onclick = async () => { if (!(await A.ask('اعتماد وصرف المسير؟ يُرحَّل قيد الرواتب ولا يمكن تعديل المسير بعده.', 'صرف'))) return; try { await rpc('pay_payroll', { p_run: run.id }); A.toast('صُرف المسير ورُحِّل قيده'); route(); } catch (e) { A.fail(e); } };
    m.onclick = async (e) => { const tr = e.target.closest('[data-i]'); if (!tr) return; const i = items.find((x) => x.id === tr.dataset.i);
      if (e.target.closest('[data-ed]')) return editModal('مكافآت وخصومات ' + nameOf('employees', i.employee_id, 'full_name'), [['bonus', 'المكافآت', 'money'], ['incentives', 'الحوافز', 'money'], ['deductions', 'خصومات أخرى', 'money']], i, async (o) => { await A.db.update('payroll_items', i.id, o); route(); });
      if (e.target.closest('[data-slip]')) { const emp = cache.employees.find((x) => x.id === i.employee_id) || {};
        openPrint(await printHtml('قسيمة راتب شهر ' + String(run.month).slice(0, 7), '<div class="box">الموظف: <b>' + esc(emp.full_name) + '</b> · ' + esc(emp.job_title || '') + '<br>القسم: ' + esc(nameOf('departments', emp.department_id)) + (emp.iban ? '<br>الآيبان: ' + esc(emp.iban) : '') + '</div>' +
          tableHtml(['البند', 'المبلغ'], [['الراتب الأساسي', sar(i.basic)], ['البدلات', sar(i.allowances)], ['المكافآت', sar(i.bonus)], ['الحوافز', sar(i.incentives)], ['الخصومات', '- ' + sar(i.deductions)], ['خصم إجازة بدون راتب (' + i.unpaid_days + ' يوم)', '- ' + sar(i.unpaid_deduction)], ['صافي الراتب', sar(net(i))]]))); } };
    wireExport(m, 'payroll', 'مسير رواتب ' + (run ? String(run.month).slice(0, 7) : ''), () => [['الموظف', 'الأساسي', 'البدلات', 'المكافآت', 'الحوافز', 'الخصومات', 'أيام بدون راتب', 'خصم الإجازة', 'الصافي'], items.map((i) => [nameOf('employees', i.employee_id, 'full_name'), i.basic, i.allowances, i.bonus, i.incentives, i.deductions, i.unpaid_days, i.unpaid_deduction, net(i)])]);
  };

  /* 15 نموذجا ومراسلة بمسار اعتماد وطباعة رسمية */
  const FORMS = {
    salary_cert: { t: 'تعريف بالراتب', f: [['to', 'الجهة الموجه إليها'], ['purpose', 'الغرض']] },
    experience: { t: 'شهادة خبرة', f: [['to', 'الجهة الموجه إليها']] },
    advance: { t: 'طلب سلفة', f: [['amount', 'المبلغ', 'money'], ['months', 'عدد أشهر السداد', 'num'], ['reason', 'السبب', 'area']] },
    overtime: { t: 'طلب عمل إضافي', f: [['date', 'التاريخ', 'date'], ['hours', 'عدد الساعات', 'num'], ['task', 'المهمة', 'area']] },
    business_trip: { t: 'طلب انتداب', f: [['city', 'المدينة'], ['from', 'من', 'date'], ['to_date', 'إلى', 'date'], ['purpose', 'الغرض', 'area']] },
    leave_return: { t: 'إشعار مباشرة بعد إجازة', f: [['return_date', 'تاريخ المباشرة', 'date']] },
    clearance: { t: 'إخلاء طرف', f: [['last_day', 'آخر يوم عمل', 'date'], ['reason', 'السبب', 'area']] },
    resignation: { t: 'طلب استقالة', f: [['last_day', 'آخر يوم عمل مقترح', 'date'], ['reason', 'السبب', 'area']] },
    permission: { t: 'طلب استئذان', f: [['date', 'التاريخ', 'date'], ['from_time', 'من الساعة'], ['to_time', 'إلى الساعة'], ['reason', 'السبب']] },
    custody: { t: 'استلام عهدة', f: [['items', 'الأصناف', 'area'], ['value', 'القيمة التقديرية', 'money']] },
    custody_return: { t: 'تسليم عهدة', f: [['items', 'الأصناف', 'area']] },
    training_request: { t: 'طلب تدريب', f: [['course', 'الدورة'], ['provider', 'الجهة المقدمة'], ['cost', 'التكلفة', 'money']] },
    data_update: { t: 'تحديث بيانات', f: [['field', 'البيان المراد تحديثه'], ['value', 'القيمة الجديدة', 'area']] },
    warning: { t: 'إنذار / لفت نظر', f: [['subject', 'الموضوع'], ['details', 'التفاصيل', 'area']] },
    memo: { t: 'مراسلة داخلية', f: [['to', 'إلى'], ['subject', 'الموضوع'], ['body', 'نص المراسلة', 'area']] }
  };
  V.forms = async function (m) {
    await ref('employees', true); const myEmp = cache.employees.find((e) => e.user_id === me.id);
    const rows = (await A.db.list('hr_requests', { order: ['created_at', 'desc'], limit: 2000 }).catch(() => [])).filter((r) => !r.deleted_at);
    m.innerHTML = head('النماذج والمراسلات', '15 نموذجا. كل نموذج يمر بمسار اعتماد ويُطبع رسميا بالختم والتوقيع بعد اعتماده.') + liveNote() +
      '<div class="grid g4" style="margin-bottom:18px">' + Object.keys(FORMS).map((k) => '<button class="card" data-new="' + k + '" style="text-align:start;cursor:pointer;border:1px solid var(--line)"><b>' + esc(FORMS[k].t) + '</b></button>').join('') + '</div>' +
      (rows.length ? '<div class="tw"><table class="t stack"><thead><tr><th>الرقم</th><th>النموذج</th><th>الموظف</th><th>التاريخ</th><th>الحالة</th><th></th></tr></thead><tbody>' + rows.map((r) => '<tr data-r="' + esc(r.id) + '"><td data-l="الرقم">' + esc(r.number || '') + '</td><td data-l="النموذج">' + esc((FORMS[r.form_type] || { t: r.form_type }).t) + '</td><td data-l="الموظف">' + esc(nameOf('employees', r.employee_id, 'full_name')) + '</td><td data-l="التاريخ">' + esc(A.fmtDate(r.created_at)) + '</td><td data-l="الحالة">' + A.badge(ST.req, r.status) + '</td><td class="act">' + (r.status === 'approved' ? act('pr', 'طباعة رسمية', 'b-pri') : '') + '</td></tr>').join('') + '</tbody></table></div>' : empty('لا توجد طلبات'));
    m.onclick = async (e) => {
      const n = e.target.closest('[data-new]');
      if (n) { const F = FORMS[n.dataset.new]; const fs = (can('hr_forms', 'create') && me.role === 'hr_manager' || me.role === 'admin' ? [['employee_id', 'الموظف', 'ref', { rows: () => cache.employees, label: (r) => r.full_name, req: true }]] : []).concat(F.f.map(([k, l, t]) => [k, l, t || 'text', { full: t === 'area' }]));
        return editModal(F.t, fs, { employee_id: myEmp ? myEmp.id : null }, async (o) => { const emp = o.employee_id || (myEmp && myEmp.id); if (!emp) throw new Error('حسابك غير مربوط بملف موظف. يربطه مدير الموارد البشرية من «الموظفون».'); delete o.employee_id;
          await A.db.insert('hr_requests', { employee_id: emp, form_type: n.dataset.new, data: o, status: 'pending', number: A.live ? null : 'HR-' + new Date().getFullYear() + '-' + String(rows.length + 1).padStart(4, '0') }); A.toast('أُرسل الطلب للاعتماد'); route(); }); }
      const b = e.target.closest('[data-act=pr]'); if (b) { const r = rows.find((x) => x.id === b.closest('[data-r]').dataset.r); const F = FORMS[r.form_type] || { t: r.form_type, f: [] }; const emp = cache.employees.find((x) => x.id === r.employee_id) || {};
        openPrint(await printHtml(F.t + ' · ' + (r.number || ''), '<div class="box">الموظف: <b>' + esc(emp.full_name || '') + '</b>' + (emp.job_title ? ' · ' + esc(emp.job_title) : '') + (emp.national_id ? '<br>رقم الهوية: ' + esc(emp.national_id) : '') + (emp.hire_date ? '<br>تاريخ المباشرة: ' + esc(emp.hire_date) : '') + (r.form_type === 'salary_cert' ? '<br>الراتب الشامل: ' + esc(sar(Number(emp.basic_salary || 0) + Number(emp.housing || 0) + Number(emp.transport || 0))) : '') + '</div>' +
          tableHtml(['البيان', 'القيمة'], F.f.map(([k, l, t]) => [l, t === 'money' ? sar(r.data[k]) : (r.data[k] || '')])) + '<p class="muted">اعتُمد بتاريخ ' + esc(A.fmtDate(r.decided_at || r.updated_at)) + (r.decision_note ? ' · ' + esc(r.decision_note) : '') + '</p>')); }
    };
  };

  /* ===================== التقارير والإدارة ===================== */
  V.reports = async function (m, arg) {
    await Promise.all([ref('clients'), ref('profiles'), ref('projects')]);
    const R = {
      revenue: ['الإيرادات حسب الجهة', 'finance', async () => { const inv = (await A.db.list('invoices', { limit: 5000 })).filter((i) => !['draft', 'cancelled'].includes(i.status)); const g = {}; inv.forEach((i) => { const k = nameOf('clients', i.client_id); g[k] = g[k] || [0, 0, 0]; g[k][0]++; g[k][1] += totalOf(i); g[k][2] += Number(i.paid_amount || 0); }); return [['الجهة', 'عدد الفواتير', 'المفوتر', 'المحصل', 'المتبقي'], Object.keys(g).map((k) => [k, g[k][0], g[k][1].toFixed(2), g[k][2].toFixed(2), (g[k][1] - g[k][2]).toFixed(2)])]; }],
      aging: ['أعمار الذمم', 'finance', async () => { const inv = (await A.db.list('invoices', { limit: 5000 })).filter((i) => ['issued', 'partial'].includes(i.status)); return [['الفاتورة', 'الجهة', 'الاستحقاق', 'أيام التأخر', 'المتبقي'], inv.map((i) => [i.number, nameOf('clients', i.client_id), i.due_date || '', i.due_date ? Math.max(0, Math.round((Date.now() - new Date(i.due_date)) / 864e5)) : 0, (totalOf(i) - Number(i.paid_amount || 0)).toFixed(2)])]; }],
      cohorts: ['تنفيذ الدورات', 'cohorts', async () => { const [ss, en, at] = await Promise.all([A.db.list('sessions', { limit: 5000 }), A.db.list('enrollments', { limit: 20000 }), A.db.list('attendance', { limit: 50000 })]); return [['الدورة', 'الرمز', 'البداية', 'المدرب', 'المسجلون', 'سجلات الحضور', 'الحالة'], ss.map((s) => [s.title || '', s.course_code, String(s.starts_at).slice(0, 10), nameOf('profiles', s.trainer_id, 'full_name'), en.filter((e) => e.session_id === s.id).length, at.filter((a) => a.session_id === s.id).length, (A.sessionStatus[s.status] || [s.status])[0]])]; }],
      dues: ['مستحقات المدربين', 'finance', async () => { const d = await A.db.list('trainer_dues', { limit: 5000 }); return [['المدرب', 'الأيام', 'سعر اليوم', 'المبلغ', 'الحالة'], d.map((x) => [nameOf('profiles', x.trainer_id, 'full_name'), x.days, x.day_rate, x.amount != null ? x.amount : x.days * x.day_rate, ST.req[x.status][0]])]; }],
      pipeline: ['خط الفرص', 'opportunities', async () => { const o = await A.db.list('opportunities', { limit: 5000 }); return [['المرحلة', 'العدد', 'القيمة'], Object.keys(ST.opp).map((k) => { const r = o.filter((x) => x.stage === k); return [ST.opp[k][0], r.length, r.reduce((t, x) => t + Number(x.value || 0), 0).toFixed(2)]; })]; }],
      accr: ['الاعتمادات وتواريخ انتهائها', 'accreditations', async () => { const a = await A.db.list('accreditations', { order: ['expires_on', 'asc'] }); return [['الجهة', 'البرنامج', 'الانتهاء', 'الحالة'], a.map((x) => [x.body, x.program, x.expires_on || '', ST.acc[x.status][0]])]; }],
      hr: ['الموظفون والرواتب', 'hr', async () => { await ref('departments'); const e = await A.db.list('employees', { limit: 5000 }); return [['الموظف', 'القسم', 'المسمى', 'الراتب الشامل', 'الحالة'], e.filter((x) => !x.deleted_at).map((x) => [x.full_name, nameOf('departments', x.department_id), x.job_title, (Number(x.basic_salary) + Number(x.housing) + Number(x.transport)).toFixed(2), ST.emp[x.status][0]])]; }]
    };
    const keys = Object.keys(R).filter((k) => can(R[k][1], 'view')); const k = keys.includes(arg) ? arg : keys[0];
    if (!k) { m.innerHTML = empty('لا توجد تقارير متاحة لدورك'); return; }
    const [h, rows] = await R[k][2]();
    m.innerHTML = head('التقارير', 'تقارير جاهزة للتصفية والتصدير بالعربية من اليمين لليسار.', exportBtns(R[k][1])) + '<div class="tabs" style="margin-bottom:14px">' + keys.map((x) => '<a href="#reports/' + x + '" class="' + (x === k ? 'on' : '') + '">' + esc(R[x][0]) + '</a>').join('') + '</div>' +
      (rows.length ? '<div class="tw">' + tableHtml(h, rows).replace('<table>', '<table class="t">') + '</div>' : empty('لا توجد بيانات'));
    wireExport(m, 'report-' + k, R[k][0], () => [h, rows]);
  };

  const MODS = [['opportunities', 'الفرص والجهات'], ['projects', 'المشاريع'], ['programs', 'الحقائب والمدربون'], ['cohorts', 'الدورات والجدولة'], ['nominations', 'الترشيح'], ['attendance', 'الحضور'], ['assessments', 'الاختبارات'], ['reports', 'تقارير الدورات'], ['accreditations', 'جهات الاعتماد'], ['finance', 'المالية'], ['accounting', 'النظام المحاسبي'], ['hr', 'الموارد البشرية'], ['hr_forms', 'النماذج والمراسلات']];
  const ACTS = [['view', 'عرض'], ['create', 'إنشاء'], ['update', 'تعديل'], ['delete', 'حذف'], ['approve', 'اعتماد'], ['export', 'تصدير']];
  V.permissions = async function (m) {
    const rows = await A.db.list('permissions', { limit: 1000 }).catch(() => []);
    const roles = Object.keys(A.roleName).filter((r) => r !== 'admin');
    let role = A.ls.get('awan_perm_role', 'training_manager');
    const draw = () => {
      m.innerHTML = head('مصفوفة الصلاحيات', 'مسؤول النظام يملك كل الصلاحيات. التغيير هنا ينعكس فورا على المستخدمين لأن قاعدة البيانات تقرأ هذه المصفوفة في كل طلب.') +
        '<div class="tabs" style="margin-bottom:14px">' + roles.map((r) => '<a href="javascript:void 0" data-role="' + r + '" class="' + (r === role ? 'on' : '') + '">' + esc(A.roleName[r]) + '</a>').join('') + '</div>' +
        '<div class="tw"><table class="t"><thead><tr><th>الوحدة</th>' + ACTS.map((a) => '<th>' + a[1] + '</th>').join('') + '</tr></thead><tbody>' + MODS.map(([mo, l]) => { const p = rows.find((x) => x.role === role && x.module === mo) || {}; return '<tr><td>' + esc(l) + '</td>' + ACTS.map(([a]) => '<td><input type="checkbox" data-m="' + mo + '" data-a="' + a + '"' + (p['can_' + a] ? ' checked' : '') + '></td>').join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    };
    draw();
    m.onclick = (e) => { const r = e.target.closest('[data-role]'); if (r) { role = r.dataset.role; A.ls.set('awan_perm_role', role); draw(); } };
    m.onchange = async (e) => { const c = e.target.closest('[data-m]'); if (!c) return; const mo = c.dataset.m, a = c.dataset.a; let p = rows.find((x) => x.role === role && x.module === mo);
      try { if (A.live) { if (p) { const r = await A.sb.from('permissions').update({ ['can_' + a]: c.checked }).eq('role', role).eq('module', mo).select().single(); if (r.error) throw r.error; Object.assign(p, r.data); } else { const r = await A.sb.from('permissions').insert({ role, module: mo, ['can_' + a]: c.checked }).select().single(); if (r.error) throw r.error; rows.push(r.data); } }
        else { if (p) p['can_' + a] = c.checked; else { p = { id: A.uid(), role, module: mo, ['can_' + a]: c.checked }; rows.push(p); await A.db.insert('permissions', p); } }
        A.toast('حُفظت الصلاحية'); } catch (er) { c.checked = !c.checked; A.fail(er); } };
  };
  V.audit = async function (m) {
    await ref('profiles');
    const rows = await A.db.list('audit_log', { order: ['at', 'desc'], limit: 500 }).catch(() => []);
    const AC = { INSERT: ['إضافة', 'bg-g'], UPDATE: ['تعديل', 'bg-a'], DELETE: ['حذف', 'bg-r'] };
    m.innerHTML = head('سجل التدقيق', 'كل تعديل على الجداول الحساسة بقيمه قبل وبعد. السجل لا يُعدل ولا يُحذف.', exportBtns('admin')) +
      (rows.length ? '<div class="tw"><table class="t stack"><thead><tr><th>الوقت</th><th>المستخدم</th><th>الجدول</th><th>العملية</th><th>التغيير</th></tr></thead><tbody>' + rows.map((r) => { const ch = r.old_data && r.new_data ? Object.keys(r.new_data).filter((k) => k !== 'updated_at' && JSON.stringify(r.new_data[k]) !== JSON.stringify(r.old_data[k])).map((k) => k + ': ' + String(JSON.stringify(r.old_data[k])).slice(0, 40) + ' ← ' + String(JSON.stringify(r.new_data[k])).slice(0, 40)).join(' · ') : ''; return '<tr><td data-l="الوقت">' + esc(A.fmtDT(r.at)) + '</td><td data-l="المستخدم">' + esc(r.user_id ? nameOf('profiles', r.user_id, 'full_name') : 'النظام') + '</td><td data-l="الجدول">' + esc(r.table_name) + '</td><td data-l="العملية">' + A.badge(AC, r.action) + '</td><td data-l="التغيير" class="tiny">' + esc(ch) + '</td></tr>'; }).join('') + '</tbody></table></div>' : empty('لا توجد سجلات'));
    wireExport(m, 'audit', 'سجل التدقيق', () => [['الوقت', 'المستخدم', 'الجدول', 'العملية', 'المعرف'], rows.map((r) => [r.at, nameOf('profiles', r.user_id, 'full_name'), r.table_name, r.action, r.row_id])]);
  };
  V.org = async function (m) {
    const o = await org();
    m.innerHTML = head('بيانات المطبوعات', 'تظهر على كل التقارير والشهادات وعروض الأسعار والفواتير ونماذج الموارد البشرية.') +
      '<div class="card"><form class="fields" id="of">' + [['name', 'اسم المنشأة'], ['cr', 'السجل التجاري'], ['vat', 'الرقم الضريبي'], ['signatory_name', 'اسم المعتمِد'], ['signatory_title', 'صفة المعتمِد'], ['logo', 'رابط الشعار'], ['stamp', 'رابط صورة الختم (PNG شفاف)'], ['signature', 'رابط صورة التوقيع (PNG شفاف)']].map(([k, l]) => '<div class="f' + (['logo', 'stamp', 'signature'].includes(k) ? ' full' : '') + '"><label>' + l + '</label><input name="' + k + '" value="' + esc(o[k] || '') + '"></div>').join('') +
      (A.live ? '<div class="f full"><label>أو ارفع الختم والتوقيع</label><div class="row"><input type="file" accept="image/png" id="upS"> <span class="tiny muted">الختم</span><input type="file" accept="image/png" id="upG"> <span class="tiny muted">التوقيع</span></div></div>' : '') + '</form><div class="row" style="margin-top:12px">' + btn('sv', 'حفظ', 'b-pri') + btn('pv', 'معاينة مطبوعة', 'b-line') + '</div></div>';
    const up = async (inp, key) => { const f = inp.files[0]; if (!f) return; const p = 'org/' + key + '-' + Date.now() + '.png'; const r = await A.sb.storage.from('course-media').upload(p, f, { upsert: true, contentType: 'image/png' }); if (r.error) throw r.error; $('[name=' + key + ']', m).value = A.sb.storage.from('course-media').getPublicUrl(p).data.publicUrl; A.toast('رُفعت الصورة، اضغط حفظ'); };
    if ($('#upS', m)) { $('#upS', m).onchange = (e) => up(e.target, 'stamp').catch(A.fail); $('#upG', m).onchange = (e) => up(e.target, 'signature').catch(A.fail); }
    $('#sv', m).onclick = async () => { const v = A.form($('#of', m)); try { const ex = await A.db.get('settings', 'org'); if (ex) await A.db.update('settings', 'org', { value: v }); else await A.db.insert('settings', { key: 'org', value: v }); A.toast('حُفظت بيانات المطبوعات'); } catch (e) { A.fail(e); } };
    $('#pv', m).onclick = async () => openPrint(await printHtml('معاينة مطبوعة', '<p>هذا مثال لشكل الترويسة والختم والتوقيع على كل مطبوعات المنصة.</p>'));
  };

  /* ===================== الإشعارات ===================== */
  async function notifications() {
    if (!me) return [];
    try { return await A.db.list('notifications', { eq: { user_id: me.id }, order: ['created_at', 'desc'], limit: 50 }); } catch (e) { return []; }
  }
  V.notifications = async function (m) {
    const rows = await notifications();
    m.innerHTML = head('الإشعارات', 'تصلك لحظيا عند اعتماد طلبك أو وصول طلب يحتاج قرارك.', rows.some((r) => !r.read_at) ? btn('ra', 'تعليم الكل كمقروء', 'b-line') : '') +
      (rows.length ? rows.map((n) => '<a class="card" href="' + esc(n.link ? (n.link.startsWith('admin.html') ? n.link.replace('admin.html', '') : n.link) : '#notifications') + '" style="display:block;margin-bottom:8px;' + (n.read_at ? 'opacity:.7' : 'border-inline-start:4px solid #27BCA8') + '"><b>' + esc(n.title) + '</b><div class="small muted">' + esc(n.body) + ' · ' + esc(A.ago(n.created_at)) + '</div></a>').join('') : empty('لا توجد إشعارات'));
    const b = $('#ra', m); if (b) b.onclick = async () => { await Promise.all(rows.filter((r) => !r.read_at).map((r) => A.db.update('notifications', r.id, { read_at: new Date().toISOString() }))); badge(); route(); };
  };
  async function badge() {
    const n = (await notifications()).filter((r) => !r.read_at).length; const el = document.querySelector('#side a[href="#notifications"]');
    if (el) { let c = el.querySelector('.cnt'); if (!c) { c = document.createElement('span'); c.className = 'cnt'; el.appendChild(c); } c.textContent = n; c.style.display = n ? '' : 'none'; }
    return n;
  }
  function live() {
    if (!A.live || !A.sb || !me) return;
    A.sb.channel('notif:' + me.id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + me.id }, (p) => { A.toast('🔔 ' + p.new.title); badge(); }).subscribe();
  }

  /* ===================== القائمة ===================== */
  let route = () => {};
  const NAV = () => {
    const tr = me.role === 'trainer', cl = isClient();
    return [
      ['الرئيسية', [['dash', 'لوحة المعلومات', 'home', true], ['approvals', 'صندوق الاعتمادات', 'check', !tr && !cl || can('nominations', 'approve') || can('projects', 'approve')], ['notifications', 'الإشعارات', 'inbox', true]]],
      ['العمليات', [['opportunities', 'الفرص والمنافسات', 'inbox', can('opportunities') && !cl], ['projects', cl ? 'مشاريعنا' : 'المشاريع', 'book', can('projects')], ['calendar', 'التقويم', 'cal', can('cohorts') || tr]]],
      ['التنفيذ', [['cohorts', tr || me.role === 'coordinator' ? 'دوراتي' : 'الدورات التدريبية', 'live', can('cohorts') || tr], ['trainerProfiles', 'ملفات المدربين', 'user', can('programs')], ['halls', 'القاعات', 'home', can('cohorts') && !tr], ['clients', 'الجهات المالكة', 'users', can('opportunities') && !cl], ['nominations', cl ? 'الدورات والترشيح' : 'الترشيح والتسجيل', 'users', can('nominations')], ['qbank', 'بنك الأسئلة', 'quiz', can('assessments')]]],
      ['جهات الاعتماد', [['accreditations', 'الاعتمادات', 'cert', can('accreditations')]]],
      ['المالية', [['costcalc', 'حاسبة التكاليف', 'chart', can('finance') && !cl], ['quotes', 'عروض الأسعار', 'file', can('finance') && !cl], ['invoices', cl ? 'الفواتير' : 'الفواتير', 'file', can('finance')], ['payments', 'المقبوضات', 'check', can('finance') && !cl], ['expenses', 'المصروفات', 'chart', can('finance') && !cl], ['dues', tr ? 'مستحقاتي' : 'مستحقات المدربين', 'user', can('finance') && !cl || tr]]],
      ['النظام المحاسبي', [['accounts', 'دليل الحسابات', 'book', can('accounting')], ['journal', 'القيود', 'file', can('accounting')], ['trial', 'ميزان المراجعة', 'chart', can('accounting')], ['statements', 'القوائم المالية', 'chart', can('accounting')], ['ledger', 'كشف حساب', 'search', can('accounting')], ['zakat', 'حاسبة الزكاة', 'key', can('accounting')]]],
      ['الموارد البشرية', [['employees', 'الموظفون', 'users', can('hr')], ['leaves', 'الإجازات', 'cal', can('hr') || STAFF.includes(me.role)], ['payroll', 'الرواتب والمكافآت', 'chart', can('hr')], ['departments', 'الأقسام', 'home', can('hr')], ['forms', 'النماذج والمراسلات', 'file', STAFF.includes(me.role) || tr]]],
      ['التقارير والإدارة', [['reports', 'التقارير', 'chart', !tr], ['permissions', 'مصفوفة الصلاحيات', 'key', me.role === 'admin'], ['audit', 'سجل التدقيق', 'eye', me.role === 'admin'], ['org', 'بيانات المطبوعات', 'gear', me.role === 'admin']]]
    ].map(([g, items]) => [g, items.filter((i) => i[3])]).filter(([, items]) => items.length);
  };

  window.AwanERP = {
    PANEL, STAFF, views: V,
    async init(user, routeFn) {
      me = user; route = routeFn;
      if (A.live && me.role !== 'admin') { try { const r = await A.sb.from('permissions').select('*').eq('role', me.role); (r.data || []).forEach((p) => { perms[p.module] = p; }); } catch (e) {} }
      await ref('profiles'); live();
    },
    nav: NAV, badge, can
  };
})();
