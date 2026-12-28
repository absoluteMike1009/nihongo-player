/* 進度：先存在本機，再同步到使用者自己的私人資料庫 (data/users/<id>/)。
   單元文件 {s:{步驟:分數}, c:{單字:[盒子,到期日,最後複習毫秒]}}；meta 文件 {d:{日期:練習數}, cur:單元}；
   課本問題 note-<時間> {t,bk,ls,q,x,k,a,z:[{q,o,w}],box,due,up,del}；
   每日影片 video-<日期> {t,vid,title,zt,ch,lv,sec,pub,sum,done,up, c:{單字卡}}，逐字稿在 lists/videos 同名文件 {j:JSON} */
const Store = (() => {
  const KEY = 'nihongo-v1';
  let st = { u: {}, n: {}, meta: { d: {}, cur: null, curAt: 0 } }, col = null, vcol = null, onChange = () => {};
  const pend = {}, busy = {};
  let status = 'loading';
  try { const x = JSON.parse(localStorage.getItem(KEY)); if (x?.u && x.meta) st = x; } catch {}
  st.n ??= {}; st.v ??= {};
  let isReady; const ready = new Promise(r => { isReady = r; });
  const saveLocal = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
  const unit = id => (st.u[id] ??= { s: {}, c: {} });

  function mergeInto(a, b) {               // 遠端 b 併入本機 a
    for (const k in b.s || {}) a.s[k] = Math.max(a.s[k] || 0, b.s[k]);
    for (const w in b.c || {}) if (!a.c[w] || a.c[w][2] < b.c[w][2]) a.c[w] = [...b.c[w]];
  }
  const deep = (t, p) => { for (const k in p) t[k] && typeof p[k] === 'object' && !Array.isArray(p[k]) ? deep(t[k], p[k]) : (t[k] = p[k]); return t; };

  function queue(doc, patch) {
    pend[doc] = deep(pend[doc] || {}, patch);
    saveLocal();
    if (col) flush(doc);
  }
  async function flush(doc) {
    if (busy[doc]) return;
    busy[doc] = true;
    let fails = 0;
    await new Promise(r => setTimeout(r, 500));
    while (pend[doc] && fails < 3) {
      const p = pend[doc]; delete pend[doc];
      try {
        const ref = col.doc(doc);
        try { await ref.update(p); }
        catch (e) {
          if (e.code !== 'invalid_argument') throw e;
          const snap = await ref.get();    // 文件還不存在才整份建立
          if (snap.exists) throw e;
          await ref.set(p);
        }
        if (status !== 'synced') { status = 'synced'; onChange(); }
      } catch (e) {
        pend[doc] = deep(p, pend[doc] || {});
        fails++;
        await new Promise(r => setTimeout(r, 1500 * fails));
      }
    }
    busy[doc] = false;
    if (fails >= 3) { status = 'local'; onChange(); }
  }
  async function connect() {
    try {
      const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
      const id = db && user && await user.id();
      if (!id) { status = 'local'; isReady(); onChange(); return; }
      const c = db.collection('data/users/' + id);
      const snap = await c.get();
      if (snap.metadata.fromCache) throw 0;
      const seen = {};
      for (const d of snap.docs) {
        seen[d.id] = d.data();
        if (d.id === 'meta') {
          const m = d.data();
          for (const k in m.d || {}) st.meta.d[k] = Math.max(st.meta.d[k] || 0, m.d[k]);
          if ((m.curAt || 0) > (st.meta.curAt || 0)) { st.meta.cur = m.cur; st.meta.curAt = m.curAt; }
          if ((m.vlvAt || 0) > (st.meta.vlvAt || 0)) { st.meta.vlv = m.vlv; st.meta.vlvAt = m.vlvAt; }
        } else if (d.id.startsWith('note-')) {
          if (!st.n[d.id] || (st.n[d.id].up || 0) < (d.data().up || 0)) st.n[d.id] = structuredClone(d.data());
        } else if (d.id.startsWith('video-')) {
          const { c: cards, ...v } = d.data(), old = st.v[d.id];
          st.v[d.id] = old && (old.up || 0) > (v.up || 0) ? { ...structuredClone(v), done: old.done, up: old.up } : structuredClone(v);
          if (cards) mergeInto(unit(d.id), { c: cards });
        } else mergeInto(unit(d.id), d.data());
      }
      for (const k in st.v) if (!seen[k]) { delete st.v[k]; delete st.u[k]; }
      col = c; vcol = db.collection('data/users/' + id + '/lists/videos'); status = 'synced';
      const same = (a, b) => Object.keys(a).every(k => JSON.stringify(a[k]) === JSON.stringify(b?.[k]));
      for (const id in st.u) {
        const a = st.u[id], b = seen[id] || {};
        if ((Object.keys(a.s).length || Object.keys(a.c).length) && !(same(a.s, b.s) && same(a.c, b.c))) queue(id, structuredClone(a));
      }
      for (const id in st.n) if ((st.n[id].up || 0) > (seen[id]?.up || 0)) queue(id, structuredClone(st.n[id]));
      for (const id in st.v) if ((st.v[id].up || 0) > (seen[id]?.up || 0)) queue(id, { done: st.v[id].done, up: st.v[id].up });
      if (!same(st.meta.d, seen.meta?.d) || (st.meta.cur && st.meta.cur !== seen.meta?.cur) || (st.meta.vlv && st.meta.vlv !== seen.meta?.vlv)) queue('meta', structuredClone(st.meta));
      for (const d in pend) flush(d);
      saveLocal();
    } catch { status = 'local'; }
    isReady(); onChange();
  }
  const day = (t = new Date()) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  const dayNo = (t = new Date()) => Math.round(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 864e5);
  const GAP = [0, 1, 3, 7, 14, 30, 60];

  return {
    connect, day, dayNo, get status() { return status; }, set onChange(f) { onChange = f; },
    steps: id => st.u[id]?.s || {},
    cards: id => st.u[id]?.c || {},
    log: () => st.meta.d, get cur() { return st.meta.cur; },
    setCur(id) { if (st.meta.cur === id) return; st.meta.cur = id; st.meta.curAt = Date.now(); queue('meta', { cur: id, curAt: st.meta.curAt }); },
    tick(n = 1) { const k = day(); st.meta.d[k] = (st.meta.d[k] || 0) + n; queue('meta', { d: { [k]: st.meta.d[k] } }); },
    done(id, step, score = 100) {
      const s = unit(id).s; if ((s[step] || 0) >= score) return;
      s[step] = score; queue(id, { s: { [step]: score } });
    },
    addCards(id, words) {
      const c = unit(id).c, p = {};
      for (const w of words) if (!c[w]) p[w] = c[w] = [1, dayNo() + 1, Date.now()];
      if (Object.keys(p).length) queue(id, { c: p });
    },
    grade(id, w, g) {                       // g: 0 忘了, 1 有點難, 2 記得
      const c = unit(id).c, b = c[w]?.[0] || 0;
      const nb = g === 0 ? 0 : g === 1 ? Math.max(1, b) : Math.min(6, b + 1);
      c[w] = [nb, dayNo() + (g === 1 ? Math.ceil(GAP[nb] / 2) : GAP[nb]), Date.now()];
      queue(id, { c: { [w]: c[w] } });
    },
    ready,
    videos: () => Object.entries(st.v).map(([id, v]) => ({ id, ...v })).sort((a, b) => b.id < a.id ? -1 : 1),
    videoMeta: id => st.v[id] ? { id, ...st.v[id] } : null,
    async video(id) { if (!vcol) throw Error('offline'); const s = await vcol.doc(id).get(); if (!s.exists) throw Error('missing'); return JSON.parse(s.data().j); },
    finishVideo(id, yes) { const p = { done: yes ? 1 : 0, up: Date.now() }; Object.assign(st.v[id], p); queue(id, p); },
    get vlv() { return st.meta.vlv || 'N4-N3'; },
    set vlv(v) { st.meta.vlv = v; st.meta.vlvAt = Date.now(); queue('meta', { vlv: v, vlvAt: st.meta.vlvAt }); },
    due() { const t = dayNo(), r = []; for (const u in st.u) for (const w in st.u[u].c) if (st.u[u].c[w][1] <= t) r.push([u, w]); return r; },
    notes: () => Object.entries(st.n).filter(([, n]) => !n.del).map(([id, n]) => ({ id, ...n })).sort((a, b) => b.t - a.t),
    note: id => st.n[id] && !st.n[id].del ? { id, ...st.n[id] } : null,
    saveNote(id, patch) { patch = { ...patch, up: Date.now() }; Object.assign(st.n[id] ??= {}, patch); queue(id, structuredClone(patch)); },
    addNote(v) { const t = Date.now(), id = 'note-' + t; this.saveNote(id, { t, x: '', k: '', a: '', z: [], box: 1, due: dayNo() + 1, ...v }); return id; },
    dropNote(id) { this.saveNote(id, { del: 1, q: '', x: '', k: '', a: '', z: [] }); },
    gradeNote(id, g) { const b = st.n[id].box || 0, nb = g === 0 ? 0 : g === 1 ? Math.max(1, b) : Math.min(6, b + 1); this.saveNote(id, { box: nb, due: dayNo() + (g === 1 ? Math.ceil(GAP[nb] / 2) : GAP[nb]) }); },
    dueNotes() { const t = dayNo(); return this.notes().filter(n => n.a && n.due <= t); },
    total() { let n = 0; for (const u in st.u) n += Object.keys(st.u[u].c).length; return n; },
    streak() { const t = new Date(); let n = 0; if (!st.meta.d[day(t)]) t.setDate(t.getDate() - 1); while (st.meta.d[day(t)]) { n++; t.setDate(t.getDate() - 1); } return n; }
  };
})();
