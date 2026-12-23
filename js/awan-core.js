/* منصة أوان: نواة البيانات والحسابات والواجهة
   وضعان بنفس الواجهة:
   - live: Supabase (حسابات حقيقية، قاعدة بيانات، تخزين، اتصال لحظي)
   - demo: معاينة كاملة محفوظة في متصفح الزائر فقط */
(function () {
  'use strict';
  const C = window.AWAN_CONFIG || {};
  const LIVE = !!(C.supabaseUrl && C.supabaseAnonKey) && !C.forceDemo && !/claudeusercontent|claude\.site/.test(location.hostname);
  const A = (window.Awan = { live: LIVE, cfg: C });
  const SB_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.4/dist/umd/supabase.min.js';

  /* ---------- أدوات ---------- */
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  A.esc = esc;
  A.uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
  A.ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const LOC = 'ar-SA-u-ca-gregory-nu-latn';
  A.fmtDate = (d) => d ? new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(d)) : '—';
  A.fmtShort = (d) => d ? new Intl.DateTimeFormat(LOC, { day: 'numeric', month: 'short' }).format(new Date(d)) : '—';
  A.fmtTime = (d) => d ? new Intl.DateTimeFormat(LOC, { hour: 'numeric', minute: '2-digit' }).format(new Date(d)) : '';
  A.fmtDT = (d) => d ? A.fmtDate(d) + ' · ' + A.fmtTime(d) : '—';
  A.fmtDay = (d) => d ? new Intl.DateTimeFormat(LOC, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(d)) : '—';
  A.ago = (d) => {
    const s = (Date.now() - new Date(d).getTime()) / 1000;
    if (s < 60) return 'الآن';
    if (s < 3600) return 'قبل ' + Math.round(s / 60) + ' دقيقة';
    if (s < 86400) return 'قبل ' + Math.round(s / 3600) + ' ساعة';
    if (s < 86400 * 30) return 'قبل ' + Math.round(s / 86400) + ' يوم';
    return A.fmtDate(d);
  };
  A.money = (n) => (Number(n) || 0).toLocaleString('en-US') + ' ريال';
  A.num = (n) => (Number(n) || 0).toLocaleString('en-US');
  A.initials = (n) => String(n || '؟').replace(/^(أ\.|د\.|م\.)\s*/, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('');
  A.qs = (k) => { try { return new URLSearchParams(location.search).get(k); } catch (e) { return null; } };
  A.hashArg = () => decodeURIComponent((location.hash || '').slice(1));
  A.toLocalInput = (d) => { if (!d) return ''; const x = new Date(d); const p = (n) => String(n).padStart(2, '0'); return x.getFullYear() + '-' + p(x.getMonth() + 1) + '-' + p(x.getDate()) + 'T' + p(x.getHours()) + ':' + p(x.getMinutes()); };
  A.roleName = { admin: 'مدير', trainer: 'مدرب', trainee: 'متدرب' };
  A.modeName = { hybrid: 'حضوري وعن بعد', onsite: 'حضوري', online: 'عن بعد مباشر', self: 'ذاتي مسجل' };
  A.sessionStatus = { scheduled: ['مجدولة', 'bg-i'], live: ['مباشرة الآن', 'bg-r'], done: ['منتهية', ''], cancelled: ['ملغاة', 'bg-a'] };
  A.enrollStatus = { pending: ['بانتظار التأكيد', 'bg-a'], active: ['نشط', 'bg-g'], completed: ['مكتمل', 'bg-i'], cancelled: ['ملغى', 'bg-r'] };
  A.leadStatus = { new: ['جديد', 'bg-a'], contacted: ['تم التواصل', ''], qualified: ['مهتم جدا', 'bg-i'], won: ['تم التسجيل', 'bg-g'], lost: ['غير مهتم', 'bg-r'] };
  A.badge = (map, k) => { const v = map[k] || [k || '—', '']; return '<span class="badge ' + v[1] + '">' + esc(v[0]) + '</span>'; };
  A.wa = (phone, text) => {
    let p = String(phone || '').replace(/[^0-9]/g, '');
    if (p.startsWith('05')) p = '966' + p.slice(1); else if (p.startsWith('5') && p.length === 9) p = '966' + p;
    return 'https://wa.me/' + p + (text ? '?text=' + encodeURIComponent(text) : '');
  };
  A.icon = (n) => {
    const P = {
      home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
      book: '<path d="M4 4h10a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z"/><path d="M8 4v16"/>',
      live: '<rect x="2" y="6" width="14" height="12" rx="3"/><path d="M16 10l6-3v10l-6-3"/>',
      cert: '<circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 22l5-3 5 3-1.5-8"/>',
      user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
      users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
      chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
      cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
      inbox: '<path d="M3 13h5l2 3h4l2-3h5"/><path d="M5 5h14l2 8v6H3v-6z"/>',
      gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
      plus: '<path d="M12 5v14M5 12h14"/>',
      edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
      trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
      out: '<path d="M15 4h4v16h-4M10 17l-5-5 5-5M5 12h11"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
      mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
      cam: '<rect x="2" y="6" width="14" height="12" rx="3"/><path d="M16 10l6-3v10l-6-3"/>',
      screen: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
      hand: '<path d="M7 11V5a2 2 0 0 1 4 0v5M11 10V4a2 2 0 0 1 4 0v6M15 10V6a2 2 0 0 1 4 0v8a7 7 0 0 1-7 7h-1a7 7 0 0 1-6-3.5L3 14a2 2 0 0 1 3.4-2L7 13"/>',
      board: '<path d="M3 4h18v12H3zM8 20h8M12 16v4"/><path d="M7 12l3-3 2 2 4-4"/>',
      phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
      wa: '<path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2z"/>',
      menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
      x: '<path d="M6 6l12 12M18 6L6 18"/>',
      check: '<path d="M4 12l5 5L20 6"/>',
      globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
      play: '<path d="M7 4l13 8-13 8z"/>',
      file: '<path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5"/>',
      link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>',
      quiz: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.7M12 17h.01"/>',
      key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3"/>',
      rec: '<circle cx="12" cy="12" r="6"/>',
      poll: '<path d="M5 20V10M12 20V4M19 20v-6"/>',
      eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'
    };
    return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (P[n] || '') + '</svg>';
  };

  /* ---------- كتالوج الدورات الثابت ---------- */
  const CATS = window.AWAN_CATS || [];
  const IMG = new Set(window.AWAN_IMG || []);
  A.cats = CATS;
  A.catOf = (code) => { const c = String(code || '').split('-')[0]; return CATS.find((x) => x.c === c) || { c: c, n: 'أخرى', i: 'images/band.jpg' }; };
  A.courseImg = (code) => IMG.has(code) ? 'images/c.gif#' + String(code).toLowerCase() : A.catOf(code).i;
  A.coursePage = (code) => 'course-' + String(code).toLowerCase() + '.html';
  function staticCourses() {
    return (window.AWAN_COURSES || []).map((x) => ({ code: x[0], title: x[1], summary: x[2], topics: x[3] || [], cat: String(x[0]).split('-')[0], price: window.AWAN_PRICE || 500, status: 'published', mode: 'hybrid', hours: null }));
  }

  /* ---------- وضع المعاينة: قاعدة بيانات داخل المتصفح ---------- */
  const DK = 'awan_demo_v2';
  const PK = { courses: 'code', settings: 'key' };
  let D = null;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  async function sha(s) {
    try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('awan:' + s)); return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join(''); } catch (e) { return 'p:' + s; }
  }
  function dsave() { try { localStorage.setItem(DK, JSON.stringify(D)); } catch (e) { /* المتصفح يمنع الحفظ: تبقى البيانات في الذاكرة */ } }
  async function dload() {
    if (D) return D;
    try { D = JSON.parse(localStorage.getItem(DK)); } catch (e) { D = null; }
    if (!D || !D.t) { D = await seed(); dsave(); }
    return D;
  }
  function dt(table) { return (D.t[table] = D.t[table] || []); }
  function match(r, q) {
    if (q.eq) for (const k in q.eq) if (r[k] !== q.eq[k]) return false;
    if (q.neq) for (const k in q.neq) if (r[k] === q.neq[k]) return false;
    if (q.in) for (const k in q.in) if (!q.in[k].includes(r[k])) return false;
    if (q.gte) for (const k in q.gte) if (!(r[k] >= q.gte[k])) return false;
    if (q.lte) for (const k in q.lte) if (!(r[k] <= q.lte[k])) return false;
    return true;
  }
  const demoDb = {
    async list(table, q = {}) {
      await dload();
      let rows = dt(table).filter((r) => match(r, q));
      if (q.order) { const [k, dir] = q.order; rows.sort((a, b) => ((a[k] > b[k]) ? 1 : (a[k] < b[k]) ? -1 : 0) * (dir === 'desc' ? -1 : 1)); }
      if (q.limit) rows = rows.slice(0, q.limit);
      return clone(rows).map((r) => { delete r.pw; return r; });
    },
    async get(table, id) { await dload(); const k = PK[table] || 'id'; const r = dt(table).find((x) => x[k] === id); if (!r) return null; const o = clone(r); delete o.pw; return o; },
    async insert(table, row) {
      await dload(); const k = PK[table] || 'id';
      const r = Object.assign({}, row); if (!r[k]) r[k] = A.uid(); if (!r.created_at) r.created_at = new Date().toISOString();
      if (dt(table).some((x) => x[k] === r[k])) throw new Error('هذا السجل موجود مسبقا (' + r[k] + ')');
      dt(table).unshift(r); dsave(); const o = clone(r); delete o.pw; return o;
    },
    async update(table, id, patch) {
      await dload(); const k = PK[table] || 'id'; const r = dt(table).find((x) => x[k] === id);
      if (!r) throw new Error('السجل غير موجود'); Object.assign(r, patch, { updated_at: new Date().toISOString() }); dsave(); const o = clone(r); delete o.pw; return o;
    },
    async remove(table, id) { await dload(); const k = PK[table] || 'id'; D.t[table] = dt(table).filter((x) => x[k] !== id); dsave(); return true; },
    async removeWhere(table, q) { await dload(); D.t[table] = dt(table).filter((r) => !match(r, q)); dsave(); return true; }
  };

  /* ---------- الوضع الحقيقي: Supabase ---------- */
  let sb = null;
  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('تعذر تحميل مكتبة الربط')); document.head.appendChild(s); }); }
  A.ready = (async () => {
    if (!LIVE) { await dload(); return; }
    if (!window.supabase) await loadScript(SB_URL);
    sb = window.supabase.createClient(C.supabaseUrl, C.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
    A.sb = sb;
  })().catch((e) => { console.error(e); A.bootError = e; });
  function chk(r) { if (r.error) throw new Error(r.error.message || 'خطأ في قاعدة البيانات'); return r.data; }
  const liveDb = {
    async list(table, q = {}) {
      await A.ready; let s = sb.from(table).select(q.select || '*');
      if (q.eq) for (const k in q.eq) s = s.eq(k, q.eq[k]);
      if (q.neq) for (const k in q.neq) s = s.neq(k, q.neq[k]);
      if (q.in) for (const k in q.in) s = s.in(k, q.in[k]);
      if (q.gte) for (const k in q.gte) s = s.gte(k, q.gte[k]);
      if (q.lte) for (const k in q.lte) s = s.lte(k, q.lte[k]);
      if (q.order) s = s.order(q.order[0], { ascending: q.order[1] !== 'desc' });
      s = s.limit(q.limit || 2000);
      return chk(await s) || [];
    },
    async get(table, id) { await A.ready; return chk(await sb.from(table).select('*').eq(PK[table] || 'id', id).maybeSingle()); },
    async insert(table, row) { await A.ready; return chk(await sb.from(table).insert(row).select().single()); },
    async insertQuiet(table, row) { await A.ready; return chk(await sb.from(table).insert(row)); },
    async update(table, id, patch) { await A.ready; return chk(await sb.from(table).update(patch).eq(PK[table] || 'id', id).select().single()); },
    async remove(table, id) { await A.ready; chk(await sb.from(table).delete().eq(PK[table] || 'id', id)); return true; },
    async removeWhere(table, q) { await A.ready; let s = sb.from(table).delete(); for (const k in (q.eq || {})) s = s.eq(k, q.eq[k]); chk(await s); return true; }
  };
  A.db = LIVE ? liveDb : demoDb;
  A.rpc = async (fn, args) => { await A.ready; if (!LIVE) throw new Error('rpc غير متاح في المعاينة'); return chk(await sb.rpc(fn, args || {})); };

  /* ---------- الحسابات ---------- */
  const SKEY = 'awan_demo_session';
  let meCache;
  A.auth = {
    async me(force) {
      if (meCache !== undefined && !force) return meCache;
      await A.ready;
      if (!LIVE) { const id = A.ls.get(SKEY, null); meCache = id ? await demoDb.get('profiles', id) : null; if (meCache && meCache.active === false) meCache = null; return meCache; }
      const { data } = await sb.auth.getSession();
      const u = data && data.session && data.session.user;
      if (!u) return (meCache = null);
      let p = await liveDb.get('profiles', u.id).catch(() => null);
      if (!p) p = { id: u.id, email: u.email, full_name: (u.user_metadata || {}).full_name || u.email, role: 'trainee' };
      return (meCache = p);
    },
    async signIn(email, password) {
      email = String(email || '').trim().toLowerCase();
      await A.ready;
      if (!LIVE) {
        await dload(); const h = await sha(password);
        const u = dt('profiles').find((x) => String(x.email).toLowerCase() === email);
        if (!u || u.pw !== h) throw new Error('البريد أو كلمة المرور غير صحيحة');
        if (u.active === false) throw new Error('هذا الحساب موقوف. تواصل مع إدارة أوان');
        A.ls.set(SKEY, u.id); meCache = undefined; return A.auth.me(true);
      }
      const r = await sb.auth.signInWithPassword({ email, password });
      if (r.error) throw new Error(/invalid/i.test(r.error.message) ? 'البريد أو كلمة المرور غير صحيحة' : /confirm/i.test(r.error.message) ? 'فعّل حسابك من الرسالة المرسلة إلى بريدك أولا' : r.error.message);
      meCache = undefined; return A.auth.me(true);
    },
    async signUp(o) {
      const email = String(o.email || '').trim().toLowerCase();
      if (String(o.password || '').length < 8) throw new Error('كلمة المرور 8 أحرف على الأقل');
      await A.ready;
      if (!LIVE) {
        await dload();
        if (dt('profiles').some((x) => String(x.email).toLowerCase() === email)) throw new Error('هذا البريد مسجل مسبقا. سجّل الدخول بدلا من ذلك');
        const p = await demoDb.insert('profiles', { full_name: o.full_name, email, phone: o.phone || '', org: o.org || '', role: 'trainee', active: true });
        const raw = dt('profiles').find((x) => x.id === p.id); raw.pw = await sha(o.password); dsave();
        A.ls.set(SKEY, p.id); meCache = undefined; return { user: await A.auth.me(true), confirm: false };
      }
      const r = await sb.auth.signUp({ email, password: o.password, options: { data: { full_name: o.full_name, phone: o.phone || '', org: o.org || '' }, emailRedirectTo: location.origin + location.pathname.replace(/[^/]*$/, '') + 'account.html' } });
      if (r.error) throw new Error(/registered/i.test(r.error.message) ? 'هذا البريد مسجل مسبقا. سجّل الدخول بدلا من ذلك' : r.error.message);
      meCache = undefined;
      return { user: r.data.session ? await A.auth.me(true) : null, confirm: !r.data.session };
    },
    async signOut() { if (LIVE) { await A.ready; await sb.auth.signOut(); } else A.ls.del(SKEY); meCache = null; },
    async reset(email) {
      if (!LIVE) return true;
      await A.ready;
      const r = await sb.auth.resetPasswordForEmail(String(email).trim(), { redirectTo: location.origin + location.pathname.replace(/[^/]*$/, '') + 'login.html#reset' });
      if (r.error) throw new Error(r.error.message); return true;
    },
    async setPassword(pw) {
      if (String(pw || '').length < 8) throw new Error('كلمة المرور 8 أحرف على الأقل');
      if (!LIVE) { const me = await A.auth.me(); const raw = dt('profiles').find((x) => x.id === me.id); raw.pw = await sha(pw); dsave(); return true; }
      const r = await sb.auth.updateUser({ password: pw }); if (r.error) throw new Error(r.error.message); return true;
    },
    async updateProfile(patch) {
      const me = await A.auth.me(); const p = Object.assign({}, patch); delete p.role; delete p.id; delete p.email; delete p.active;
      const r = await A.db.update('profiles', me.id, p); meCache = undefined; return r;
    }
  };
  A.require = async (roles) => {
    const me = await A.auth.me();
    if (!me) { location.href = 'login.html?next=' + encodeURIComponent(location.pathname.split('/').pop() + location.search + location.hash); return new Promise(() => {}); }
    if (roles && !roles.includes(me.role)) { location.href = 'account.html'; return new Promise(() => {}); }
    return me;
  };

  /* إدارة الحسابات (للمدير) */
  A.admin = {
    async createUser(o) {
      const email = String(o.email || '').trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('اكتب بريدا صحيحا');
      if (String(o.password || '').length < 8) throw new Error('كلمة المرور 8 أحرف على الأقل');
      if (!LIVE) {
        await dload();
        if (dt('profiles').some((x) => String(x.email).toLowerCase() === email)) throw new Error('هذا البريد مسجل مسبقا');
        const p = await demoDb.insert('profiles', { full_name: o.full_name, email, phone: o.phone || '', role: o.role || 'trainee', specialty: o.specialty || '', bio: o.bio || '', active: true });
        dt('profiles').find((x) => x.id === p.id).pw = await sha(o.password); dsave(); return p;
      }
      await A.ready;
      const r = await sb.functions.invoke('admin-users', { body: Object.assign({ action: 'create' }, o, { email }) });
      if (r.error) throw new Error((r.data && r.data.error) || r.error.message); if (r.data && r.data.error) throw new Error(r.data.error);
      return r.data.user;
    },
    async setPassword(id, password) {
      if (String(password || '').length < 8) throw new Error('كلمة المرور 8 أحرف على الأقل');
      if (!LIVE) { await dload(); const r = dt('profiles').find((x) => x.id === id); r.pw = await sha(password); dsave(); return true; }
      await A.ready; const r = await sb.functions.invoke('admin-users', { body: { action: 'password', id, password } });
      if (r.error || (r.data && r.data.error)) throw new Error((r.data && r.data.error) || r.error.message); return true;
    },
    async update(id, patch) { return A.db.update('profiles', id, patch); }
  };
  A.genPassword = () => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; let s = ''; const r = crypto.getRandomValues(new Uint32Array(10)); for (const x of r) s += a[x % a.length]; return s.slice(0, 4) + '-' + s.slice(4, 8) + '@' + s.slice(8); };

  /* ---------- الدورات ---------- */
  let coursesCache = null;
  A.courses = async (force) => {
    if (coursesCache && !force) return coursesCache;
    const rows = await A.db.list('courses', { order: ['code', 'asc'], limit: 5000 });
    coursesCache = rows.length ? rows : staticCourses();
    return coursesCache;
  };
  A.course = async (code) => (await A.courses()).find((c) => c.code === code) || null;
  A.dropCourseCache = () => { coursesCache = null; };

  /* ---------- الإحصاءات ---------- */
  const TZC = { 'Asia/Riyadh': 'السعودية', 'Asia/Dubai': 'الإمارات', 'Asia/Kuwait': 'الكويت', 'Asia/Qatar': 'قطر', 'Asia/Bahrain': 'البحرين', 'Asia/Muscat': 'عُمان', 'Africa/Cairo': 'مصر', 'Asia/Amman': 'الأردن', 'Asia/Baghdad': 'العراق', 'Asia/Beirut': 'لبنان', 'Africa/Casablanca': 'المغرب', 'Europe/London': 'بريطانيا', 'America/New_York': 'أمريكا', 'America/Chicago': 'أمريكا', 'America/Los_Angeles': 'أمريكا', 'Asia/Karachi': 'باكستان', 'Asia/Kolkata': 'الهند', 'Europe/Istanbul': 'تركيا', 'Africa/Khartoum': 'السودان', 'Asia/Aden': 'اليمن' };
  A.source = (ref, params) => {
    const u = (params && (params.get('utm_source') || '')).toLowerCase();
    const m = (params && (params.get('utm_medium') || '')).toLowerCase();
    let h = ''; try { h = ref ? new URL(ref).hostname.replace(/^www\./, '') : ''; } catch (e) {}
    if (h && h === location.hostname.replace(/^www\./, '')) h = '';
    const t = u || h;
    const rules = [[/google/, 'جوجل'], [/bing/, 'بينج'], [/instagram/, 'إنستغرام'], [/(^|\.)x\.com|twitter|t\.co$/, 'إكس'], [/snapchat/, 'سناب شات'], [/tiktok/, 'تيك توك'], [/linkedin|lnkd/, 'لينكدإن'], [/facebook|fb\./, 'فيسبوك'], [/whatsapp|wa\.me/, 'واتساب'], [/youtube/, 'يوتيوب'], [/chatgpt|openai/, 'ChatGPT'], [/perplexity/, 'Perplexity'], [/claude\.ai|anthropic/, 'Claude'], [/gemini/, 'Gemini'], [/copilot/, 'Copilot'], [/mail|outlook/, 'البريد']];
    for (const [re, n] of rules) if (re.test(t)) return { source: n, medium: m || (h ? 'referral' : 'utm') };
    if (t) return { source: t, medium: m || 'referral' };
    return { source: 'مباشر', medium: 'direct' };
  };
  A.track = async () => {
    try {
      if (navigator.doNotTrack === '1') return;
      const vid = A.ls.get('awan_vid', null) || A.uid(); A.ls.set('awan_vid', vid);
      let sid; try { sid = sessionStorage.getItem('awan_sid') || A.uid(); sessionStorage.setItem('awan_sid', sid); } catch (e) { sid = A.uid(); }
      const ps = new URLSearchParams(location.search);
      const src = A.source(document.referrer, ps);
      const ua = navigator.userAgent;
      const device = /iPad|Tablet/i.test(ua) ? 'جهاز لوحي' : /Mobi|Android|iPhone/i.test(ua) ? 'جوال' : 'كمبيوتر';
      const browser = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : 'أخرى';
      const os = /iPhone|iPad|Mac OS/.test(ua) ? (/(iPhone|iPad)/.test(ua) ? 'iOS' : 'macOS') : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : 'أخرى';
      const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || '';
      const row = { id: A.uid(), vid, sid, path: (location.pathname.split('/').pop() || 'index.html'), title: document.title.slice(0, 160), referrer: (document.referrer || '').slice(0, 300), source: src.source, medium: src.medium, campaign: ps.get('utm_campaign') || '', device, browser, os, lang: navigator.language || '', tz, country: TZC[tz] || (tz.split('/')[0] === 'Asia' ? 'آسيا (أخرى)' : tz.split('/')[0] === 'Europe' ? 'أوروبا' : tz.split('/')[0] === 'Africa' ? 'أفريقيا' : tz.split('/')[0] === 'America' ? 'الأمريكتان' : 'غير معروف'), screen: screen.width + 'x' + screen.height, created_at: new Date().toISOString(), seconds: 0 };
      await A.ready;
      if (LIVE) await liveDb.insertQuiet('page_views', row); else { await demoDb.insert('page_views', row); }
      const t0 = Date.now(); let sent = false;
      const end = () => {
        if (sent) return; sent = true; const s = Math.min(3600, Math.round((Date.now() - t0) / 1000));
        if (LIVE) { try { fetch(C.supabaseUrl + '/rest/v1/rpc/track_end', { method: 'POST', keepalive: true, headers: { apikey: C.supabaseAnonKey, Authorization: 'Bearer ' + C.supabaseAnonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_id: row.id, p_seconds: s }) }); } catch (e) {} }
        else demoDb.update('page_views', row.id, { seconds: s }).catch(() => {});
      };
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') end(); });
      addEventListener('pagehide', end);
    } catch (e) { /* الإحصاء لا يوقف الصفحة */ }
  };
  A.analytics = async (days) => {
    const since = new Date(Date.now() - days * 86400000).toISOString();
    if (LIVE) return A.rpc('analytics_summary', { p_days: days });
    const rows = await demoDb.list('page_views', { gte: { created_at: since } });
    const cnt = (f) => { const m = {}; rows.forEach((r) => { const k = f(r) || '—'; m[k] = (m[k] || 0) + 1; }); return Object.entries(m).map(([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n); };
    const byDay = {}; for (let i = days - 1; i >= 0; i--) { const d = new Date(Date.now() - i * 86400000); byDay[d.toISOString().slice(0, 10)] = 0; }
    rows.forEach((r) => { const k = r.created_at.slice(0, 10); if (k in byDay) byDay[k]++; });
    const secs = rows.filter((r) => r.seconds > 0);
    return {
      views: rows.length, visitors: new Set(rows.map((r) => r.vid)).size, sessions: new Set(rows.map((r) => r.sid)).size,
      avg_seconds: secs.length ? Math.round(secs.reduce((a, r) => a + r.seconds, 0) / secs.length) : 0,
      by_day: Object.entries(byDay).map(([d, n]) => ({ d, n })), pages: cnt((r) => r.path).slice(0, 12), sources: cnt((r) => r.source).slice(0, 10),
      devices: cnt((r) => r.device), countries: cnt((r) => r.country).slice(0, 10), browsers: cnt((r) => r.browser).slice(0, 6), campaigns: cnt((r) => r.campaign).filter((x) => x.k !== '—' && x.k).slice(0, 8)
    };
  };

  /* طلبات التسجيل من نماذج الموقع */
  A.lead = async (o) => {
    const row = Object.assign({ id: A.uid(), status: 'new', created_at: new Date().toISOString(), source: A.source(document.referrer, new URLSearchParams(location.search)).source, page: location.pathname.split('/').pop() || 'index.html' }, o);
    await A.ready;
    if (LIVE) return liveDb.insertQuiet('leads', row);
    return demoDb.insert('leads', row);
  };

  /* ---------- واجهة مشتركة ---------- */
  A.toast = (msg, err) => {
    let w = document.querySelector('.toasts'); if (!w) { w = document.createElement('div'); w.className = 'toasts'; w.setAttribute('role', 'status'); document.body.appendChild(w); }
    const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; w.appendChild(t); setTimeout(() => t.remove(), err ? 6000 : 3500);
  };
  A.fail = (e) => { console.error(e); A.toast((e && e.message) || 'حدث خطأ غير متوقع', true); };
  A.modal = (o) => {
    const m = document.createElement('div'); m.className = 'mask';
    m.innerHTML = '<div class="modal' + (o.wide ? ' wide' : '') + '" role="dialog" aria-modal="true"><header><h3></h3><button class="btn b-soft ib" data-x aria-label="إغلاق">' + A.icon('x') + '</button></header><div class="bd"></div>' + ((o.actions || []).length ? '<footer></footer>' : '') + '</div>';
    m.querySelector('h3').textContent = o.title || '';
    m.querySelector('.bd').innerHTML = o.body || '';
    const close = () => { m.remove(); document.removeEventListener('keydown', onKey); if (o.onClose) o.onClose(); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    m.addEventListener('click', (e) => { if (e.target === m || e.target.closest('[data-x]')) close(); });
    const ft = m.querySelector('footer');
    (o.actions || []).forEach((a) => {
      const b = document.createElement('button'); b.className = 'btn ' + (a.cls || 'b-line'); b.textContent = a.label;
      b.addEventListener('click', async () => { if (!a.onClick) return close(); b.disabled = true; try { const r = await a.onClick(m); if (r !== false) close(); } catch (e) { A.fail(e); } finally { b.disabled = false; } });
      ft.appendChild(b);
    });
    document.body.appendChild(m);
    const f = m.querySelector('.bd input,.bd select,.bd textarea'); if (f) setTimeout(() => f.focus(), 30);
    return { el: m, close };
  };
  A.ask = (text, ok, danger) => new Promise((res) => {
    let done = false;
    A.modal({ title: 'تأكيد', body: '<p>' + esc(text) + '</p>', onClose: () => { if (!done) res(false); }, actions: [{ label: 'إلغاء', cls: 'b-line', onClick: () => { done = true; res(false); } }, { label: ok || 'تأكيد', cls: danger ? 'b-red' : 'b-pri', onClick: () => { done = true; res(true); } }] });
  });
  A.form = (root) => { const o = {}; root.querySelectorAll('[name]').forEach((el) => { o[el.name] = el.type === 'checkbox' ? el.checked : el.value.trim(); }); return o; };

  A.shell = async (active) => {
    const me = await A.auth.me();
    const links = [['index.html', 'الموقع'], ['programs.html', 'الدورات']];
    if (me) links.push(['account.html', me.role === 'trainer' ? 'مساحة المدرب' : 'حسابي']);
    if (me && me.role !== 'trainee') links.push(['admin.html', 'لوحة التحكم']);
    const h = document.createElement('div');
    h.innerHTML = (LIVE ? '' : '<div class="demo-bar">وضع المعاينة: الحسابات والبيانات هنا تجريبية ومحفوظة في هذا المتصفح فقط. <button type="button" data-reset>إعادة البيانات التجريبية</button></div>') +
      '<header class="top"><div class="in2"><button class="burger2" aria-label="القائمة" data-burger>' + A.icon('menu') + '</button><a class="brand" href="index.html"><img src="images/logo-white.png" alt="أوان"></a><nav data-nav>' +
      links.map((l) => '<a href="' + l[0] + '"' + (l[0] === active ? ' class="on"' : '') + '>' + l[1] + '</a>').join('') + '</nav><span class="sp"></span>' +
      (me ? '<button class="me" data-me><span class="nm">' + esc(me.full_name || me.email) + '</span><span class="av">' + esc(A.initials(me.full_name)) + '</span></button>' : '<a class="btn b-pri b-sm" href="login.html">تسجيل الدخول</a>') +
      '</div><div class="menu-pop" data-pop>' + (me ? '<div style="padding:10px 12px"><b class="fh" style="color:var(--ink)"></b><div class="tiny muted ltr" style="text-align:start" data-em></div><span class="badge bg-g" style="margin-top:6px">' + esc(A.roleName[me.role] || '') + '</span></div><a href="account.html#profile">' + A.icon('user') + 'ملفي الشخصي</a>' + (me.role !== 'trainee' ? '<a href="admin.html">' + A.icon('chart') + 'لوحة التحكم</a>' : '') + '<button data-out>' + A.icon('out') + 'تسجيل الخروج</button>' : '') + '</div></header>';
    document.body.prepend(h);
    if (me) { h.querySelector('[data-pop] b').textContent = me.full_name || ''; h.querySelector('[data-em]').textContent = me.email || ''; }
    const pop = h.querySelector('[data-pop]');
    h.addEventListener('click', async (e) => {
      if (e.target.closest('[data-me]')) { pop.classList.toggle('open'); return; }
      if (e.target.closest('[data-burger]')) { h.querySelector('[data-nav]').classList.toggle('open'); return; }
      if (e.target.closest('[data-out]')) { await A.auth.signOut(); location.href = 'login.html'; return; }
      if (e.target.closest('[data-reset]')) { if (await A.ask('سيتم حذف كل البيانات التجريبية في هذا المتصفح وإعادة البيانات الأصلية. هل تريد المتابعة؟', 'إعادة الضبط', true)) { A.ls.del(DK); A.ls.del(SKEY); location.href = 'login.html'; } }
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('[data-me]') && !e.target.closest('[data-pop]')) pop.classList.remove('open'); });
    return me;
  };

  /* رسم بياني خطي بسيط بالـ SVG يتكيف مع العرض */
  A.lineChart = (svg, pts) => {
    const draw = () => {
      const W = svg.clientWidth || 600, H = svg.clientHeight || 220, p = { l: 36, r: 12, t: 14, b: 26 };
      const max = Math.max(1, ...pts.map((x) => x.n)); const n = pts.length;
      const X = (i) => W - p.r - (i * (W - p.l - p.r)) / Math.max(1, n - 1); /* من اليمين لليسار */
      const Y = (v) => H - p.b - (v / max) * (H - p.t - p.b);
      const line = pts.map((x, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(x.n).toFixed(1)).join(' ');
      const area = line + ' L' + X(n - 1).toFixed(1) + ' ' + (H - p.b) + ' L' + X(0).toFixed(1) + ' ' + (H - p.b) + ' Z';
      let g = ''; for (let k = 0; k <= 4; k++) { const v = Math.round((max * k) / 4); const y = Y(v); g += '<line x1="' + p.l + '" x2="' + (W - p.r) + '" y1="' + y + '" y2="' + y + '" stroke="#E2E0F0"/><text x="' + (p.l - 6) + '" y="' + (y + 4) + '" text-anchor="end">' + v + '</text>'; }
      const step = Math.max(1, Math.ceil(n / 7)); let lb = '';
      pts.forEach((x, i) => { if (i % step === 0 || i === n - 1) lb += '<text x="' + X(i) + '" y="' + (H - 6) + '" text-anchor="middle">' + esc(A.fmtShort(x.d)) + '</text>'; });
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.innerHTML = '<defs><linearGradient id="lgA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#64B19D" stop-opacity=".35"/><stop offset="1" stop-color="#64B19D" stop-opacity="0"/></linearGradient></defs>' + g + '<path d="' + area + '" fill="url(#lgA)"/><path d="' + line + '" fill="none" stroke="#28857A" stroke-width="2.5" stroke-linejoin="round"/>' + lb;
    };
    draw(); if (!svg._ro) { svg._ro = new ResizeObserver(draw); svg._ro.observe(svg); } else { svg._ro.disconnect(); svg._ro = new ResizeObserver(draw); svg._ro.observe(svg); }
  };
  A.bars = (list, unit) => {
    if (!list || !list.length) return '<div class="empty small">لا توجد بيانات بعد</div>';
    const max = Math.max(...list.map((x) => x.n));
    return '<div class="bars">' + list.map((x) => '<div class="bar"><span title="' + esc(x.k) + '" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.k) + '</span><div class="tr"><span style="width:' + Math.max(3, (x.n / max) * 100) + '%"></span></div><b>' + A.num(x.n) + (unit || '') + '</b></div>').join('') + '</div>';
  };

  /* ---------- بيانات المعاينة ---------- */
  async function seed() {
    const now = Date.now(), H = 3600000, DY = 86400000, iso = (t) => new Date(t).toISOString();
    const pw = await sha('Awan@2026');
    const courses = staticCourses();
    const pick = (cat, i) => (courses.filter((c) => c.cat === cat)[i || 0] || courses[0]).code;
    const P = (o) => Object.assign({ id: A.uid(), active: true, created_at: iso(now - 40 * DY), sample: true, pw }, o);
    const admin = P({ full_name: 'مدير المنصة', email: 'admin@awan.demo', role: 'admin', phone: '0500000000' });
    const tr1 = P({ full_name: 'أ. سامي القحطاني', email: 'trainer@awan.demo', role: 'trainer', phone: '0550000001', specialty: 'تقنية وأمن المعلومات', bio: 'مدرب تجريبي لعرض مساحة المدرب.' });
    const tr2 = P({ full_name: 'أ. هيفاء الزهراني', email: 'trainer2@awan.demo', role: 'trainer', phone: '0550000002', specialty: 'الإدارة والقيادة', bio: 'مدربة تجريبية لعرض المنصة.' });
    const st = P({ full_name: 'نورة السبيعي', email: 'trainee@awan.demo', role: 'trainee', phone: '0560000001', org: 'جهة تجريبية' });
    const others = ['فهد الدوسري', 'ريم الشهري', 'عبدالله الغامدي', 'سارة المطيري', 'ماجد الحربي', 'لمى العنزي', 'تركي الشمري'].map((n, i) => P({ full_name: n, email: 'trainee' + (i + 2) + '@awan.demo', role: 'trainee', phone: '05600000' + (10 + i) }));
    const cIT = pick('IT', 1), cM = pick('M', 0), cP = pick('P', 0), cMS = pick('MS', 0), cHR = (courses.find((c) => /^HR|^HT/.test(c.code)) || courses[5]).code, cQ = pick('Q', 0);
    const S = (o) => Object.assign({ id: A.uid(), status: 'scheduled', mode: 'online', capacity: 25, location: '', room_key: A.uid().slice(0, 8), created_at: iso(now - 10 * DY), sample: true }, o);
    const s0 = S({ course_code: cIT, trainer_id: tr1.id, starts_at: iso(now - 15 * 60000), ends_at: iso(now + 2 * H), status: 'live', notes: 'جلسة تجريبية مفتوحة الآن لعرض الفصل المباشر.' });
    const s1 = S({ course_code: cM, trainer_id: tr2.id, starts_at: iso(now + 2 * DY + 3 * H), ends_at: iso(now + 2 * DY + 6 * H) });
    const s2 = S({ course_code: cP, trainer_id: tr2.id, starts_at: iso(now + 6 * DY), ends_at: iso(now + 6 * DY + 4 * H), mode: 'onsite', location: 'مقر أوان، حي الربيع، الرياض' });
    const s3 = S({ course_code: cMS, trainer_id: tr1.id, starts_at: iso(now + 10 * DY), ends_at: iso(now + 10 * DY + 3 * H), mode: 'hybrid', location: 'مقر أوان + بث مباشر' });
    const s4 = S({ course_code: cHR, trainer_id: tr2.id, starts_at: iso(now + 17 * DY), ends_at: iso(now + 17 * DY + 5 * H) });
    const s5 = S({ course_code: cQ, trainer_id: tr1.id, starts_at: iso(now - 12 * DY), ends_at: iso(now - 12 * DY + 4 * H), status: 'done' });
    const E = (o) => Object.assign({ id: A.uid(), status: 'active', paid: true, amount: 500, progress: 0, created_at: iso(now - 8 * DY), sample: true }, o);
    const enr = [
      E({ user_id: st.id, course_code: cIT, session_id: s0.id, progress: 40 }),
      E({ user_id: st.id, course_code: cM, session_id: s1.id, progress: 0 }),
      E({ user_id: st.id, course_code: cQ, session_id: s5.id, progress: 100, status: 'completed', completed_at: iso(now - 11 * DY) })
    ];
    others.forEach((o, i) => { enr.push(E({ user_id: o.id, course_code: [cIT, cM, cP, cMS][i % 4], session_id: [s0, s1, s2, s3][i % 4].id, progress: (i * 17) % 90, paid: i % 3 !== 0, status: i % 3 === 0 ? 'pending' : 'active' })); });
    const lessons = [];
    [cIT, cM, cP, cMS, cHR, cQ].forEach((code) => {
      const c = courses.find((x) => x.code === code); let ord = 1;
      lessons.push({ id: A.uid(), course_code: code, ord: ord++, title: 'مقدمة الدورة', kind: 'video', url: 'images/saudi-training.mp4', body: 'مرحبا بك في دورة ' + c.title + '. هذا مقطع تجريبي يوضح مكان فيديو المقدمة. يرفع المدرب الفيديو الحقيقي من مساحة المدرب.', duration_min: 1, is_preview: true, created_at: iso(now - 20 * DY), sample: true });
      (c.topics || []).forEach((t) => lessons.push({ id: A.uid(), course_code: code, ord: ord++, title: t, kind: 'text', body: 'الوحدة: ' + t + '\n\nهذا نص تجريبي يحدد مكان شرح الوحدة. يكتب المدرب الشرح ويضيف الملفات والروابط من مساحة المدرب.', duration_min: 15, created_at: iso(now - 20 * DY), sample: true }));
      const opts = (c.topics || []).slice(0, 3).concat(['موضوع خارج هذه الدورة']);
      lessons.push({ id: A.uid(), course_code: code, ord: ord++, title: 'اختبار قصير', kind: 'quiz', body: JSON.stringify([{ q: 'أي مما يلي ليس من محاور هذه الدورة؟ (سؤال تجريبي)', o: opts, a: 3 }, { q: 'هل تحصل على شهادة إتمام بعد إنهاء الدورة؟ (سؤال تجريبي)', o: ['نعم', 'لا'], a: 0 }]), duration_min: 5, created_at: iso(now - 20 * DY), sample: true });
    });
    const prog = [];
    lessons.filter((l) => l.course_code === cIT).slice(0, 2).forEach((l) => prog.push({ id: A.uid(), user_id: st.id, lesson_id: l.id, course_code: cIT, done_at: iso(now - 3 * DY), sample: true }));
    lessons.filter((l) => l.course_code === cQ).forEach((l) => prog.push({ id: A.uid(), user_id: st.id, lesson_id: l.id, course_code: cQ, done_at: iso(now - 11 * DY), sample: true }));
    const cq = courses.find((x) => x.code === cQ);
    const certs = [{ id: A.uid(), code: 'AWN-' + Math.random().toString(36).slice(2, 8).toUpperCase(), user_id: st.id, full_name: st.full_name, course_code: cQ, course_title: cq.title, session_id: s5.id, issued_at: iso(now - 11 * DY), created_at: iso(now - 11 * DY), sample: true }];
    const srcs = ['إنستغرام', 'جوجل', 'مباشر', 'واتساب', 'لينكدإن', 'إكس', 'سناب شات'];
    const names = ['خالد العمري', 'منيرة القرني', 'سلطان البقمي', 'هند الرشيدي', 'بندر الشهراني', 'أمل الجهني', 'وليد السهلي', 'دانة المالكي', 'ياسر العسيري', 'جواهر الحارثي', 'إدارة الموارد البشرية (جهة)', 'مستشفى تجريبي', 'شركة تجريبية للتقنية', 'هيئة تجريبية'];
    const stt = ['new', 'new', 'new', 'contacted', 'contacted', 'qualified', 'won', 'lost'];
    const leads = names.map((n, i) => { const c = courses[(i * 23) % courses.length]; return { id: A.uid(), name: n, phone: '05' + String(50000000 + i * 1234567).slice(0, 8), email: 'lead' + (i + 1) + '@example.com', company: i > 9 ? n : '', reg_type: i > 9 ? 'مؤسسة (6 متدربين أو أكثر)' : i % 4 === 0 ? 'مجموعة (2 – 5 متدربين)' : 'فرد', course_code: c.code, course_title: c.title, source: srcs[i % srcs.length], page: 'course-' + c.code.toLowerCase() + '.html', status: stt[i % stt.length], notes: '', follow_up: i % 3 === 0 ? iso(now + (i % 5) * DY) : null, created_at: iso(now - (i * 1.7) * DY - i * H), sample: true }; });
    const pages = ['index.html', 'programs.html', 'about.html'].concat(courses.slice(0, 40).map((c) => 'course-' + c.code.toLowerCase() + '.html'));
    const wsrc = [['جوجل', 30], ['إنستغرام', 22], ['مباشر', 18], ['واتساب', 10], ['إكس', 6], ['لينكدإن', 5], ['سناب شات', 5], ['ChatGPT', 2], ['تيك توك', 2]];
    const wdev = [['جوال', 68], ['كمبيوتر', 28], ['جهاز لوحي', 4]];
    const wctry = [['السعودية', 84], ['الإمارات', 4], ['الكويت', 3], ['مصر', 3], ['الأردن', 2], ['البحرين', 2], ['قطر', 2]];
    const wpick = (arr, r) => { const tot = arr.reduce((a, x) => a + x[1], 0); let v = r * tot; for (const x of arr) { v -= x[1]; if (v <= 0) return x[0]; } return arr[0][0]; };
    let seedN = 7; const rnd = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647; };
    const views = [];
    for (let d = 29; d >= 0; d--) {
      const base = 18 + Math.round(10 * Math.sin(d / 4)) + (d < 7 ? 10 : 0);
      for (let k = 0; k < base; k++) {
        const t = now - d * DY - Math.floor(rnd() * DY * 0.9); const vid = 'v' + Math.floor(rnd() * 400);
        views.push({ id: A.uid(), vid, sid: vid + '-' + d, path: rnd() < 0.35 ? 'index.html' : pages[Math.floor(rnd() * pages.length)], title: '', referrer: '', source: wpick(wsrc, rnd()), medium: '', campaign: rnd() < 0.08 ? 'حملة ديسمبر' : '', device: wpick(wdev, rnd()), browser: rnd() < 0.55 ? 'Safari' : 'Chrome', os: '', lang: 'ar', tz: '', country: wpick(wctry, rnd()), screen: '', created_at: iso(t), seconds: Math.round(20 + rnd() * 240), sample: true });
      }
    }
    const att = [{ id: A.uid(), session_id: s5.id, user_id: st.id, joined_at: iso(now - 12 * DY), left_at: iso(now - 12 * DY + 3.8 * H), minutes: 228, sample: true }];
    return { v: 2, t: { profiles: [admin, tr1, tr2, st].concat(others), courses, sessions: [s0, s1, s2, s3, s4, s5], enrollments: enr, lessons, lesson_progress: prog, quiz_attempts: [], certificates: certs, leads, page_views: views, attendance: att, class_messages: [], settings: [] } };
  }
  A.clearSamples = async () => {
    if (LIVE) return; await dload();
    for (const t in D.t) { if (t === 'courses') continue; D.t[t] = D.t[t].filter((r) => !r.sample || (t === 'profiles' && r.role === 'admin')); }
    dsave();
  };
})();

/* ---------- صور الدورات: كل 16 صورة في ملف واحد، وتُقتطع صورة كل دورة عند ظهورها ---------- */
(function () {
  var M = window.AWAN_ATLAS = {"M-11":[0,0],"M-15":[0,1],"M-26":[0,2],"M-13":[0,3],"M-32":[0,4],"M-31":[0,5],"M-12":[0,6],"M-14":[0,7],"M-16":[0,8],"M-36":[0,9],"M-43":[0,10],"M-38":[0,11],"M-46":[0,12],"M-18":[0,13],"M-17":[0,14],"M-22":[0,15],"M-24":[1,0],"M-27":[1,1],"M-23":[1,2],"M-29":[1,3],"M-34":[1,4],"M-37":[1,5],"M-33":[1,6],"M-28":[1,7],"M-21":[1,8],"M-20":[1,9],"M-30":[1,10],"M-35":[1,11],"M-48":[1,12],"M-42":[1,13],"M-25":[1,14],"M-19":[1,15],"M-44":[2,0],"M-39":[2,1],"M-41":[2,2],"R-18":[2,3],"R-20":[2,4],"R-22":[2,5],"R-11":[2,6],"R-21":[2,7],"R-14":[2,8],"R-17":[2,9],"HT-18":[2,10],"HT-19":[2,11],"R-12":[2,12],"R-19":[2,13],"R-16":[2,14],"MS-27":[2,15],"MS-25":[3,0],"MS-14":[3,1],"MS-22":[3,2],"MS-11":[3,3],"MS-24":[3,4],"R-15":[3,5],"P-13":[3,6],"P-15":[3,7],"P-14":[3,8],"P-16":[3,9],"M-40":[3,10],"M-45":[3,11],"P-11":[3,12],"P-12":[3,13],"P-17":[3,14],"P-18":[3,15],"P-19":[4,0],"P-20":[4,1],"P-21":[4,2],"MS-12":[4,3],"MS-15":[4,4],"MS-19":[4,5],"MS-26":[4,6],"IT-12":[4,7],"IT-11":[4,8],"IT-13":[4,9],"IT-14":[4,10],"IT-15":[4,11],"IT-16":[4,12],"IT-17":[4,13],"IT-18":[4,14],"IT-19":[4,15],"IT-20":[5,0],"IT-21":[5,1],"IT-22":[5,2],"IT-25":[5,3],"IT-26":[5,4],"IT-27":[5,5],"IT-28":[5,6],"IT-29":[5,7],"IT-31":[5,8],"IT-32":[5,9],"IT-36":[5,10],"IT-37":[5,11],"IT-38":[5,12],"IT-39":[5,13],"IT-40":[5,14],"IT-41":[5,15],"IT-46":[6,0],"IT-23":[6,1],"IT-30":[6,2],"IT-45":[6,3],"IT-50":[6,4],"MS-13":[6,5],"MS-16":[6,6],"MS-20":[6,7],"MS-21":[6,8],"MS-23":[6,9],"MS-17":[6,10],"MS-18":[6,11],"M-47":[6,12],"HT-11":[6,13],"HT-12":[6,14],"HT-13":[6,15],"HT-14":[7,0],"HT-15":[7,1],"HT-16":[7,2],"HT-17":[7,3],"HT-20":[7,4],"HT-21":[7,5],"HT-22":[7,6],"FA-11":[7,7],"FA-12":[7,8],"FA-13":[7,9],"FA-14":[7,10],"FA-16":[7,12],"FA-17":[7,13],"FA-18":[7,14],"FA-19":[7,15],"FA-20":[8,0],"FA-21":[8,1],"FA-23":[8,2],"FA-24":[8,3],"FA-25":[8,4],"FA-26":[8,5],"FA-27":[8,6],"FA-28":[8,7],"FA-29":[8,8],"FA-30":[8,9],"FA-31":[8,10],"FA-32":[8,11],"FA-33":[8,12],"FA-34":[8,13],"FA-35":[8,14],"FA-36":[8,15],"FA-37":[9,0],"FA-22":[9,5],"SB-11":[9,6],"SB-12":[9,7],"SB-15":[9,8]};
  var N = 4, TW = 720, TH = 480, KEY = 'images/c.gif#';
  var atl = {}, tiles = {};
  function atlas(a) {
    if (atl[a]) return atl[a];
    var url = 'images/atlas/a' + a + '.jpg';
    function load(u) { return new Promise(function (ok, no) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = no; i.src = u; }); }
    return atl[a] = (window.fetch ? fetch(url).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) { return load(URL.createObjectURL(b)); }) : Promise.reject()).catch(function () { return load(url); });
  }
  function tile(code) {
    code = String(code).toUpperCase();
    if (tiles[code]) return tiles[code];
    var e = M[code]; if (!e) return Promise.reject(code);
    return tiles[code] = atlas(e[0]).then(function (img) {
      var c = document.createElement('canvas'); c.width = TW; c.height = TH;
      c.getContext('2d').drawImage(img, (e[1] % N) * TW, Math.floor(e[1] / N) * TH, TW, TH, 0, 0, TW, TH);
      return new Promise(function (ok) { if (c.toBlob) c.toBlob(function (b) { ok(b ? URL.createObjectURL(b) : c.toDataURL('image/jpeg', .88)); }, 'image/jpeg', .9); else ok(c.toDataURL('image/jpeg', .88)); });
    });
  }
  window.AWAN_TILE = tile;
  function codeOf(el) {
    var s = el.getAttribute('src') || '', i = s.indexOf(KEY);
    if (i > -1) return { k: 'src', c: s.slice(i + KEY.length) };
    var st = el.getAttribute('style') || ''; i = st.indexOf(KEY);
    if (i > -1) { var m = st.slice(i + KEY.length).match(/^[a-z0-9-]+/i); if (m) return { k: 'bg', c: m[0] }; }
    return null;
  }
  function fill(el) {
    var t = codeOf(el); if (!t) return;
    var cur = el.getAttribute('data-ct'); if (cur === t.c) return; el.setAttribute('data-ct', t.c);
    tile(t.c).then(function (u) {
      var n = codeOf(el); if (!n || n.c !== t.c) return;
      el.removeAttribute('data-ct');
      if (n.k === 'src') el.src = u; else el.style.backgroundImage = 'url("' + u + '")';
    }, function () {
      var e = M[String(t.c).toUpperCase()], n = codeOf(el); if (!e || !n || n.c !== t.c) return;
      var s = el.style, x = (e[1] % N) * 100 / (N - 1), y = Math.floor(e[1] / N) * 100 / 3;
      s.backgroundImage = 'url("images/atlas/a' + e[0] + '.jpg")'; s.backgroundSize = '400% 400%'; s.backgroundPosition = x + '% ' + y + '%';
    });
  }
  var io = ('IntersectionObserver' in window) ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); fill(e.target); } });
  }, { rootMargin: '800px 0px' }) : null;
  function watch(el) {
    if (el.nodeType !== 1) return;
    var list = [el].concat([].slice.call(el.querySelectorAll ? el.querySelectorAll('[src*="c.gif#"],[style*="c.gif#"]') : []));
    list.forEach(function (x) { var c = codeOf(x); if (!c || x.getAttribute('data-ct') === c.c) return; if (io) io.observe(x); else fill(x); });
  }
  function start() {
    watch(document.body || document.documentElement);
    if ('MutationObserver' in window) new MutationObserver(function (ms) {
      ms.forEach(function (m) {
        if (m.type === 'attributes') watch(m.target);
        else [].forEach.call(m.addedNodes, watch);
      });
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'style'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
