/* منصة أوان: الفصل المباشر داخل المتصفح
   - فيديو وصوت ومشاركة شاشة بين المشاركين مباشرة (WebRTC) بدون أي برنامج
   - الربط والدردشة والسبورة والاستطلاعات عبر قناة لحظية خاصة في Supabase
   - في المعاينة: الدردشة والسبورة والاستطلاعات تعمل بين نوافذ نفس المتصفح */
(function () {
  'use strict';
  const A = window.Awan, esc = A.esc, $ = (s) => document.querySelector(s);
  const L = (window.AwanLive = {});

  /* ---------- قناة الغرفة ---------- */
  function makeRoom(topic, pid, onReady) {
    const handlers = {}; let presenceCb = () => {}; let state = {};
    const EVENTS = ['sig', 'chat', 'wb', 'cmd', 'poll', 'vote', 'ask'];
    const fire = (ev, p) => (handlers[ev] || []).forEach((f) => { try { f(p); } catch (e) { console.error(e); } });
    if (A.live) {
      const ch = A.sb.channel(topic, { config: { private: true, broadcast: { self: false }, presence: { key: pid } } });
      EVENTS.forEach((ev) => ch.on('broadcast', { event: ev }, (m) => fire(ev, m.payload)));
      ch.on('presence', { event: 'sync' }, () => { const st = ch.presenceState(); const out = {}; for (const k in st) out[k] = st[k][st[k].length - 1]; presenceCb(out); });
      ch.subscribe((s) => { if (s === 'SUBSCRIBED') { ch.track(state); onReady && onReady(); } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') A.toast('تعذر الاتصال بالفصل. تحقق من صلاحيتك أو من الشبكة', true); });
      return { on: (ev, f) => (handlers[ev] = handlers[ev] || []).push(f), emit: (ev, p) => ch.send({ type: 'broadcast', event: ev, payload: p }), presence: (p) => { state = Object.assign(state, p); return ch.track(state); }, onPresence: (f) => { presenceCb = f; }, leave: () => A.sb.removeChannel(ch) };
    }
    /* المعاينة: BroadcastChannel بين نوافذ نفس المتصفح */
    let bc = null; try { bc = new BroadcastChannel('awan-' + topic); } catch (e) {}
    const peers = {}; const me = () => Object.assign({ at: Date.now() }, state);
    const sync = () => { const now = Date.now(); for (const k in peers) if (now - peers[k].at > 9000) delete peers[k]; const o = Object.assign({}, peers); o[pid] = me(); presenceCb(o); };
    if (bc) bc.onmessage = (e) => { const m = e.data || {}; if (m.ev === '_p') { peers[m.pid] = m.p; sync(); } else if (m.ev === '_bye') { delete peers[m.pid]; sync(); } else fire(m.ev, m.p); };
    const beat = () => { if (bc) bc.postMessage({ ev: '_p', pid, p: me() }); sync(); };
    const iv = setInterval(beat, 3000); setTimeout(() => { beat(); onReady && onReady(); }, 50);
    addEventListener('pagehide', () => { if (bc) bc.postMessage({ ev: '_bye', pid }); });
    return { on: (ev, f) => (handlers[ev] = handlers[ev] || []).push(f), emit: (ev, p) => { if (bc) bc.postMessage({ ev, p }); }, presence: (p) => { state = Object.assign(state, p); beat(); }, onPresence: (f) => { presenceCb = f; }, leave: () => { clearInterval(iv); if (bc) { bc.postMessage({ ev: '_bye', pid }); bc.close(); } } };
  }

  /* ---------- مسارات بديلة صامتة حتى يفتح المشارك الكاميرا أو الميكروفون ---------- */
  let dummyV = null, dummyA = null;
  function placeholders() {
    if (!dummyV) { const c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d'); x.fillStyle = '#221E4A'; x.fillRect(0, 0, 320, 180); dummyV = c.captureStream(1).getVideoTracks()[0]; setInterval(() => { x.fillRect(0, 0, 1, 1); }, 1000); }
    if (!dummyA) { try { const ac = new (window.AudioContext || window.webkitAudioContext)(); const d = ac.createMediaStreamDestination(); const o = ac.createOscillator(); const g = ac.createGain(); g.gain.value = 0; o.connect(g); g.connect(d); o.start(); dummyA = d.stream.getAudioTracks()[0]; } catch (e) {} }
    return { v: dummyV, a: dummyA };
  }

  /* بيانات TURN المؤقتة وفق طريقة TURN REST: الاسم = وقت الانتهاء، وكلمة المرور = HMAC-SHA1(السر، الاسم) بترميز Base64 */
  async function turnStatic(cfg) {
    const user = (Math.floor(Date.now() / 1000) + 86400) + ':awan';
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(cfg.secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
    const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(user)));
    let b = ''; sig.forEach((x) => { b += String.fromCharCode(x); });
    return { urls: ['turn:' + cfg.host + ':80', 'turn:' + cfg.host + ':443', 'turn:' + cfg.host + ':443?transport=tcp'], username: user, credential: btoa(b) };
  }
  L.iceServers = async function () {
    const list = (A.cfg.iceServers || [{ urls: 'stun:stun.l.google.com:19302' }]).slice();
    if (A.cfg.turnStatic && window.crypto && crypto.subtle) { try { list.push(await turnStatic(A.cfg.turnStatic)); } catch (e) { console.warn(e); } }
    return list;
  };

  L.start = async function (session, me, course, isHost) {
    const pid = me.id + ':' + Math.random().toString(36).slice(2, 7);
    const S = { session, me, isHost, mic: false, cam: false, screen: false, hand: false, board: false, wbAllow: false, rec: null, peers: new Map(), pres: {}, strokes: [], poll: null, votes: {}, myVote: null, camTrack: null, micTrack: null, scrTrack: null, joined: Date.now(), attId: null, unread: 0, tab: 'chat' };
    const rtcOk = A.live && typeof RTCPeerConnection !== 'undefined';
    S.ice = rtcOk ? await L.iceServers() : [];
    const root = $('#live');
    root.innerHTML = '<section class="stg"><div class="livebar"><b class="fh" style="font-size:18px">' + esc(course.title) + '</b>' + A.badge(A.sessionStatus, session.status) + '<span class="tiny" id="clock" style="opacity:.8"></span><span class="rec hide" id="recB">● تسجيل</span><span class="sp"></span><span class="tiny" style="opacity:.8" id="cnt"></span></div>' +
      '<div class="vids" id="vids"></div><div class="wb hide" id="wb"><canvas id="cv"></canvas><div class="row" style="position:absolute;top:10px;inset-inline-start:10px;gap:6px" id="wbt"></div></div>' +
      '<div class="ctl" id="ctl"></div></section>' +
      '<aside class="pane"><div class="tabs" id="ptabs"><button data-t="chat" class="on">الدردشة <span id="unr"></span></button><button data-t="ppl">المشاركون</button><button data-t="poll">استطلاع</button></div><div class="pb" id="pb"></div><form id="cf"><input class="in" id="ci" placeholder="اكتب رسالة" autocomplete="off" aria-label="رسالة"><button class="btn b-pri ib" aria-label="إرسال">↵</button></form></aside>';
    if (!rtcOk) A.toast(A.live ? 'متصفحك لا يدعم الفيديو المباشر. جرّب Chrome أو Safari الحديث' : 'في المعاينة تعمل الدردشة والسبورة والاستطلاعات. الكاميرا والصوت يعملان بعد التشغيل على نطاق أوان', !A.live ? false : true);

    /* الساعة */
    const tick = () => { const m = Math.floor((Date.now() - S.joined) / 60000); $('#clock').textContent = 'مدة حضورك ' + m + ' دقيقة · ينتهي ' + A.fmtTime(session.ends_at); };
    tick(); setInterval(tick, 30000);

    /* الحضور */
    try { const a = await A.db.insert('attendance', { session_id: session.id, user_id: me.id, joined_at: new Date().toISOString(), minutes: 0 }); S.attId = a && a.id; } catch (e) { console.warn(e); }
    const att = () => { if (S.attId) A.db.update('attendance', S.attId, { left_at: new Date().toISOString(), minutes: Math.round((Date.now() - S.joined) / 60000) }).catch(() => {}); };
    setInterval(att, 60000);

    if (A.live) { const { data } = await A.sb.auth.getSession(); if (data.session) await A.sb.realtime.setAuth(data.session.access_token); }
    const room = makeRoom('live:' + session.id, pid, () => { room.emit('ask', { what: 'state', from: pid }); });
    S.room = room;
    const myPres = () => ({ uid: me.id, name: me.full_name, role: isHost ? 'host' : 'guest', mic: S.mic, cam: S.cam, screen: S.screen, hand: S.hand });
    room.presence(myPres());

    /* ---------- WebRTC ---------- */
    const local = new MediaStream();
    function peer(rp) {
      if (S.peers.has(rp)) return S.peers.get(rp);
      const pc = new RTCPeerConnection({ iceServers: S.ice });
      const p = { pc, polite: pid < rp, making: false, ignore: false, stream: new MediaStream(), chain: Promise.resolve(), pending: [], born: Date.now(), rp };
      S.peers.set(rp, p);
      const ph = placeholders();
      p.aS = pc.addTrack(S.micTrack || ph.a, local); p.vS = pc.addTrack(S.scrTrack || S.camTrack || ph.v, local);
      pc.ontrack = (e) => { if (!p.stream.getTracks().includes(e.track)) p.stream.addTrack(e.track); draw(); };
      pc.onicecandidate = (e) => { if (e.candidate) room.emit('sig', { to: rp, from: pid, candidate: e.candidate.toJSON() }); };
      pc.onnegotiationneeded = async () => { try { p.making = true; await pc.setLocalDescription(); room.emit('sig', { to: rp, from: pid, description: pc.localDescription.toJSON() }); } catch (e) { console.warn(e); } finally { p.making = false; } };
      p.net = 'new';
      pc.oniceconnectionstatechange = () => { const st = pc.iceConnectionState; p.net = st; if (st === 'connected' || st === 'completed') { p.fails = 0; p.okAt = Date.now(); } if (st === 'failed') retry(p); if (st === 'disconnected') { clearTimeout(p.dT); p.dT = setTimeout(() => { if (pc.iceConnectionState === 'disconnected') retry(p); }, 5000); } draw(); };
      /* حارس: أي اتصال لم يكتمل خلال 8 ثوان يُعاد التفاوض عليه، حتى 4 مرات */
      p.watch = setInterval(() => {
        const st = pc.iceConnectionState; if (pc.connectionState === 'closed') return clearInterval(p.watch);
        const since = Date.now() - (p.lastTry || p.born);
        if (!['connected', 'completed'].includes(st)) { if (since > 8000) retry(p); return; }
        /* متصل لكن الصورة لا تصل رغم أن كاميرا المشارك مفتوحة */
        /* متصل لكن الصورة لا تصل رغم أن كاميرا المشارك مفتوحة: نعد الإطارات المفكوكة فعلا */
        const s = S.pres[rp] || {}; const rcv = pc.getReceivers().find((r) => r.track && r.track.kind === 'video'); if (!rcv || !(s.cam || s.screen)) { p.frames = null; return; }
        rcv.getStats().then((st) => { let f = 0; st.forEach((r) => { if (r.type === 'inbound-rtp') f = r.framesDecoded || 0; });
          if (p.frames == null || f > p.frames) { p.frames = f; p.frameAt = Date.now(); return; }
          if (Date.now() - p.frameAt > 6000 && Date.now() - (p.okAt || 0) > 6000 && since > 8000) { p.frameAt = Date.now(); p.fails = Math.max(0, (p.fails || 0) - 1); retry(p); } }).catch(() => {});
      }, 2000);
      return p;
    }
    function retry(p) {
      p.fails = (p.fails || 0) + 1; p.lastTry = Date.now(); if (p.fails > 4) { p.net = 'failed'; draw(); return; }
      p.chain = p.chain.then(async () => { const pc = p.pc;
        /* إذا ضاع الرد على عرضنا نتراجع عنه ثم نعيد التفاوض */
        if (pc.signalingState === 'have-local-offer') { try { await pc.setLocalDescription({ type: 'rollback' }); } catch (e) {} }
        try { pc.restartIce(); } catch (e) {}
        if (pc.signalingState === 'stable' && !p.making) { try { p.making = true; await pc.setLocalDescription(); room.emit('sig', { to: p.rp, from: pid, description: pc.localDescription.toJSON() }); } catch (e) {} finally { p.making = false; } }
      }).catch(() => {});
    }
    function drop(rp) { const p = S.peers.get(rp); if (p) { clearInterval(p.watch); clearTimeout(p.dT); try { p.pc.close(); } catch (e) {} S.peers.delete(rp); } }
    /* رسائل كل مشارك تُعالج بالترتيب، والمرشحات تنتظر حتى يُطبَّق العرض (كانت تضيع على الشبكات البطيئة) */
    async function handleSig(p, m) {
      const pc = p.pc;
      if (m.description) {
        const coll = m.description.type === 'offer' && (p.making || pc.signalingState !== 'stable');
        p.ignore = !p.polite && coll; if (p.ignore) return;
        if (m.description.type === 'answer' && pc.signalingState !== 'have-local-offer') return;
        await pc.setRemoteDescription(m.description);
        const q = p.pending.splice(0); for (const c of q) { try { await pc.addIceCandidate(c); } catch (e) {} }
        if (m.description.type === 'offer') { await pc.setLocalDescription(); room.emit('sig', { to: m.from, from: pid, description: pc.localDescription.toJSON() }); }
      } else if (m.candidate) {
        if (!pc.remoteDescription) { p.pending.push(m.candidate); return; }
        try { await pc.addIceCandidate(m.candidate); } catch (e) { if (!p.ignore) console.warn(e); }
      }
    }
    room.on('sig', (m) => {
      if (!rtcOk || m.to !== pid) return; const p = peer(m.from);
      p.chain = p.chain.then(() => handleSig(p, m)).catch((e) => console.warn(e));
    });
    const swap = (kind, track) => { const ph = placeholders(); S.peers.forEach((p) => { const s = kind === 'audio' ? p.aS : p.vS; if (s) s.replaceTrack(track || (kind === 'audio' ? ph.a : ph.v)).catch(() => {}); }); };

    /* ---------- المشاركون ---------- */
    room.onPresence((st) => {
      S.pres = st;
      if (rtcOk) { Object.keys(st).forEach((k) => { if (k !== pid) peer(k); }); Array.from(S.peers.keys()).forEach((k) => { if (!st[k]) drop(k); }); }
      draw(); if (S.tab === 'ppl') pane();
    });

    /* ---------- الأدوات ---------- */
    async function toggleMic() {
      if (!rtcOk) return A.toast('الصوت يعمل بعد التشغيل الحقيقي على نطاق أوان');
      if (S.mic) { swap('audio', null); if (S.micTrack) S.micTrack.stop(); S.micTrack = null; S.mic = false; }
      else { try { const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); S.micTrack = s.getAudioTracks()[0]; swap('audio', S.micTrack); S.mic = true; } catch (e) { return A.toast('اسمح للمتصفح باستخدام الميكروفون', true); } }
      room.presence(myPres()); ctl(); draw();
    }
    async function toggleCam() {
      if (!rtcOk) return A.toast('الكاميرا تعمل بعد التشغيل الحقيقي على نطاق أوان');
      if (S.cam) { if (!S.screen) swap('video', null); if (S.camTrack) S.camTrack.stop(); S.camTrack = null; S.cam = false; }
      else { try { const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { max: 24 } } }); S.camTrack = s.getVideoTracks()[0]; if (!S.screen) swap('video', S.camTrack); S.cam = true; } catch (e) { return A.toast('اسمح للمتصفح باستخدام الكاميرا', true); } }
      room.presence(myPres()); ctl(); draw();
    }
    async function toggleScreen() {
      if (!rtcOk || !navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) return A.toast('مشاركة الشاشة متاحة من متصفح الكمبيوتر بعد التشغيل الحقيقي');
      if (S.screen) { if (S.scrTrack) S.scrTrack.stop(); return; }
      try {
        const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { max: 15 } }, audio: false });
        S.scrTrack = s.getVideoTracks()[0]; S.screen = true; swap('video', S.scrTrack);
        S.scrTrack.onended = () => { S.screen = false; S.scrTrack = null; swap('video', S.camTrack); room.presence(myPres()); ctl(); draw(); };
        room.presence(myPres()); ctl(); draw();
      } catch (e) { /* ألغى المستخدم */ }
    }
    function toggleHand() { S.hand = !S.hand; room.presence(myPres()); ctl(); if (S.hand) A.toast('رفعت يدك، سيراها المدرب'); }
    function toggleBoard(v, silent) { S.board = v == null ? !S.board : v; $('#wb').classList.toggle('hide', !S.board); $('#vids').classList.toggle('hide', S.board && window.innerWidth > 980 ? false : false); if (S.board) { $('#vids').style.flex = '0 0 150px'; fitCv(); } else $('#vids').style.flex = ''; if (isHost && !silent) room.emit('cmd', { type: 'board', on: S.board }); ctl(); }
    async function toggleRec() {
      if (S.rec) { S.rec.stop(); return; }
      if (!window.MediaRecorder) return A.toast('متصفحك لا يدعم التسجيل', true);
      const tracks = []; const pick = Array.from(S.peers.values()).find((p) => p.stream.getVideoTracks().length);
      const vt = S.scrTrack || S.camTrack || (pick && pick.stream.getVideoTracks()[0]); if (!vt) return A.toast('افتح الكاميرا أو شارك الشاشة أولا ليظهر شيء في التسجيل', true);
      tracks.push(vt);
      try { const ac = new AudioContext(); const dst = ac.createMediaStreamDestination(); const add = (t) => { if (t && t.readyState === 'live') ac.createMediaStreamSource(new MediaStream([t])).connect(dst); }; add(S.micTrack); S.peers.forEach((p) => p.stream.getAudioTracks().forEach(add)); tracks.push(dst.stream.getAudioTracks()[0]); } catch (e) {}
      const chunks = []; const r = new MediaRecorder(new MediaStream(tracks), { mimeType: MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus' : 'video/webm' });
      r.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      r.onstop = () => { S.rec = null; $('#recB').classList.add('hide'); ctl(); const blob = new Blob(chunks, { type: 'video/webm' }); const url = URL.createObjectURL(blob); A.modal({ title: 'تسجيل الجلسة جاهز', body: '<p>الحجم ' + (blob.size / 1048576).toFixed(1) + ' ميجابايت.</p><p style="margin-top:10px"><a class="btn b-ink" download="awan-session.webm" href="' + url + '">تنزيل التسجيل</a></p>' + (blob.size < 50 * 1048576 ? '<p class="small muted" style="margin-top:10px">أو احفظه درسا مسجلا في محتوى الدورة ليشاهده المتدربون.</p>' : '<p class="small muted" style="margin-top:10px">الملف أكبر من 50 ميجابايت. نزّله وارفعه إلى يوتيوب (غير مدرج) ثم أضف رابطه درسا.</p>'), actions: blob.size < 50 * 1048576 ? [{ label: 'إغلاق' }, { label: 'حفظه درسا في الدورة', cls: 'b-pri', onClick: async () => { const f = new File([blob], 'session-' + session.id + '.webm', { type: 'video/webm' }); const url2 = await A.content.upload(f, session.course_code); const ls = await A.content.lessons(session.course_code); await A.db.insert('lessons', { course_code: session.course_code, ord: ls.length + 1, kind: 'video', title: 'تسجيل جلسة ' + A.fmtDate(session.starts_at), url: url2, body: '', duration_min: Math.round((Date.now() - S.recAt) / 60000) }); A.toast('أضيف التسجيل إلى دروس الدورة'); } }] : [{ label: 'إغلاق' }] }); };
      r.start(2000); S.rec = r; S.recAt = Date.now(); $('#recB').classList.remove('hide'); ctl();
    }
    async function leave(end) {
      if (end && !(await A.ask('إنهاء الجلسة للجميع؟', 'إنهاء الجلسة', true))) return;
      att();
      if (end) { room.emit('cmd', { type: 'end' }); await A.db.update('sessions', session.id, { status: 'done' }).catch(() => {}); }
      [S.micTrack, S.camTrack, S.scrTrack].forEach((t) => t && t.stop()); S.peers.forEach((p, k) => drop(k)); room.leave();
      location.href = 'account.html#sessions';
    }
    function ctl() {
      const b = (id, ic, label, cls, title) => '<button data-c="' + id + '" class="' + (cls || '') + '" title="' + esc(title || label) + '" aria-label="' + esc(title || label) + '">' + A.icon(ic) + '<span>' + label + '</span></button>';
      $('#ctl').innerHTML = b('mic', 'mic', S.mic ? 'الميكروفون' : 'الميكروفون مغلق', S.mic ? 'on' : 'off') + b('cam', 'cam', S.cam ? 'الكاميرا' : 'الكاميرا مغلقة', S.cam ? 'on' : 'off') + b('scr', 'screen', S.screen ? 'إيقاف المشاركة' : 'مشاركة الشاشة', S.screen ? 'on' : '') +
        (isHost || S.board ? b('wb', 'board', 'السبورة', S.board ? 'on' : '') : '') + (!isHost ? b('hand', 'hand', S.hand ? 'إنزال اليد' : 'رفع اليد', S.hand ? 'on' : '') : '') +
        (isHost ? b('rec', 'rec', S.rec ? 'إيقاف التسجيل' : 'تسجيل', S.rec ? 'off' : '') + b('muteall', 'mic', 'كتم الجميع') : '') +
        '<button data-c="leave" class="end">' + A.icon('out') + '<span>' + (isHost ? 'مغادرة' : 'خروج') + '</span></button>' + (isHost ? '<button data-c="end" class="end">' + A.icon('x') + '<span>إنهاء للجميع</span></button>' : '');
    }
    $('#ctl').addEventListener('click', (e) => {
      const c = e.target.closest('[data-c]'); if (!c) return;
      ({ mic: toggleMic, cam: toggleCam, scr: toggleScreen, hand: toggleHand, wb: () => toggleBoard(), rec: toggleRec, muteall: () => { room.emit('cmd', { type: 'mute' }); A.toast('طلبت كتم ميكروفونات المتدربين'); }, leave: () => leave(false), end: () => leave(true) })[c.dataset.c]();
    });

    /* ---------- رسم المربعات ---------- */
    function soundBtn() {
      if (document.getElementById('sndOn')) return;
      const b = document.createElement('button'); b.id = 'sndOn'; b.className = 'btn b-pri b-sm'; b.type = 'button'; b.textContent = 'اضغط لتشغيل صوت المشاركين';
      b.style.cssText = 'position:absolute;top:60px;left:50%;transform:translateX(-50%);z-index:5';
      b.onclick = () => { S.soundOff = false; document.querySelectorAll('#vids [data-pid] video').forEach((x) => { if (x.closest('[data-pid]').dataset.pid !== pid) { x.muted = false; x.play().catch(() => {}); } }); b.remove(); };
      const stg = document.querySelector('#live .stg'); (stg || document.body).appendChild(b);
    }
    function draw() {
      const v = $('#vids'); const st = S.pres; const ids = Object.keys(st);
      $('#cnt').textContent = ids.length + ' مشارك';
      const tiles = [];
      const mine = { pid, name: me.full_name + ' (أنت)', mic: S.mic, cam: S.cam || S.screen, screen: S.screen, hand: S.hand, host: isHost, stream: null };
      const ownTrack = S.scrTrack || S.camTrack; if (ownTrack) { if (!S.ownPrev || S.ownPrev.getVideoTracks()[0] !== ownTrack) S.ownPrev = new MediaStream([ownTrack]); mine.stream = S.ownPrev; }
      tiles.push(mine);
      ids.filter((k) => k !== pid).forEach((k) => { const p = S.peers.get(k); const s = st[k] || {}; tiles.push({ pid: k, name: s.name || 'مشارك', mic: s.mic, cam: s.cam || s.screen, screen: s.screen, hand: s.hand, host: s.role === 'host', stream: p ? p.stream : null, net: p ? p.net : 'new' }); });
      tiles.sort((a, b) => (b.screen - a.screen) || (b.host - a.host));
      v.classList.toggle('focus', tiles.some((t) => t.screen) && !S.board); v.classList.toggle('pip', tiles.length === 2 && !S.board); v.classList.toggle('many', tiles.length > 2);
      const keep = new Set();
      tiles.forEach((t, i) => {
        keep.add(t.pid); let el = v.querySelector('[data-pid="' + CSS.escape(t.pid) + '"]');
        if (!el) { el = document.createElement('div'); el.className = 'tile'; el.dataset.pid = t.pid; el.innerHTML = '<video autoplay playsinline></video><div class="av lg"></div><span class="nm"></span><span class="hand hide">✋ يد مرفوعة</span><span class="net hide"></span>'; v.appendChild(el); }
        const vid = el.querySelector('video'); const wantMute = t.pid === pid || !!S.soundOff; if (vid.muted !== wantMute) vid.muted = wantMute;
        if (t.stream && vid.srcObject !== t.stream) vid.srcObject = t.stream;
        if (!t.stream && vid.srcObject) vid.srcObject = null;
        vid.style.display = t.cam && t.stream ? '' : 'none';
        const av = el.querySelector('.av'); av.style.display = t.cam && t.stream ? 'none' : ''; av.textContent = A.initials(t.name);
        el.querySelector('.nm').textContent = (t.host ? 'المدرب · ' : '') + t.name + (t.mic ? '' : ' · صامت');
        el.querySelector('.hand').classList.toggle('hide', !t.hand);
        el.classList.toggle('scr', !!t.screen); el.classList.toggle('me', t.pid === pid); el.classList.toggle('mirror', t.pid === pid && !t.screen); el.style.order = i;
        if (t.pid === pid) { if (t.stream) vid.play().catch(() => {}); }
        else if (t.stream) { /* الصوت البعيد يعمل حتى لو الفيديو مخفي */ if (S.soundOff) vid.muted = true; if (vid.paused) vid.play().catch(() => { vid.muted = true; S.soundOff = true; vid.play().catch(() => {}); soundBtn(); }); }
        const nt = el.querySelector('.net'); const ns = t.pid === pid || !rtcOk ? '' : t.net === 'failed' ? 'تعذر الاتصال المباشر بهذا المشارك' : (t.net === 'new' || t.net === 'checking') ? 'جار الاتصال…' : t.net === 'disconnected' ? 'انقطع الاتصال، جار الإعادة…' : '';
        nt.textContent = ns; nt.classList.toggle('hide', !ns);
      });
      v.querySelectorAll('[data-pid]').forEach((el) => { if (!keep.has(el.dataset.pid)) el.remove(); });
    }

    /* ---------- السبورة ---------- */
    const cv = $('#cv'), cx = cv.getContext('2d'); let pen = { c: '#484393', w: 3 }, curS = null;
    function fitCv() { const r = cv.getBoundingClientRect(); if (!r.width) return; cv.width = r.width * devicePixelRatio; cv.height = r.height * devicePixelRatio; redraw(); }
    function stroke(s) { cx.strokeStyle = s.c; cx.lineWidth = s.w * devicePixelRatio * (s.c === '#ffffff' ? 6 : 1); cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.beginPath(); s.p.forEach((q, i) => { const x = q[0] * cv.width, y = q[1] * cv.height; i ? cx.lineTo(x, y) : cx.moveTo(x, y); }); cx.stroke(); }
    function redraw() { cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); S.strokes.forEach(stroke); }
    const canDraw = () => isHost || S.wbAllow;
    $('#wbt').innerHTML = ['#484393', '#28857A', '#C2414B', '#14112F'].map((c) => '<button class="btn ib" style="background:' + c + '" data-pen="' + c + '" aria-label="لون"></button>').join('') + '<button class="btn b-soft ib" data-pen="#ffffff" title="ممحاة" aria-label="ممحاة">⌫</button>' + (isHost ? '<button class="btn b-soft b-sm" data-wb="clear">مسح السبورة</button><button class="btn b-soft b-sm" data-wb="allow">السماح للمتدربين بالكتابة</button>' : '');
    $('#wbt').addEventListener('click', (e) => {
      const p = e.target.closest('[data-pen]'); if (p) pen.c = p.dataset.pen;
      const w = e.target.closest('[data-wb]'); if (!w) return;
      if (w.dataset.wb === 'clear') { S.strokes = []; redraw(); room.emit('wb', { clear: true }); }
      if (w.dataset.wb === 'allow') { S.wbAllow = !S.wbAllow; w.textContent = S.wbAllow ? 'إيقاف كتابة المتدربين' : 'السماح للمتدربين بالكتابة'; room.emit('cmd', { type: 'wbAllow', on: S.wbAllow }); }
    });
    const pt = (e) => { const r = cv.getBoundingClientRect(); return [+((e.clientX - r.left) / r.width).toFixed(4), +((e.clientY - r.top) / r.height).toFixed(4)]; };
    cv.addEventListener('pointerdown', (e) => { if (!canDraw()) return; cv.setPointerCapture(e.pointerId); curS = { c: pen.c, w: pen.w, p: [pt(e)] }; });
    cv.addEventListener('pointermove', (e) => { if (!curS) return; curS.p.push(pt(e)); stroke({ c: curS.c, w: curS.w, p: curS.p.slice(-2) }); });
    cv.addEventListener('pointerup', () => { if (!curS) return; if (curS.p.length > 1) { S.strokes.push(curS); if (S.strokes.length > 600) S.strokes.shift(); room.emit('wb', { s: curS }); } curS = null; });
    addEventListener('resize', () => { if (S.board) fitCv(); });
    room.on('wb', (m) => { if (m.clear) { S.strokes = []; redraw(); } else if (m.s) { S.strokes.push(m.s); stroke(m.s); } else if (m.all && m.to === pid) { S.strokes = m.all; redraw(); } });

    /* ---------- أوامر المدرب ---------- */
    room.on('cmd', (m) => {
      if (m.type === 'mute' && !isHost && S.mic) { toggleMic(); A.toast('كتم المدرب الميكروفونات'); }
      if (m.type === 'end' && !isHost) { A.toast('أنهى المدرب الجلسة'); setTimeout(() => leave(false), 1500); }
      if (m.type === 'board' && !isHost) toggleBoard(m.on, true);
      if (m.type === 'wbAllow') { S.wbAllow = m.on; if (!isHost) A.toast(m.on ? 'يمكنك الكتابة على السبورة الآن' : 'أوقف المدرب الكتابة على السبورة'); }
      if (m.type === 'lower' && m.to === pid) { S.hand = false; room.presence(myPres()); ctl(); }
    });
    room.on('ask', (m) => { if (isHost && m.what === 'state') { room.emit('cmd', { type: 'board', on: S.board }); if (S.wbAllow) room.emit('cmd', { type: 'wbAllow', on: true }); if (S.strokes.length) room.emit('wb', { all: S.strokes.slice(-300), to: m.from }); if (S.poll) room.emit('poll', S.poll); } });

    /* ---------- الدردشة والمشاركون والاستطلاع ---------- */
    let msgs = [];
    try { msgs = (await A.db.list('class_messages', { eq: { session_id: session.id }, order: ['created_at', 'desc'], limit: 100 })).reverse(); } catch (e) {}
    function pane() {
      const pb = $('#pb'); $('#cf').classList.toggle('hide', S.tab !== 'chat');
      if (S.tab === 'chat') {
        pb.innerHTML = msgs.length ? msgs.map((m) => '<div class="msg' + (m.user_id === me.id ? ' mine' : '') + '"><b></b> <span class="tiny muted"></span><p></p></div>').join('') : '<div class="empty small">ابدأ الحديث. الرسائل تظهر لكل المشاركين.</div>';
        pb.querySelectorAll('.msg').forEach((el, i) => { el.querySelector('b').textContent = msgs[i].name; el.querySelector('span').textContent = A.fmtTime(msgs[i].created_at); el.querySelector('p').textContent = msgs[i].body; });
        pb.scrollTop = pb.scrollHeight; S.unread = 0; $('#unr').textContent = '';
      } else if (S.tab === 'ppl') {
        const st = S.pres; pb.innerHTML = Object.keys(st).map((k) => { const s = st[k]; return '<div class="ppl"><span class="av">' + esc(A.initials(s.name)) + '</span><div style="flex:1"><b class="fh small" style="color:var(--ink)">' + esc(s.name) + (k === pid ? ' (أنت)' : '') + '</b><div class="tiny muted">' + (s.role === 'host' ? 'المدرب' : 'متدرب') + (s.mic ? ' · يتكلم' : '') + (s.cam ? ' · كاميرا' : '') + '</div></div>' + (s.hand ? '<span class="badge bg-a">✋</span>' + (isHost ? '<button class="btn b-soft b-sm" data-lower="' + esc(k) + '">إنزال</button>' : '') : '') + '</div>'; }).join('');
        pb.querySelectorAll('[data-lower]').forEach((b) => b.onclick = () => room.emit('cmd', { type: 'lower', to: b.dataset.lower }));
      } else {
        const p = S.poll;
        if (!p) pb.innerHTML = isHost ? '<form id="pf" class="grid" style="gap:10px"><div class="f"><label>سؤال سريع للمتدربين</label><input name="q" required></div><div class="f"><label>الخيارات (خيار في كل سطر)</label><textarea name="o" required>نعم\nلا</textarea></div><button class="btn b-pri">إطلاق الاستطلاع</button></form>' : '<div class="empty small">لا يوجد استطلاع الآن.</div>';
        else {
          const tot = Object.values(S.votes).length || 0; const cnt = p.o.map((_, i) => Object.values(S.votes).filter((v) => v === i).length);
          pb.innerHTML = '<b class="fh" style="color:var(--ink);display:block;margin-bottom:10px"></b>' + p.o.map((o, i) => '<button class="btn b-line" style="width:100%;justify-content:space-between;margin-bottom:8px' + (S.myVote === i ? ';border-color:var(--teal)' : '') + '" data-v="' + i + '"' + (S.myVote != null && !isHost ? ' disabled' : '') + '><span></span>' + (isHost || S.myVote != null ? '<b>' + (tot ? Math.round((cnt[i] * 100) / tot) : 0) + '%</b>' : '') + '</button>').join('') + '<p class="tiny muted">' + tot + ' صوت</p>' + (isHost ? '<button class="btn b-red b-sm" id="pclose" style="margin-top:10px">إغلاق الاستطلاع</button>' : '');
          pb.querySelector('b').textContent = p.q; pb.querySelectorAll('[data-v] span').forEach((s, i) => { s.textContent = p.o[i]; });
          pb.querySelectorAll('[data-v]').forEach((b) => b.onclick = () => { if (isHost || S.myVote != null) return; S.myVote = +b.dataset.v; S.votes[pid] = S.myVote; room.emit('vote', { pid, v: S.myVote, id: p.id }); pane(); });
          const pc = pb.querySelector('#pclose'); if (pc) pc.onclick = () => { S.poll = null; S.votes = {}; room.emit('poll', { closed: true }); pane(); };
        }
        const pf = pb.querySelector('#pf'); if (pf) pf.onsubmit = (e) => { e.preventDefault(); const o = A.form(pf); const opts = o.o.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 6); if (opts.length < 2) return A.toast('اكتب خيارين على الأقل', true); S.poll = { id: A.uid(), q: o.q, o: opts }; S.votes = {}; room.emit('poll', S.poll); pane(); };
      }
    }
    $('#ptabs').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; S.tab = b.dataset.t; document.querySelectorAll('#ptabs button').forEach((x) => x.classList.toggle('on', x === b)); pane(); });
    room.on('chat', (m) => { msgs.push(m); if (S.tab === 'chat') pane(); else { S.unread++; $('#unr').textContent = '(' + S.unread + ')'; } });
    room.on('poll', (p) => { if (p.closed) { S.poll = null; S.votes = {}; S.myVote = null; } else { if (!S.poll || S.poll.id !== p.id) { S.myVote = null; S.votes = {}; } S.poll = p; if (!isHost) { A.toast('استطلاع جديد من المدرب'); S.tab = 'poll'; document.querySelectorAll('#ptabs button').forEach((x) => x.classList.toggle('on', x.dataset.t === 'poll')); } } pane(); });
    room.on('vote', (v) => { if (S.poll && v.id === S.poll.id) { S.votes[v.pid] = v.v; if (S.tab === 'poll') pane(); } });
    $('#cf').onsubmit = async (e) => {
      e.preventDefault(); const t = $('#ci').value.trim(); if (!t) return; $('#ci').value = '';
      const m = { id: A.uid(), session_id: session.id, user_id: me.id, name: me.full_name, body: t.slice(0, 1000), created_at: new Date().toISOString() };
      msgs.push(m); pane(); room.emit('chat', m);
      try { if (A.live) await A.db.insertQuiet('class_messages', m); else await A.db.insert('class_messages', m); } catch (er) { console.warn(er); }
    };

    if (isHost && session.status !== 'live') { A.db.update('sessions', session.id, { status: 'live' }).catch(() => {}); }
    ctl(); draw(); pane();
    addEventListener('pagehide', () => { att(); });
  };
})();
