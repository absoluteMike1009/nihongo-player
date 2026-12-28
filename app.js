/* 播放頁：影片說明和逐字稿都放在網址 # 後面，由學習器產生，不會送到伺服器。
   資料 {m:{vid,zt,ch,lv}, L:[[秒,中文,[[標音,單字編號或 -1],…]],…], V:[[單字,讀音,中文,級數],…]} */
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const rb = t => t.map(x => typeof x === 'string' ? esc(x) : `<ruby>${esc(x[0])}<rt>${esc(x[1])}</rt></ruby>`).join('');
const mmss = s => `${s / 60 | 0}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
let data, player, on = -1, loop = false, rate = 1, touched = 0, timer;

async function decode(hash) {
  const b = atob(hash.replace(/-/g, '+').replace(/_/g, '/')), a = Uint8Array.from(b, c => c.charCodeAt(0));
  const d = JSON.parse(await new Response(new Blob([a]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
  if (!/^[\w-]{11}$/.test(d.m.vid) || !Array.isArray(d.L) || !Array.isArray(d.V)) throw Error('format');
  return d;
}
function empty(msg = '') { $('#app').hidden = true; $('#empty').hidden = false; $('#bad').textContent = msg; }
async function boot() {
  const h = location.hash.slice(1); clearInterval(timer);
  if (!h) return empty();
  try { data = await decode(h); } catch { return empty('這個連結不完整，沒辦法讀出逐字稿。'); }
  $('#empty').hidden = true; $('#app').hidden = false; on = -1;
  document.title = $('#title').textContent = data.m.zt;
  $('#info').textContent = `${String(data.m.lv).replace('-', '–')}・${data.m.ch}`;
  $('#lines').innerHTML = data.L.map(([s, z, k]) => `<li><button class="ts" aria-label="從 ${mmss(s)} 播放">${mmss(s)}</button><div><p class="jp" lang="ja">${k.map(([t, w]) => w < 0 ? rb(t) : `<span class="w" role="button" tabindex="0" data-w="${+w}">${rb(t)}</span>`).join('')}</p><p class="zh">${esc(z)}</p></div></li>`).join('');
  if (window.YT?.Player) make(); else if (!$('#ytapi')) {
    const s = document.createElement('script'); s.id = 'ytapi'; s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => fail('YouTube 播放器載入失敗，請檢查網路後重新整理。'); document.head.append(s);
  }
}
window.onYouTubeIframeAPIReady = () => make();
function fail(t) { $('#err').hidden = false; $('#err').innerHTML = `${esc(t)} <a href="https://www.youtube.com/watch?v=${esc(data.m.vid)}">到 YouTube 看</a>`; }
function make() {
  if (player) { player.cueVideoById(data.m.vid); timer = setInterval(tick, 200); return; }
  player = new YT.Player('yt', {
    width: '100%', height: '100%', videoId: data.m.vid, playerVars: { playsinline: 1, rel: 0, origin: location.origin },
    events: { onReady: () => { clearInterval(timer); timer = setInterval(tick, 200); }, onError: e => fail(e.data === 101 || e.data === 150 ? '這部影片的頻道不允許在其他網頁播放。' : '這部影片目前無法播放。') }
  });
}
const time = () => player?.getCurrentTime?.() || 0;
function seek(i, play = true) { if (!player?.seekTo || !data.L[i]) return; touched = 0; player.seekTo(data.L[i][0], true); if (play) player.playVideo(); mark(i); }
function mark(i) {
  if (i === on) return; const L = $('#lines').children; L[on]?.classList.remove('on'); on = i; const li = L[i]; if (!li) return;
  li.classList.add('on');
  // 使用者自己捲動後 6 秒內不搶畫面
  if (Date.now() - touched > 6000) li.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
}
function tick() {
  const t = time() + .15; if (t < .3 && on < 0) return;
  if (loop && on >= 0) { const end = data.L[on + 1]?.[0] ?? Infinity; if (t >= end && t < end + 2) { player.seekTo(data.L[on][0], true); return; } }
  let i = -1; while (i + 1 < data.L.length && data.L[i + 1][0] <= t) i++;
  mark(i);
}
for (const e of ['wheel', 'touchmove']) addEventListener(e, () => { touched = Date.now(); }, { passive: true });
$('#prev').onclick = () => seek(Math.max(0, on - 1)); $('#next').onclick = () => seek(Math.min(data.L.length - 1, on + 1)); $('#again').onclick = () => seek(Math.max(0, on));
const press = (b, v) => b.setAttribute('aria-pressed', v);
$('#loop').onclick = e => { loop = !loop; press(e.currentTarget, loop); };
$('#rate').onclick = e => { rate = { 1: .75, .75: .5, .5: 1 }[rate]; player?.setPlaybackRate?.(rate); e.currentTarget.textContent = `速度 ${rate}×`; };
$('#kana').onclick = e => press(e.currentTarget, !document.body.classList.toggle('nk'));
$('#zh').onclick = e => press(e.currentTarget, !document.body.classList.toggle('nz'));
const close = () => { $('#sheet').hidden = true; document.querySelectorAll('.w.sel').forEach(x => x.classList.remove('sel')); };
function open(el) {
  close(); el.classList.add('sel'); const [w, r, z, l] = data.V[el.dataset.w]; player?.pauseVideo?.();
  $('#sheet').innerHTML = `<div><b lang="ja">${esc(w)}</b> ${r !== w ? `<span lang="ja">${esc(r)}</span>` : ''} ${l ? `<span class="lv">${esc(l)}</span>` : ''}<p>${esc(z)}</p></div><button id="play">繼續播放</button>`;
  $('#sheet').hidden = false; $('#play').onclick = () => { close(); player?.playVideo?.(); };
}
document.addEventListener('click', e => {
  const w = e.target.closest('.w'), t = e.target.closest('.ts');
  if (w) open(w); else if (!e.target.closest('#sheet')) close();
  if (t) seek([...$('#lines').children].indexOf(t.closest('li')));
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); else if (e.target.matches?.('.w') && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(e.target); } });
$('#go').onclick = () => { const v = $('#paste').value.trim(); const h = v.slice(v.indexOf('#') + 1); if ('#' + h === location.hash) boot(); else location.hash = h; };
addEventListener('hashchange', boot);
boot();
