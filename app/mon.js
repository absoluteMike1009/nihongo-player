/* 原創幾何角色：每個練習一隻。還沒做是睡著的，做完就醒來。
   mon(名字, 樣式) 回傳 SVG 字串；眼睛用 CSS 變數 --ex/--ey 看向游標或手指。 */
const mon = (() => {
  const c = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`, e = (x, y, a, b) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}"/>`;
  const box = (x, y, w, h, r) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
  const star = (n, R, r, a0 = -90) => [...Array(n * 2)].map((_, i) => { const a = (a0 + i * 180 / n) * Math.PI / 180, q = i % 2 ? r : R; return (50 + q * Math.cos(a)).toFixed(1) + ' ' + (50 + q * Math.sin(a)).toFixed(1); }).join('L');
  const ring = (n, d, r, a0 = -90) => [...Array(n)].map((_, i) => { const a = (a0 + i * 360 / n) * Math.PI / 180; return c((50 + d * Math.cos(a)).toFixed(1), (50 + d * Math.sin(a)).toFixed(1), r); }).join('');
  // [身體, 左眼 x, 右眼 x, 眼睛 y, 眼睛大小]
  const M = {
    words: [box(16, 5, 68, 36, 18) + box(8, 32, 84, 38, 19) + box(20, 61, 60, 34, 17), 36, 64, 50, 11],                                   // 疊疊
    grammar: [ring(6, 27, 20) + c(50, 50, 26), 39, 61, 47, 11.5],                                                                         // 花花
    listen: ['<path d="M30 6C70 0 95 26 94 56C93 82 72 97 50 96C36 95 34 82 43 75C53 67 51 60 38 61C14 62 5 46 7 30C9 16 17 8 30 6Z"/>', 33, 58, 34, 11.5], // 耳耳
    speak: [`<path d="M${star(9, 46, 32)}Z" stroke-width="8"/>`, 39, 61, 48, 11.5],                                                        // 刺刺
    read: ['<path d="M50 5C78 5 92 26 92 52V84C92 97 78 97 76 86C73 96 60 96 58 86C55 96 45 96 42 86C40 96 27 96 24 86C22 97 8 97 8 84V52C8 26 22 5 50 5Z"/>', 37, 63, 42, 12], // 簾簾
    write: ['<path d="M50 3C56 30 70 44 97 50C70 56 56 70 50 97C44 70 30 56 3 50C30 44 44 30 50 3Z" stroke-width="9"/>', 41, 60, 49, 9.5],  // 亮亮
    track: [e(50, 50, 44, 42), 37, 63, 46, 12.5]
  };
  const spark = (x, y, r, k) => `<path class="sp ${k}" d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}Z"/>`;
  const f = (k, cls = '') => {
    const [body, l, r, y, s] = M[k], eye = x => `<ellipse class="wh" cx="${x}" cy="${y}" rx="${s}" ry="${s * 1.22}"/><ellipse class="pu" cx="${x}" cy="${y + 1}" rx="${s * .56}" ry="${s * .74}"/>`, lid = x => `<path class="lid" d="M${x - s * .8} ${y}Q${x} ${y + s * .9} ${x + s * .8} ${y}"/>`;
    return `<svg class="mon m-${k} ${cls}" viewBox="0 0 100 100" aria-hidden="true"><g class="bd">${body}</g><g class="o">${eye(l)}${eye(r)}</g><g class="z">${lid(l)}${lid(r)}</g></svg>`;
  };
  f.names = ['words', 'grammar', 'listen', 'speak', 'read', 'write'];
  f.sky = () => `<svg class="sky" viewBox="0 0 400 120" preserveAspectRatio="xMaxYMin slice" aria-hidden="true">${spark(150, 18, 6, 'b')}${spark(232, 40, 10, 'a')}${spark(378, 22, 8, 'c')}<circle class="sp a" cx="312" cy="14" r="2.5"/></svg>`;
  // 一排角色（完成、空白頁用）
  f.crew = (L = ['grammar', 'words', 'read'], cls = '') => `<div class="crew ${cls}" aria-hidden="true">${L.map(k => f(k)).join('')}</div>`;
  const look = ev => { const p = ev.touches?.[0] || ev, s = document.documentElement.style; s.setProperty('--ex', ((p.clientX / innerWidth - .5) * 7).toFixed(1) + 'px'); s.setProperty('--ey', ((p.clientY / innerHeight - .5) * 7).toFixed(1) + 'px'); };
  addEventListener('pointermove', look, { passive: true }); addEventListener('pointerdown', look, { passive: true });
  return f;
})();
