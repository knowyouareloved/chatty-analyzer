// Charts for a Chatty Analyzer report. Reads globals S (stats.json) and NAMES.
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const tip = document.getElementById('tip');
const showTip = (e, t) => { tip.textContent = t; tip.style.opacity = 1; tip.style.left = (e.clientX + 12) + 'px'; tip.style.top = (e.clientY - 30) + 'px'; };
const hideTip = () => { tip.style.opacity = 0; };
const NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs, parent) { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; }
function hover(node, text) { node.addEventListener('mousemove', e => showTip(e, text)); node.addEventListener('mouseleave', hideTip); }
const MN = ['J','F','M','A','M','J','J','A','S','O','N','D'];
const MONTHS = S.months, M = S.monthly;
const mlabel = (m, i) => { const [y, mm] = m.split('-'); return MN[+mm - 1] + (mm === '01' || i === 0 ? " '" + y.slice(2) : ''); };
const g = (o, k) => (o && o[k]) || 0;
function svg(id, w, h) { const box = document.getElementById(id); box.innerHTML = ''; return el('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img' }, box); }
function gridY(s, L, R, W, y, label) { el('line', { x1: L, x2: W - R, y1: y, y2: y, stroke: css('--line') }, s); el('text', { x: L - 6, y: y + 3, 'text-anchor': 'end' }, s).textContent = label; }
const nice = v => { const p = Math.pow(10, Math.floor(Math.log10(Math.max(v, 1)))); return Math.ceil(v / p) * p; };

function stacked(id, getA, getB, H) {
  const W = 980, L = 44, R = 10, T = 14, B = 30, s = svg(id, W, H);
  const max = nice(Math.max(1, ...MONTHS.map(m => getA(m) + getB(m)))), sc = (H - T - B) / max, bw = (W - L - R) / MONTHS.length;
  [0, .5, 1].forEach(f => gridY(s, L, R, W, H - B - f * max * sc, Math.round(f * max).toLocaleString()));
  MONTHS.forEach((m, i) => {
    const a = getA(m), b = getB(m), x = L + i * bw + 2, w = Math.max(bw - 4, 1);
    const ra = el('rect', { x, y: H - B - a * sc, width: w, height: a * sc, fill: css('--a'), rx: 2 }, s);
    const rb = el('rect', { x, y: H - B - (a + b) * sc, width: w, height: b * sc, fill: css('--b'), rx: 2 }, s);
    [ra, rb].forEach(r => hover(r, `${m} · ${NAMES.A} ${a.toLocaleString()} · you ${b.toLocaleString()}`));
    if (MONTHS.length < 30 || i % 2 === 0) el('text', { x: x + w / 2, y: H - 12, 'text-anchor': 'middle' }, s).textContent = mlabel(m, i);
  });
}
function line(id, series, max, suffix) {
  const W = 480, H = 240, L = 36, R = 12, T = 14, B = 30, s = svg(id, W, H), n = MONTHS.length;
  const X = i => L + (W - L - R) * i / Math.max(n - 1, 1), Y = v => T + (H - T - B) * (1 - v / max);
  [0, max / 2, max].forEach(v => gridY(s, L, R, W, Y(v), Math.round(v) + suffix));
  MONTHS.forEach((m, i) => { if (i % Math.ceil(n / 8) === 0) el('text', { x: X(i), y: H - 10, 'text-anchor': 'middle' }, s).textContent = mlabel(m, i); });
  series.forEach(se => {
    let d = ''; se.vals.forEach((v, i) => { if (v == null) return; d += (d ? 'L' : 'M') + X(i) + ',' + Y(v); });
    el('path', { d, fill: 'none', stroke: se.color, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, s);
    se.vals.forEach((v, i) => { if (v == null) return; hover(el('circle', { cx: X(i), cy: Y(v), r: 3.2, fill: se.color }, s), `${MONTHS[i]} · ${se.name} ${v}${suffix}`); });
  });
}
function hours() {
  const W = 480, H = 230, L = 30, R = 8, T = 12, B = 28, s = svg('hours', W, H);
  const tot = S.hours.A.map((v, i) => v + S.hours.B[i]), max = Math.max(1, ...tot), bw = (W - L - R) / 24, sc = (H - T - B) / max;
  tot.forEach((v, i) => {
    const a = S.hours.A[i], b = S.hours.B[i], x = L + i * bw + 1.5, w = bw - 3;
    const ra = el('rect', { x, y: H - B - a * sc, width: w, height: a * sc, fill: css('--a'), rx: 1.5 }, s);
    const rb = el('rect', { x, y: H - B - v * sc, width: w, height: b * sc, fill: css('--b'), rx: 1.5 }, s);
    [ra, rb].forEach(r => hover(r, `${String(i).padStart(2, '0')}:00 · ${NAMES.A} ${a} · you ${b}`));
    if (i % 3 === 0) el('text', { x: x + w / 2, y: H - 10, 'text-anchor': 'middle' }, s).textContent = String(i).padStart(2, '0');
  });
}
function calendar() {
  const box = document.getElementById('calendar'); box.innerHTML = '';
  const first = new Date(S.range[0]), last = new Date(S.range[1]), rows = [];
  for (let d = new Date(first.getFullYear(), first.getMonth(), 1); d <= last; d.setMonth(d.getMonth() + 1)) rows.push([d.getFullYear(), d.getMonth()]);
  const cell = 13, gap = 3, L = 34, T = 6, W = L + 31 * (cell + gap) + 6, H = T + rows.length * (cell + gap) + 6;
  const s = el('svg', { viewBox: `0 0 ${W} ${H}` }, box), mx = Math.max(1, ...Object.values(S.daily));
  const ramp = ['38,40,64', '110,94,62', '150,124,74', '190,155,85', '231,200,115'];
  rows.forEach(([y, m], r) => {
    el('text', { x: 2, y: T + r * (cell + gap) + 10 }, s).textContent = MN[m] + (m === 0 || r === 0 ? " '" + String(y).slice(2) : '');
    for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) {
      const k = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`, v = S.daily[k] || 0;
      const lvl = v ? Math.min(4, 1 + Math.floor(3.999 * Math.sqrt(v / mx))) : 0;
      hover(el('rect', { x: L + (d - 1) * (cell + gap), y: T + r * (cell + gap), width: cell, height: cell, rx: 3, fill: `rgb(${ramp[lvl]})` }, s), `${k} · ${v} messages`);
    }
  });
}
function ledger() {
  const t = document.getElementById('ledger');
  t.innerHTML = `<tr><th>Phrase</th><th style="text-align:right">${NAMES.A}</th><th style="text-align:right">You</th><th>Split</th></tr>`;
  Object.entries(S.lexicon).filter(([, c]) => g(c, 'A') + g(c, 'B') > 0).forEach(([w, c]) => {
    const a = g(c, 'A'), b = g(c, 'B'), tot = a + b, tr = document.createElement('tr');
    tr.innerHTML = `<td class="what">${w}</td><td class="n pc">${a.toLocaleString()}</td><td class="n hc">${b.toLocaleString()}</td><td><div class="bar"><i style="width:${100 * a / tot}%;background:var(--a)"></i><i style="width:${100 * b / tot}%;background:var(--b)"></i></div></td>`;
    t.appendChild(tr);
  });
}
function duos() {
  document.querySelectorAll('.duo').forEach((box, n) => {
    const d = JSON.parse(box.dataset.duo), W = 980, H = 240, L = 40, R = 10, T = 14, B = 30;
    box.id = box.id || 'duo' + n; const s = svg(box.id, W, H);
    const labels = d.labels, max = nice(Math.max(1, ...d.a.values, ...d.b.values)), sc = (H - T - B) / max, bw = (W - L - R) / labels.length;
    [0, max / 2, max].forEach(v => gridY(s, L, R, W, H - B - v * sc, Math.round(v * 10) / 10));
    const ca = d.a.color || css('--paula-line') || css('--a'), cb = d.b.color || css('--alert');
    labels.forEach((lab, i) => {
      const x = L + i * bw, w = (bw - 14) / 2, va = d.a.values[i], vb = d.b.values[i];
      hover(el('rect', { x: x + 7, y: H - B - va * sc, width: w, height: va * sc, fill: ca, rx: 3 }, s), `${lab} · ${d.a.name}: ${va}`);
      hover(el('rect', { x: x + 7 + w, y: H - B - vb * sc, width: w, height: vb * sc, fill: cb, rx: 3 }, s), `${lab} · ${d.b.name}: ${vb}`);
      el('text', { x: x + bw / 2, y: H - 12, 'text-anchor': 'middle' }, s).textContent = lab;
    });
    const leg = document.createElement('div'); leg.className = 'duo-leg';
    leg.innerHTML = `<span><span class="legend-dot" style="background:${ca}"></span>${d.a.name}</span><span><span class="legend-dot" style="background:${cb}"></span>${d.b.name}</span>`;
    if (!box.previousElementSibling || !box.previousElementSibling.classList.contains('duo-leg')) box.before(leg);
  });
}
function drawAll() {
  duos();
  calendar();
  stacked('monthly', m => g(M[m].count, 'A'), m => g(M[m].count, 'B'), 280);
  line('initiate', [{ name: 'you', color: css('--b'), vals: MONTHS.map(m => { const t = g(M[m].init, 'A') + g(M[m].init, 'B'); return t >= 3 ? Math.round(100 * g(M[m].init, 'B') / t) : null; }) }], 100, '%');
  const lmax = nice(Math.max(10, ...MONTHS.flatMap(m => [g(M[m].avg_len, 'A'), g(M[m].avg_len, 'B')])));
  line('length', [{ name: NAMES.A, color: css('--a'), vals: MONTHS.map(m => M[m].avg_len.A ?? null) }, { name: 'you', color: css('--b'), vals: MONTHS.map(m => M[m].avg_len.B ?? null) }], lmax, '');
  stacked('ily', m => g(M[m].affection, 'A'), m => g(M[m].affection, 'B'), 220);
  hours();
}
ledger(); drawAll();
document.getElementById('themeBtn').addEventListener('click', () => {
  const r = document.documentElement, dark = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  r.dataset.theme = dark ? 'light' : 'dark'; drawAll();
});
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', drawAll);
