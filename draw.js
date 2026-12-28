// Drawing on canvas: the map, and the journey (used both live and for the video).
const FONT = 'Zen,"Noto Sans CJK JP",sans-serif', INK = '#16181a', GREY = '#4b4f51';
const COLORS = [['#e0245e', '#b8124a'], ['#1f6fe0', '#1655b5'], ['#f07818', '#ab4a00'], ['#0c9a78', '#08705a'], ['#8a4fd0', '#6c35ad'], ['#c98a00', '#7f5700'], ['#0e8fb3', '#09657f'], ['#d6402b', '#a82a18']];
const tint = c => { const n = parseInt(c.slice(1), 16), f = v => Math.round(v * .34 + 255 * .66); return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`; };
const SHAPES = GEO.map(([n, , d]) => {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const ring of d.split('z')) { if (!ring) continue; const [a, b] = ring.slice(1).split('l'); let [x, y] = a.split(' ').map(Number); const see = () => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }; see(); const q = (b || '').split(/ |(?=-)/).filter(Boolean).map(Number); for (let i = 0; i + 1 < q.length; i += 2) { x += q[i]; y += q[i + 1]; see(); } }
  return { p: new Path2D(d), box: [x0, y0, x1, y1], i: PREF.indexOf(n) };
});
const LAKE = new Path2D(LAKES);
const toPx = (v, w, h) => (x, y) => [(x - v.cx) / v.u + w / 2, (y - v.cy) / v.u + h / 2];

function drawMap(c, w, h, v, o = {}) {
  c.save(); c.fillStyle = '#fff'; c.fillRect(0, 0, w, h);
  const L = v.cx - w * v.u / 2, T = v.cy - h * v.u / 2, R = L + w * v.u, B = T + h * v.u;
  const lines = (step, col) => { c.beginPath(); for (let a = Math.ceil(LO(L) / step); a * step < LO(R); a++) { const x = (X(a * step) - L) / v.u; c.moveTo(x, 0); c.lineTo(x, h); } for (let a = Math.ceil(LA(B) / step); a * step < LA(T); a++) { const y = (Y(a * step) - T) / v.u; c.moveTo(0, y); c.lineTo(w, y); } c.strokeStyle = col; c.lineWidth = 1; c.stroke(); };
  if (v.u > 8) lines(5, '#d9dbda');
  c.save(); c.scale(1 / v.u, 1 / v.u); c.translate(-L, -T); c.lineJoin = 'round'; c.lineWidth = v.u; c.strokeStyle = '#fff';
  for (const s of SHAPES) { const b = s.box; if (b[0] > R || b[2] < L || b[1] > B || b[3] < T) continue; c.fillStyle = o.tint && o.tint[s.i] || '#e4e4df'; c.fill(s.p); c.stroke(s.p); }
  c.fillStyle = '#fff'; c.fill(LAKE); c.restore();
  const g = clamp((8 - v.u) / 3); if (g > 0) lines(v.u < .9 ? .05 : .1, `rgba(22,24,26,${.07 * g})`);
  c.restore();
}
function drawLabels(c, w, h, v, avoid = [], stations) {
  const px = toPx(v, w, h); c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  for (const p of PLACES) {
    if (p[4] === 1 && !stations) break; // stations are last in the list
    const a = clamp((p[6] - v.u) / (p[6] * .15 + .01)); if (!a) continue;
    const [x, y] = px(X(p[3]), Y(p[2])); if (x < -40 || y < -20 || x > w + 40 || y > h + 20) continue;
    if (avoid.some(q => q && Math.abs(q[0] - x) < 42 && Math.abs(q[1] - y) < 30)) continue;
    const s = p[4] === 0; c.globalAlpha = a; c.font = (s ? '700' : '500') + ' 13px ' + FONT; c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 3; const n = p[4] === 1 ? p[0].replace(/ Station$/, '') : p[0];
    if (s || p[4] === 1) { c.fillStyle = s ? INK : '#8b8f90'; c.beginPath(); c.arc(x, y, 2.5, 0, 7); c.fill(); }
    const yy = s || p[4] === 1 ? y + 12 : y; c.strokeText(n, x, yy); c.fillStyle = s ? INK : GREY; c.fillText(n, x, yy);
  }
  c.restore();
}
const poly = (c, pts) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); };

const WAYS = { '': 'Not set', walk: 'Walk', train: 'Train', bus: 'Bus', car: 'Car', ferry: 'Ferry', plane: 'Plane', bike: 'Bike' };
const ICON = {
  train: 'M7 3h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3l2 3h-3l-1.500-3h-5L8 21H5l2-3a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zm-.500 4v4.500h11V7zM8 13.500a1.300 1.300 0 1 0 .010 0zm8 0a1.300 1.300 0 1 0 .010 0z',
  bus: 'M5 3h14a2 2 0 0 1 2 2v13h-2v2.500h-3V18H8v2.500H5V18H3V5a2 2 0 0 1 2-2zm0 3v6h6.300V6zm7.700 0v6H19V6zM6.500 14a1.200 1.200 0 1 0 .010 0zm11 0a1.200 1.200 0 1 0 .010 0z',
  car: 'M6.500 5h11l2.500 5.500 1.500 1.500v7h-3v-2h-13v2h-3v-7L4 10.500zm1.300 2l-1.400 3.500h11.200L16.200 7zM6.500 12.500a1.400 1.400 0 1 0 .010 0zm11 0a1.400 1.400 0 1 0 .010 0z',
  ferry: 'M10 3h4v3h4v5l3 1-2.500 6q-1.500 1-3 0-1.700-1-3.500 0-1.800 1-3.500 0-1.500-1-3 0L3 12l3-1V6h4zm-2 5v2.300l4-1.300 4 1.300V8zM3 19.700q2-1.300 4.500 0t4.500 0 4.500 0 4.500 0v1.800q-2 1.300-4.500 0t-4.500 0-4.500 0-4.500 0z',
  walk: 'M13.500 1.800a2.200 2.200 0 1 0 .010 0zM11 7l3 .500 2 3.500 3 1-.700 1.800-3.800-1.300-1-1.500-.800 3.500 2.800 2.800.900 5.200h-2.200l-.900-4.300-3-2.700L8.500 21H6.200l2.600-7.500.800-3.500L8 11v3H6V9.800z',
  plane: 'M12 2q1.500 1 1.500 4v3.500l8 5v2l-8-2.500v4.500l2.500 1.800V22l-4-1-4 1v-1.700l2.500-1.800V14l-8 2.500v-2l8-5V6q0-3 1.500-4z',
  bike: 'M5.500 12a4 4 0 1 0 .010 0zm0 1.800a2.200 2.200 0 1 1-.010 0zM18.500 12a4 4 0 1 0 .010 0zm0 1.800a2.200 2.200 0 1 1-.010 0zM8 6h4v1.600h-1.200l.800 1.900h4l-1-2.900H13V5h2.800l3.200 9.500-1.600.600-1.200-3.500-3.700 4.900h-1.700l-2.500-6-1.800 5.800-1.600-.500L8.400 9 9 7.600H8z'
};
const ICONS = Object.fromEntries(Object.entries(ICON).map(([k, d]) => [k, new Path2D(d)]));
function wrapText(c, s, w, max) {
  const out = ['']; for (const word of s.replace(/\s+/g, ' ').trim().split(/(?<= )|(?<=[\u3000-\u9fff\uff00-\uffef])/)) {
    let q = word; if (c.measureText(out[out.length - 1] + q).width > w && out[out.length - 1]) out.push('');
    while (c.measureText(q).width > w) { let n = q.length; while (n > 1 && c.measureText(q.slice(0, n)).width > w) n--; out[out.length - 1] = q.slice(0, n); out.push(''); q = q.slice(n); }
    out[out.length - 1] += q;
  }
  if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].trim().slice(0, -1) + '…'; }
  return out.map(l => l.trim());
}
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
function pill(c, s, x, y, bg, fg, align) { c.font = '700 15px ' + FONT; const w = c.measureText(s).width + 32; const l = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x; c.fillStyle = bg; rr(c, l, y, w, 40, 20); c.fill(); c.fillStyle = fg; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText(s, l + 16, y + 21); }
/** Photo filling a box; tall photos are shown whole over a soft enlarged copy. */
function photoIn(c, im, x, y, w, h, grow = 0) {
  if (!im) { c.fillStyle = '#e4e4df'; c.fillRect(x, y, w, h); return; }
  const iw = im.width, ih = im.height, cover = k => { const s = Math.max(w / iw, h / ih) * k; c.drawImage(im, x + (w - iw * s) / 2, y + (h - ih * s) / 2, iw * s, ih * s); };
  if (iw / ih > .95) return cover(1.02 + .05 * grow);
  const t = im.soft ||= (() => { const q = document.createElement('canvas'); q.width = 16; q.height = 12; const s = Math.max(16 / iw, 12 / ih); const g = q.getContext('2d'); g.drawImage(im, (16 - iw * s) / 2, (12 - ih * s) / 2, iw * s, ih * s); return q; })();
  c.imageSmoothingQuality = 'high'; c.drawImage(t, x, y, w, h); c.fillStyle = 'rgba(22,24,26,.25)'; c.fillRect(x, y, w, h);
  const s = h / ih; c.drawImage(im, x + (w - iw * s) / 2, y, iw * s, h);
}
/** im(file) returns a ready picture or null. o.film: no buttons are on screen, so show the trip's name instead. */
function drawJourney(c, J, t, im, o = {}) {
  const { w, h, pad, trip } = J, s = J.at(t), v = s.v, px = toPx(v, w, h), [col, deep] = COLORS[trip.c % COLORS.length], st = trip.stops, done = s.k === 'end' ? st.length : s.j, now = st[s.j];
  drawMap(c, w, h, v, { tint: o.tint });
  const P = J.pos.map((p, i) => J.known[i] ? px(...p) : null);
  drawLabels(c, w, h, v, P);
  c.save(); c.lineCap = c.lineJoin = 'round';
  J.arcs.forEach((a, j) => {
    if (J.len[j] <= 1) return; const q = a.map(p => px(...p)); c.strokeStyle = col;
    c.globalAlpha = .45; c.lineWidth = 3; c.setLineDash([1, 8]); poly(c, q); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; c.lineWidth = 5;
    if (j < done) { poly(c, q); c.stroke(); } else if (j === s.j && s.k === 'leg') { poly(c, [...q.slice(0, s.i + 1), px(...s.pos)]); c.stroke(); }
  });
  const pin = (i, big) => { const p = P[i]; if (!p) return; const z = big ? 20 : 15; c.globalAlpha = i > s.j && s.k !== 'end' ? .5 : 1; c.fillStyle = '#fff'; rr(c, p[0] - z - 2, p[1] - z - 2, 2 * z + 4, 2 * z + 4, 10); c.fill(); c.fillStyle = deep; rr(c, p[0] - z, p[1] - z, 2 * z, 2 * z, 8); c.fill(); c.fillStyle = '#fff'; c.font = `700 ${big ? 20 : 15}px ` + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(i + 1, p[0], p[1] + 1); c.globalAlpha = 1; };
  const act = s.k === 'stop' ? s.j : -1; for (let i = P.length - 1; i >= 0; i--) if (i !== act) pin(i); if (act >= 0) pin(act, 1);
  if (s.k === 'leg' && s.moving) {
    const p = px(...s.pos), way = J.legs[s.j + 1]?.by ?? st[s.j + 1].by; c.fillStyle = '#fff'; c.shadowColor = 'rgba(22,24,26,.25)'; c.shadowBlur = 10; c.shadowOffsetY = 3; c.beginPath(); c.arc(p[0], p[1], ICONS[way] ? 23 : 12, 0, 7); c.fill(); c.shadowColor = 'transparent'; c.lineWidth = 4; c.strokeStyle = col; c.stroke();
    if (ICONS[way]) { c.save(); c.translate(p[0] - 14, p[1] - 14); c.scale(28 / 24, 28 / 24); c.fillStyle = deep; c.fill(ICONS[way], 'evenodd'); c.restore(); }
  }
  if (s.k === 'stop' || s.k === 'leg') { const q = dayOf(t0(now)); pill(c, `Day ${days(st).indexOf(q) + 1}, ${niceDay(q)}`, w - 14, 16, deep, '#fff', 'right'); if (o.film) { c.font = '700 15px ' + FONT; pill(c, wrapText(c, trip.name, w - 230, 1)[0], 14, 16, INK, '#fff'); } }
  if (s.label) { const n = st[s.j + 1], l = J.legs[s.j + 1], k = l ? l.km : J.len[s.j] ? km(LA(J.pos[s.j][1]), LO(J.pos[s.j][0]), LA(J.pos[s.j + 1][1]), LO(J.pos[s.j + 1][0])) : 0, by = l ? l.by : n.by; c.globalAlpha = s.label; c.font = '700 15px ' + FONT; const to = wrapText(c, (by ? WAYS[by] + ' to ' : 'To ') + (n.name || 'the next stop'), w - 130, 1)[0]; pill(c, `${to}, ${k < 10 ? k.toFixed(1) : Math.round(k)} km`, w / 2, 70, '#fff', INK, 'center'); c.globalAlpha = 1; }
  const box = (y, hh, a) => { c.globalAlpha = a; c.fillStyle = '#fff'; c.shadowColor = 'rgba(22,24,26,.22)'; c.shadowBlur = 22; c.shadowOffsetY = 6; rr(c, 14, y, w - 28, hh, 18); c.fill(); c.shadowColor = 'transparent'; };
  if (s.card) {
    const ph = Math.min((w - 28) * .72, (h - pad) * .42), name = now.name || 'Place not set';
    c.font = '900 21px ' + FONT; const nl = wrapText(c, name, w - 60, 2); c.font = '400 16px ' + FONT; const note = now.note ? wrapText(c, now.note, w - 60, 3) : [];
    const ch = 14 + nl.length * 26 + (now.ja ? 20 : 0) + note.length * 23 + 12, H = ph + ch, y = h - pad - 14 - H + (1 - s.card) * 36; box(y, H, s.card);
    c.save(); rr(c, 14, y, w - 28, ph + 18, 18); c.clip(); c.beginPath(); c.rect(14, y, w - 28, ph); c.clip();
    const f = now.photos; if (f.length) { if (s.pic > 0 && s.fade < 1) photoIn(c, im(f[s.pic - 1].f), 14, y, w - 28, ph, 1); c.globalAlpha = s.card * (s.pic > 0 ? s.fade : 1); photoIn(c, im(f[s.pic].f), 14, y, w - 28, ph, s.along); }
    c.restore(); c.globalAlpha = s.card; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; let q = y + ph + 14; c.fillStyle = INK; c.font = '900 21px ' + FONT; nl.forEach(l => { q += 26; c.fillText(l, 30, q - 7); });
    c.fillStyle = GREY; if (now.ja) { q += 20; c.font = '400 14px ' + FONT; c.fillText(now.ja, 30, q - 5); } c.fillStyle = INK; c.font = '400 16px ' + FONT; note.forEach(l => { q += 23; c.fillText(l, 30, q - 4); }); c.globalAlpha = 1;
  }
  if (s.title) { c.font = '900 32px ' + FONT; const l = wrapText(c, trip.name, w - 76, 3), H = l.length * 38 + 62, y = (h - pad) * .6; box(y, H, s.title); c.fillStyle = deep; c.textAlign = 'left'; c.textBaseline = 'alphabetic'; l.forEach((q, i) => c.fillText(q, 38, y + 46 + i * 38)); c.fillStyle = GREY; c.font = '500 16px ' + FONT; c.fillText(niceRange(...span(trip)), 38, y + H - 20); c.globalAlpha = 1; }
  if (s.stats && !o.quiet) { const y = (h - pad) * .6; c.font = '900 26px ' + FONT; const l = wrapText(c, trip.name, w - 76, 2), H = l.length * 32 + 98; box(y, H, s.stats); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; c.fillStyle = INK; l.forEach((q, i) => c.fillText(q, 38, y + 42 + i * 32)); stats(trip).forEach(([k, n], i) => { const x = 38 + i * (w - 76) / 4; c.fillStyle = deep; c.font = '900 26px ' + FONT; c.fillText(n, x, y + H - 40); c.fillStyle = GREY; c.font = '400 14px ' + FONT; c.fillText(k, x, y + H - 19); }); c.globalAlpha = 1; }
  if (o.film && s.k === 'end' && J.legs.some(l => l && l.src === 'road')) { c.globalAlpha = s.stats || 0; c.font = '500 12px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.fillStyle = GREY; c.fillText('Roads © OpenStreetMap contributors', w / 2, h - 14); c.globalAlpha = 1; }
  c.restore(); return s;
}
const plural = (n, w) => w + (n === 1 ? '' : 's');
const stats = t => { const d = days(t.stops).length, s = t.stops.length, p = t.stops.reduce((a, q) => a + q.photos.length, 0); return [[plural(d, 'day'), d], [plural(s, 'stop'), s], [plural(p, 'photo'), p], ['km', Math.round(distance(t.stops))]]; };
