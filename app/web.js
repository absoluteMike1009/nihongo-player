/* 自己的網站（GitHub Pages）版本：把私人儲存庫當成資料庫，提供和 claude.use('db') 相同的介面。
   儲存庫 nihongo-data：progress.json（網頁寫）、videos.json 與 answers.json（每天的排程寫）、videos/<id>.json（逐字稿）。
   鑰匙只存在這台裝置的瀏覽器。 */
const Web = (() => {
  const REPO = 'https://api.github.com/repos/absoluteMike1009/nihongo-data/contents/', KEY = 'nihongo-key';
  const m = location.hash.match(/^#key-(\w+)$/);            // 從另一台裝置帶過來的連線連結
  try { if (m) { localStorage.setItem(KEY, m[1]); history.replaceState(null, '', location.pathname + '#today'); } } catch {}
  const key = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  const enc = o => { const b = new TextEncoder().encode(JSON.stringify(o)); let s = ''; for (const c of b) s += String.fromCharCode(c); return btoa(s); };
  const dec = s => JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0))));
  const call = (path, opt = {}, k = key()) => fetch(REPO + path, { cache: 'no-store', ...opt, headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + k } });
  async function read(path) {
    const r = await call(path); if (r.status === 404) return { data: null, sha: null };
    if (!r.ok) throw Object.assign(Error('github ' + r.status), { status: r.status });
    const j = await r.json(); return { data: dec(j.content), sha: j.sha };
  }
  const deep = (t, p) => { for (const k in p) t[k] && typeof p[k] === 'object' && !Array.isArray(p[k]) ? deep(t[k], p[k]) : (t[k] = p[k]); return t; };
  let queue = {}, waiting = [], timer = 0, busy = false;
  async function write() {                                  // 幾秒內的變更合成一次寫入
    timer = 0; if (busy) return; busy = true;
    const q = queue, w = waiting; queue = {}; waiting = [];
    try {
      for (let n = 0; ; n++) {
        const { data, sha } = await read('progress.json');
        const r = await call('progress.json', { method: 'PUT', body: JSON.stringify({ message: '更新學習進度', content: enc(deep(data || {}, q)), ...(sha ? { sha } : {}) }) });
        if (r.ok) break; if ((r.status !== 409 && r.status !== 422) || n >= 3) throw Error('github ' + r.status);
      }
      w.forEach(x => x[0]());
    } catch (e) { w.forEach(x => x[1](e)); }
    busy = false; if (waiting.length && !timer) timer = setTimeout(write, 4000);
  }
  const update = (id, p) => new Promise((ok, no) => { deep(queue, { [id]: structuredClone(p) }); waiting.push([ok, no]); if (!timer && !busy) timer = setTimeout(write, 4000); });
  const snap = d => ({ exists: !!d, data: () => d });
  const main = {
    async get() {
      const [p, v, a] = await Promise.all(['progress.json', 'videos.json', 'answers.json'].map(read)), all = p.data || {};
      for (const id in v.data || {}) all[id] = { ...v.data[id], ...all[id] };
      for (const id in a.data || {}) {                       // 解答併進問題；複習進度以網頁寫的為準
        const o = all[id] || {}, x = a.data[id];
        if (!o.a && !o.del && (o.q || x.q)) all[id] = { ...o, ...x, ...(o.box == null ? {} : { box: o.box, due: o.due }), up: Math.max(o.up || 0, x.up || 0) };
      }
      return { metadata: { fromCache: false }, docs: Object.keys(all).map(id => ({ id, data: () => structuredClone(all[id]) })) };
    },
    doc: id => ({ update: p => update(id, p), set: p => update(id, p), get: async () => snap((await read('progress.json')).data?.[id]) })
  };
  const videos = { doc: id => ({ get: async () => snap((await read(`videos/${id}.json`)).data) }) };
  window.claude = { use: async n => !key() ? null : n === 'db' ? { collection: c => c.endsWith('/lists/videos') ? videos : main } : n === 'user' ? { id: async () => 'me' } : null };
  return {
    key, forget() { localStorage.removeItem(KEY); },
    async connect(k) { const r = await call('', {}, k); if (r.status === 401) throw Error('這把鑰匙無效或過期了。'); if (r.status === 404 || r.status === 403) throw Error('這把鑰匙不能讀取 nihongo-data，請檢查儲存庫有沒有選對。'); if (!r.ok) throw Error('GitHub 暫時沒有回應。'); localStorage.setItem(KEY, k); }
  };
})();
