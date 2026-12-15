/* منصة أوان: ربط صفحات الموقع العامة بالمنصة
   - زر "تسجيل الدخول / حسابي" في الشريط العلوي
   - تسجيل الزيارة ومصدرها (بدون ملفات تعريف إعلانية)
   - إرسال نماذج التسجيل في الموقع إلى لوحة التحكم مع بقاء سلوكها كما هو
   - عرض المواعيد القادمة وسعر الدورة من قاعدة البيانات في صفحات الدورات */
(function () {
  'use strict';
  const A = window.Awan; if (!A || window.__awanBoot) return; window.__awanBoot = true;
  const page = location.pathname.split('/').pop() || 'index.html';
  const m = /^course-([a-z0-9-]+)\.html$/i.exec(page);
  const code = m ? m[1].toUpperCase() : '';

  /* في المعاينة تحتاج قاعدة بيانات المتصفح قائمة الدورات قبل أول استخدام */
  let need = null;
  const ready = () => need || (need = new Promise((res) => {
    if (A.live || window.AWAN_COURSES) return res();
    const s = document.createElement('script'); s.src = 'js/courses.js'; s.onload = s.onerror = () => res(); document.head.appendChild(s);
  }));

  /* زر الدخول */
  async function loginBtn() {
    const hdr = document.querySelector('header .nav') || document.querySelector('header');
    if (!hdr || hdr.querySelector('[data-awan-login]')) return;
    let me = null; try { if (A.live) me = await A.auth.me(); else if (A.ls.get('awan_demo_session', null)) { await ready(); me = await A.auth.me(); } } catch (e) {}
    const a = document.createElement('a');
    a.setAttribute('data-awan-login', ''); a.className = 'btn';
    a.href = me ? (me.role === 'admin' ? 'admin.html' : 'account.html') : 'login.html';
    a.textContent = me ? (me.role === 'admin' ? 'لوحة التحكم' : 'حسابي') : 'تسجيل الدخول';
    a.style.cssText = 'padding:9px 18px;font-size:15px;background:transparent;color:#fff;border:1.5px solid rgba(255,255,255,.55);white-space:nowrap';
    const reg = Array.from(hdr.querySelectorAll('a.btn')).find((x) => /سجّل|سجل/.test(x.textContent));
    if (reg && reg.parentNode) reg.parentNode.insertBefore(a, reg);
    else hdr.appendChild(a);
    if (matchMedia('(max-width:560px)').matches) a.style.padding = '8px 12px';
    const ml = document.querySelector('[data-awan-mlogin]'); if (ml) { ml.href = a.href; ml.textContent = a.textContent; }
  }

  /* قائمة الهاتف: زر القائمة في كل الصفحات ورابط الدخول داخلها */
  function mobileMenu() {
    const nav = document.querySelector('header .nav'); if (!nav) return;
    const menu = nav.querySelector('.menu'); if (!menu) return;
    let bt = nav.querySelector('.burger');
    if (!bt) {
      bt = document.createElement('button'); bt.type = 'button'; bt.className = 'burger'; bt.setAttribute('aria-label', 'القائمة'); bt.textContent = '☰';
      nav.appendChild(bt);
      bt.addEventListener('click', () => menu.classList.toggle('open'));
    }
    menu.addEventListener('click', (e) => { if (e.target.closest('a')) menu.classList.remove('open'); });
    if (!menu.querySelector('.awan-m')) {
      const li = document.createElement('li'); li.className = 'awan-m';
      const a = document.createElement('a'); a.href = 'login.html'; a.textContent = 'تسجيل الدخول'; a.setAttribute('data-awan-mlogin', '');
      li.appendChild(a); menu.appendChild(li);
    }
  }

  /* نماذج التسجيل: نلتقط القيم قبل أن يفرغها معالج الصفحة */
  document.addEventListener('submit', (e) => {
    const f = e.target; if (!f || !(f.id === 'regForm' || f.id === 'leadForm')) return;
    if (!f.checkValidity()) return;
    const v = (id) => { const el = f.querySelector('#' + id); return el ? String(el.value || '').trim() : ''; };
    const h = document.querySelector('h1');
    const row = { name: v('n'), phone: v('ph'), email: v('em'), company: v('co'), msg: v('msg') };
    if (code) { row.course_code = code; row.course_title = h ? h.textContent.trim() : code; row.reg_type = v('ty'); }
    else { row.reg_type = v('ty'); row.course_title = v('ty'); }
    ready().then(() => A.lead(row)).catch((er) => console.warn('lead', er));
  }, true);

  /* المواعيد القادمة في صفحة الدورة */
  async function upcoming() {
    if (!code) return;
    const box = document.getElementById('regForm'); if (!box) return;
    await ready();
    let ss = [], c = null;
    try {
      ss = (await A.db.list('sessions', { eq: { course_code: code, status: 'scheduled' }, gte: { starts_at: new Date().toISOString() }, order: ['starts_at', 'asc'], limit: 4 }));
      if (A.live) c = await A.db.get('courses', code);
    } catch (e) { return; }
    if (c && c.price != null) { const p = document.querySelector('.price'); if (p && p.firstChild && p.firstChild.nodeType === 3) p.firstChild.nodeValue = Number(c.price).toLocaleString('en-US') + ' '; }
    if (!ss.length) return;
    const d = document.createElement('div');
    d.style.cssText = 'background:#F1F0FA;border-radius:16px;padding:14px 16px;margin:0 0 16px';
    d.innerHTML = '<b style="display:block;color:#2E2A66;margin-bottom:6px">المواعيد القادمة</b>' + ss.map((s) => '<div style="display:flex;gap:10px;justify-content:space-between;font-size:15px;padding:4px 0"><span>' + A.esc(A.fmtDay(s.starts_at)) + ' · ' + A.esc(A.fmtTime(s.starts_at)) + '</span><span style="color:#1F6B62">' + A.esc(A.modeName[s.mode] || '') + '</span></div>').join('');
    const p = box.querySelector('p'); (p || box.firstChild).after(d);
  }

  /* Google Analytics 4 اختياري: يعمل فقط إذا وُضع رقمه في awan-config.js */
  function ga() {
    const id = A.cfg && A.cfg.ga4; if (!id || !/^G-[A-Z0-9]+$/.test(id)) return;
    const s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + id; document.head.appendChild(s);
    window.dataLayer = window.dataLayer || []; window.gtag = function () { window.dataLayer.push(arguments); }; window.gtag('js', new Date()); window.gtag('config', id);
  }

  const go = () => { mobileMenu(); loginBtn(); upcoming(); ready().then(() => A.track()); ga(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
