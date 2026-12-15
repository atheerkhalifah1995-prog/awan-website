/* منصة أوان: المحتوى التعليمي والتقدم والشهادات (مشترك بين المدرب والمدير والمتدرب) */
(function () {
  'use strict';
  const A = window.Awan, esc = A.esc;
  const K = (A.content = {});
  K.kinds = { video: ['فيديو', 'play'], text: ['شرح نصي', 'book'], pdf: ['ملف PDF', 'file'], link: ['رابط خارجي', 'link'], quiz: ['اختبار', 'quiz'] };

  K.lessons = (code) => A.db.list('lessons', { eq: { course_code: code }, order: ['ord', 'asc'] });

  /* رفع ملف: في التشغيل الحقيقي إلى مخزن Supabase، وفي المعاينة الملفات الصغيرة فقط */
  K.upload = async (file, folder) => {
    if (!file) return '';
    if (A.live) {
      await A.ready;
      const safe = String(file.name).replace(/[^a-zA-Z0-9._-]/g, '_').slice(-60);
      const path = (folder || 'misc') + '/' + Date.now() + '-' + safe;
      const r = await A.sb.storage.from('course-media').upload(path, file, { upsert: false, contentType: file.type });
      if (r.error) throw new Error('تعذر رفع الملف: ' + r.error.message);
      return A.sb.storage.from('course-media').getPublicUrl(path).data.publicUrl;
    }
    if (file.size > 1.5 * 1024 * 1024) throw new Error('في المعاينة تحفظ الملفات حتى 1.5 ميجابايت فقط. استخدم رابطا، أو ارفع الملف بعد التشغيل الحقيقي.');
    return await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(new Error('تعذر قراءة الملف')); fr.readAsDataURL(file); });
  };

  /* رابط فيديو: يوتيوب أو فيميو أو ملف مباشر */
  K.embed = (url) => {
    const u = String(url || '');
    let m = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([\w-]{6,})/);
    if (m) return { type: 'iframe', src: 'https://www.youtube-nocookie.com/embed/' + m[1] + '?rel=0' };
    m = u.match(/vimeo\.com\/(\d+)/); if (m) return { type: 'iframe', src: 'https://player.vimeo.com/video/' + m[1] };
    return { type: 'video', src: u };
  };
  K.safeUrl = (u) => (/^(https:\/\/|images\/|data:(video|application\/pdf|image)\/)/.test(String(u || '')) ? u : '');

  /* الاختبارات: في التشغيل الحقيقي مفاتيح الإجابة في جدول منفصل لا يراه المتدرب */
  K.quizOf = async (lesson) => {
    let qs = []; try { qs = JSON.parse(lesson.body || '[]'); } catch (e) {}
    if (A.live) { try { const k = await A.db.get('quiz_keys', lesson.id); if (k && k.answers) qs.forEach((q, i) => { q.a = k.answers[i]; }); } catch (e) {} }
    return qs;
  };
  K.saveQuiz = async (lessonId, qs) => {
    const pub = qs.map((q) => ({ q: q.q, o: q.o }));
    if (A.live) {
      await A.db.update('lessons', lessonId, { body: JSON.stringify(pub) });
      const ex = await A.db.get('quiz_keys', lessonId).catch(() => null);
      const answers = qs.map((q) => Number(q.a) || 0);
      if (ex) await A.db.update('quiz_keys', lessonId, { answers }); else await A.db.insert('quiz_keys', { id: lessonId, answers });
    } else await A.db.update('lessons', lessonId, { body: JSON.stringify(qs) });
  };
  K.submitQuiz = async (lesson, answers, me) => {
    if (A.live) return A.rpc('submit_quiz', { p_lesson: lesson.id, p_answers: answers });
    const qs = JSON.parse(lesson.body || '[]'); let score = 0; qs.forEach((q, i) => { if (Number(answers[i]) === Number(q.a)) score++; });
    await A.db.insert('quiz_attempts', { user_id: me.id, lesson_id: lesson.id, course_code: lesson.course_code, score, total: qs.length, answers });
    return { score, total: qs.length, key: qs.map((q) => q.a) };
  };

  /* التقدم */
  K.progress = async (userId, code) => {
    const [ls, done] = await Promise.all([K.lessons(code), A.db.list('lesson_progress', { eq: { user_id: userId, course_code: code } })]);
    const ids = new Set(done.map((d) => d.lesson_id));
    const n = ls.filter((l) => ids.has(l.id)).length;
    return { lessons: ls, done: ids, pct: ls.length ? Math.round((n * 100) / ls.length) : 0 };
  };
  K.markDone = async (me, lesson) => {
    const ex = await A.db.list('lesson_progress', { eq: { user_id: me.id, lesson_id: lesson.id } });
    if (!ex.length) await A.db.insert('lesson_progress', { user_id: me.id, lesson_id: lesson.id, course_code: lesson.course_code, done_at: new Date().toISOString() });
    const p = await K.progress(me.id, lesson.course_code);
    const en = (await A.db.list('enrollments', { eq: { user_id: me.id, course_code: lesson.course_code } }))[0];
    if (en && en.progress !== p.pct) await A.db.update('enrollments', en.id, { progress: p.pct });
    return p;
  };

  /* الشهادات */
  K.issueCert = async (enrollment, user, course) => {
    const ex = await A.db.list('certificates', { eq: { user_id: user.id, course_code: course.code } });
    if (ex.length) return ex[0];
    const code = 'AWN-' + Array.from(crypto.getRandomValues(new Uint8Array(4))).map((b) => b.toString(36).toUpperCase().padStart(2, '0')).join('').slice(0, 7);
    const c = await A.db.insert('certificates', { code, user_id: user.id, full_name: user.full_name, course_code: course.code, course_title: course.title, session_id: enrollment.session_id || null, issued_at: new Date().toISOString() });
    await A.db.update('enrollments', enrollment.id, { status: 'completed', progress: 100, completed_at: new Date().toISOString() });
    return c;
  };

  /* محرر محتوى الدورة: يستخدمه المدرب والمدير */
  K.editor = async (root, code, opts) => {
    opts = opts || {};
    const course = await A.course(code);
    const render = async () => {
      const ls = await K.lessons(code);
      root.innerHTML = '<div class="row" style="margin-bottom:14px"><div><h3 style="margin:0">' + esc(course ? course.title : code) + '</h3><span class="tiny muted ltr">' + esc(code) + '</span></div><span class="sp"></span>' +
        Object.keys(K.kinds).map((k) => '<button class="btn b-soft b-sm" data-add="' + k + '">' + A.icon(K.kinds[k][1]) + K.kinds[k][0] + '</button>').join('') + '</div>' +
        (ls.length ? '<div class="tw"><table class="t stack"><thead><tr><th>#</th><th>الدرس</th><th>النوع</th><th>المدة</th><th>معاينة مجانية</th><th></th></tr></thead><tbody>' +
          ls.map((l, i) => '<tr><td data-l="#">' + (i + 1) + '</td><td data-l="الدرس"><b class="fh" style="color:var(--ink)">' + esc(l.title) + '</b></td><td data-l="النوع">' + A.icon(K.kinds[l.kind] ? K.kinds[l.kind][1] : 'file') + ' ' + esc(K.kinds[l.kind] ? K.kinds[l.kind][0] : l.kind) + '</td><td data-l="المدة">' + (l.duration_min ? esc(l.duration_min) + ' د' : '—') + '</td><td data-l="معاينة">' + (l.is_preview ? '<span class="badge bg-g">نعم</span>' : '') + '</td><td><div class="act"><button class="btn b-soft ib" title="لأعلى" data-up="' + esc(l.id) + '"' + (i ? '' : ' disabled') + '>↑</button><button class="btn b-soft ib" title="تعديل" data-ed="' + esc(l.id) + '">' + A.icon('edit') + '</button><button class="btn b-red ib" title="حذف" data-del="' + esc(l.id) + '">' + A.icon('trash') + '</button></div></td></tr>').join('') +
          '</tbody></table></div>' : '<div class="card empty"><b>لا توجد دروس بعد</b>أضف أول درس من الأزرار في الأعلى: فيديو، شرح، ملف، رابط أو اختبار.</div>');
      root.querySelectorAll('[data-add]').forEach((b) => b.onclick = () => edit({ kind: b.dataset.add, course_code: code, ord: ls.length + 1 }));
      root.querySelectorAll('[data-ed]').forEach((b) => b.onclick = () => edit(ls.find((l) => l.id === b.dataset.ed)));
      root.querySelectorAll('[data-del]').forEach((b) => b.onclick = async () => { if (await A.ask('حذف هذا الدرس نهائيا؟', 'حذف', true)) { await A.db.remove('lessons', b.dataset.del).catch(A.fail); render(); } });
      root.querySelectorAll('[data-up]').forEach((b) => b.onclick = async () => {
        const i = ls.findIndex((l) => l.id === b.dataset.up); if (i < 1) return;
        const a = ls[i - 1], c = ls[i]; await A.db.update('lessons', a.id, { ord: c.ord || i + 1 }); await A.db.update('lessons', c.id, { ord: a.ord || i }); render();
      });
    };
    const edit = async (l) => {
      const isNew = !l.id; const kind = l.kind;
      let qs = kind === 'quiz' && l.id ? await K.quizOf(l) : [];
      if (kind === 'quiz' && !qs.length) qs = [{ q: '', o: ['', ''], a: 0 }];
      const qHtml = () => qs.map((q, i) => '<div class="q" data-qi="' + i + '"><div class="row"><b style="margin:0">سؤال ' + (i + 1) + '</b><span class="sp"></span><button type="button" class="btn b-red b-sm" data-qdel="' + i + '">حذف السؤال</button></div><div class="f" style="margin:8px 0"><input class="in" data-qq value="' + esc(q.q) + '" placeholder="نص السؤال"></div>' +
        q.o.map((o, j) => '<div class="row" style="margin-bottom:6px"><input type="radio" name="a' + i + '" value="' + j + '"' + (Number(q.a) === j ? ' checked' : '') + ' aria-label="الإجابة الصحيحة"><input class="in" style="flex:1" data-qo="' + j + '" value="' + esc(o) + '" placeholder="خيار ' + (j + 1) + '"></div>').join('') +
        '<button type="button" class="btn b-soft b-sm" data-qadd="' + i + '">إضافة خيار</button> <span class="tiny muted">حدد الدائرة أمام الإجابة الصحيحة</span></div>').join('');
      const body = '<div class="grid" style="gap:14px"><div class="fields">' +
        '<div class="f full"><label>عنوان الدرس</label><input name="title" value="' + esc(l.title || '') + '" required></div>' +
        (kind === 'video' ? '<div class="f full"><label>رابط الفيديو</label><input name="url" dir="ltr" value="' + esc(l.url || '') + '" placeholder="https://youtu.be/... أو https://vimeo.com/... أو رابط ملف mp4"><span class="hint">أو ارفع ملف فيديو:</span><input type="file" name="_file" accept="video/mp4,video/webm"></div>' : '') +
        (kind === 'pdf' ? '<div class="f full"><label>ملف PDF</label><input type="file" name="_file" accept="application/pdf"><span class="hint">أو ضع رابطا:</span><input name="url" dir="ltr" value="' + esc(l.url || '') + '" placeholder="https://..."></div>' : '') +
        (kind === 'link' ? '<div class="f full"><label>الرابط</label><input name="url" dir="ltr" value="' + esc(l.url || '') + '" placeholder="https://..."></div>' : '') +
        (kind !== 'quiz' ? '<div class="f full"><label>' + (kind === 'text' ? 'نص الشرح' : 'وصف قصير') + '</label><textarea name="body" style="min-height:' + (kind === 'text' ? 220 : 90) + 'px">' + esc(l.body || '') + '</textarea></div>' : '') +
        '<div class="f"><label>المدة بالدقائق</label><input name="duration_min" type="number" min="0" dir="ltr" value="' + esc(l.duration_min || '') + '"></div>' +
        '<label class="chk" style="align-self:end"><input type="checkbox" name="is_preview"' + (l.is_preview ? ' checked' : '') + '> معاينة مجانية لغير المسجلين</label></div>' +
        (kind === 'quiz' ? '<div id="qz">' + qHtml() + '</div><button type="button" class="btn b-soft" id="qnew">' + A.icon('plus') + 'سؤال جديد</button>' : '') + '</div>';
      const md = A.modal({ title: (isNew ? 'درس جديد: ' : 'تعديل: ') + K.kinds[kind][0], body, wide: kind === 'quiz' || kind === 'text', actions: [{ label: 'إلغاء' }, { label: 'حفظ', cls: 'b-pri', onClick: async (m) => {
        const o = A.form(m.querySelector('.bd'));
        if (!o.title) throw new Error('اكتب عنوان الدرس');
        const fileIn = m.querySelector('input[type=file]');
        if (fileIn && fileIn.files[0]) o.url = await K.upload(fileIn.files[0], code);
        delete o._file;
        if (o.url && !K.safeUrl(o.url)) throw new Error('الرابط يجب أن يبدأ بـ https://');
        const row = { title: o.title, url: o.url || '', body: o.body || '', duration_min: Number(o.duration_min) || null, is_preview: !!o.is_preview };
        let saved;
        if (isNew) saved = await A.db.insert('lessons', Object.assign({ course_code: code, ord: l.ord, kind }, row, kind === 'quiz' ? { body: '[]' } : {}));
        else saved = await A.db.update('lessons', l.id, kind === 'quiz' ? (delete row.body, row) : row);
        if (kind === 'quiz') { readQs(m); const clean = qs.filter((q) => q.q && q.o.filter(Boolean).length >= 2).map((q) => ({ q: q.q, o: q.o.filter((x) => x !== ''), a: Math.min(Number(q.a) || 0, q.o.filter((x) => x !== '').length - 1) })); if (!clean.length) throw new Error('أضف سؤالا واحدا على الأقل بخيارين'); await K.saveQuiz(saved.id, clean); }
        A.toast('تم حفظ الدرس'); render(); if (opts.onChange) opts.onChange();
      } }] });
      const readQs = (m) => { m.querySelectorAll('[data-qi]').forEach((el) => { const i = +el.dataset.qi; qs[i].q = el.querySelector('[data-qq]').value.trim(); qs[i].o = Array.from(el.querySelectorAll('[data-qo]')).map((x) => x.value.trim()); const c = el.querySelector('input[type=radio]:checked'); qs[i].a = c ? +c.value : 0; }); };
      if (kind === 'quiz') {
        const qz = md.el.querySelector('#qz');
        md.el.querySelector('#qnew').onclick = () => { readQs(md.el); qs.push({ q: '', o: ['', ''], a: 0 }); qz.innerHTML = qHtml(); };
        qz.addEventListener('click', (e) => {
          const ad = e.target.closest('[data-qadd]'), dl = e.target.closest('[data-qdel]');
          if (ad) { readQs(md.el); qs[+ad.dataset.qadd].o.push(''); qz.innerHTML = qHtml(); }
          if (dl) { readQs(md.el); qs.splice(+dl.dataset.qdel, 1); if (!qs.length) qs.push({ q: '', o: ['', ''], a: 0 }); qz.innerHTML = qHtml(); }
        });
      }
    };
    await render();
  };
})();
