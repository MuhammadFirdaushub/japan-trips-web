// Pure logic: no screen, no phone. Tested in tools/test.js.
if (typeof module !== 'undefined') Object.assign(globalThis, require('./places.js'));
const CK = Math.cos(36.5 * Math.PI / 180) * 1000, X = lo => (lo - 122) * CK, Y = la => (46 - la) * 1000, LO = x => x / CK + 122, LA = y => 46 - y / 1000;
const DAY = 864e5, JST = 9 * 36e5;
const dayOf = t => new Date(t + JST).toISOString().slice(0, 10);          // the date in Japan
const dayStart = d => Date.parse(d + 'T00:00:00+09:00');
const MON = 'January February March April May June July August September October November December'.split(' ');
const utc = d => new Date(d + 'T00:00:00Z');
const niceDay = d => 'Sun Mon Tue Wed Thu Fri Sat'.split(' ')[utc(d).getUTCDay()] + ' ' + utc(d).getUTCDate() + ' ' + MON[utc(d).getUTCMonth()].slice(0, 3);
function niceRange(a, b) {
  const p = utc(a), q = utc(b), f = d => d.getUTCDate() + ' ' + MON[d.getUTCMonth()];
  if (a === b) return f(p) + ' ' + p.getUTCFullYear();
  if (p.getUTCFullYear() !== q.getUTCFullYear()) return f(p) + ' ' + p.getUTCFullYear() + ' – ' + f(q) + ' ' + q.getUTCFullYear();
  if (p.getUTCMonth() !== q.getUTCMonth()) return f(p) + ' – ' + f(q) + ' ' + q.getUTCFullYear();
  return p.getUTCDate() + '–' + f(q) + ' ' + q.getUTCFullYear();
}
const km = (a, b, c, d) => { const q = Math.PI / 180, h = Math.sin((c - a) * q / 2) ** 2 + Math.cos(a * q) * Math.cos(c * q) * Math.sin((d - b) * q / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
const placed = s => typeof s.la === 'number';
const inJapan = (la, lo) => la > 24 && la < 46 && lo > 122.8 && lo < 146.2 && !(la > 34.8 && lo < 129.1) && !(la > 42.5 && lo < 138);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---- names ----
const flat = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s\-–'’,.()]/g, '').replace(/ou/g, 'o').replace(/oo/g, 'o').replace(/uu/g, 'u');
let INDEX;
function search(q, n = 30) {
  const f = flat(q); if (!f) return [];
  INDEX ||= PLACES.map(p => [flat(p[0]), p[1]]);
  const out = [];
  INDEX.forEach(([e, j], i) => {
    let s = e === f || j === q || j === q + '駅' ? 0 : e.startsWith(f) || (j && j.startsWith(q)) ? 1 : e.includes(f) || (j && j.includes(q)) ? 2 : -1;
    if (s >= 0) out.push([s * 10 + [0, 2, 1][PLACES[i][4]] + e.length / 100, i]);
  });
  return out.sort((a, b) => a[0] - b[0]).slice(0, n).map(o => PLACES[o[1]]);
}
function nearest(la, lo, kind, max) {
  let best = null, bd = max;
  for (const p of PLACES) { if (kind !== null && p[4] !== kind) continue; if (Math.abs(p[2] - la) > .5 || Math.abs(p[3] - lo) > .6) continue; const d = km(la, lo, p[2], p[3]); if (d < bd) { bd = d; best = p; } }
  return best;
}
function nameFor(la, lo) {
  const s = nearest(la, lo, 0, .7); if (s) return [s[0], s[1]];
  const st = nearest(la, lo, 1, 2); if (st) return [(km(la, lo, st[2], st[3]) < .25 ? '' : 'Near ') + st[0], st[1]];
  const w = nearest(la, lo, 0, 3); if (w) return ['Near ' + w[0], w[1]];
  const c = nearest(la, lo, null, 40); return c ? ['Near ' + c[0], c[1]] : ['Somewhere in Japan', ''];
}
const prefOf = (la, lo) => { const p = nearest(la, lo, null, 60); return p ? p[5] : -1; };

// ---- where was the phone at time t, from a Google Maps Timeline ----
function timelineAt(tl, t) {
  if (!tl) return null;
  for (const [a, b, la, lo] of tl.v || []) if (t >= a - 3e5 && t <= b + 3e5) return [la, lo];
  let p, q; for (const x of tl.p || []) { if (x[0] <= t && (!p || x[0] > p[0])) p = x; if (x[0] >= t && (!q || x[0] < q[0])) q = x; }
  const L = 12e5; // 20 minutes
  if (p && q && t - p[0] < L && q[0] - t < L) { const k = q[0] === p[0] ? 0 : (t - p[0]) / (q[0] - p[0]); return [p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k]; }
  const n = p && (!q || t - p[0] < q[0] - t) ? p : q; return n && Math.abs(n[0] - t) < 6e5 ? [n[1], n[2]] : null;
}

// ---- photos -> stops ----
const NEAR = .7, GAP = 45 * 6e4;
function centre(ph) { const l = ph.filter(placed); if (!l.length) return null; const m = a => { a = a.slice().sort((p, q) => p - q); return a[a.length >> 1]; }; return [m(l.map(p => p.la)), m(l.map(p => p.lo))]; }
function toStops(photos, tl) {
  const out = []; let cur = null;
  for (const p of photos.slice().sort((a, b) => a.t - b.t)) {
    if (!placed(p)) { const g = timelineAt(tl, p.t); if (g) { [p.la, p.lo] = g; p.src = 'timeline'; } }
    const last = cur && cur.photos[cur.photos.length - 1], c = cur && centre(cur.photos), same = cur && dayOf(last.t) === dayOf(p.t), soon = cur && p.t - last.t <= GAP;
    const join = same && (placed(p) && c ? km(c[0], c[1], p.la, p.lo) <= NEAR : soon);
    if (join) cur.photos.push(p); else out.push(cur = { id: uid(), photos: [p] });
  }
  out.forEach(settle); return tidy(out);
}
/** Work out position and name from the photos, unless a person has chosen the place. */
function settle(s) {
  s.name ||= ''; s.ja ||= ''; s.note ||= ''; s.by ||= '';
  if (s.set) return s;
  const c = centre(s.photos);
  if (!c) { delete s.la; delete s.lo; s.name = s.ja = ''; s.guess = 0; return s; }
  [s.la, s.lo] = c; [s.name, s.ja] = nameFor(...c);
  s.guess = s.photos.some(p => !placed(p)) ? 1 : 0; return s;
}
const t0 = s => s.photos.length ? s.photos[0].t : 0;
/** Order by time and join neighbours that turned out to be the same place on the same day. */
function tidy(stops) {
  stops.sort((a, b) => t0(a) - t0(b)); const out = [];
  for (const s of stops) { const p = out[out.length - 1]; if (p && s.name && p.name === s.name && dayOf(t0(p)) === dayOf(t0(s))) join(p, s); else out.push(s); }
  return out;
}
function join(a, b) { a.photos = a.photos.concat(b.photos).sort((p, q) => p.t - q.t); if (b.note) a.note = a.note ? a.note + ' ' + b.note : b.note; if (!placed(a) && placed(b)) { Object.assign(a, { la: b.la, lo: b.lo, name: b.name, ja: b.ja, set: b.set }); } return settle(a); }
function addPhotos(stops, photos, tl) {
  for (const n of toStops(photos, tl)) {
    const s = stops.find(s => s.photos.length && dayOf(t0(s)) === dayOf(t0(n)) && (placed(s) && placed(n) ? km(s.la, s.lo, n.la, n.lo) <= NEAR : t0(n) <= s.photos[s.photos.length - 1].t + GAP && n.photos[n.photos.length - 1].t >= t0(s) - GAP));
    if (s) join(s, n); else stops.push(n);
  }
  return tidy(stops);
}
const days = stops => [...new Set(stops.map(s => dayOf(t0(s))))];
function span(trip) { const d = trip.stops.flatMap(s => s.photos.map(p => dayOf(p.t))).sort(); return d.length ? [d[0], d[d.length - 1]] : [trip.from, trip.to]; }
/** Leave out points that sit within e of the line without them. Points are [x, y]. */
function thin(p, e) { const n = p.length; if (n < 3) return p; const keep = new Uint8Array(n), st = [[0, n - 1]]; keep[0] = keep[n - 1] = 1; while (st.length) { const [a, b] = st.pop(), [ax, ay] = p[a], dx = p[b][0] - ax, dy = p[b][1] - ay, q = dx * dx + dy * dy; let m = 0, k = 0; for (let i = a + 1; i < b; i++) { const x = p[i][0] - ax, y = p[i][1] - ay, t = q ? Math.min(1, Math.max(0, (x * dx + y * dy) / q)) : 0, h = Math.hypot(x - t * dx, y - t * dy); if (h > m) { m = h; k = i; } } if (m > e) { keep[k] = 1; st.push([a, k], [k, b]); } } return p.filter((_, i) => keep[i]); }
function distance(stops) { if (typeof legsOf === 'function') return legsOf({ stops }).reduce((n, l) => n + (l ? l.km : 0), 0) || crow(stops); return crow(stops); }
function crow(stops) { const p = stops.filter(placed); let k = 0; for (let i = 1; i < p.length; i++) k += km(p[i - 1].la, p[i - 1].lo, p[i].la, p[i].lo); return k; }

// ---- the journey: everything on screen as a function of time ----
const ease = k => k * k * (3 - 2 * k), clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, k) => a + (b - a) * k;
/** Fit points into a w x h box; margin in px; min = closest zoom in map units per px. */
function fit(pts, w, h, mx, my, min) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys);
  return { cx: (a + b) / 2, cy: (c + d) / 2, u: Math.max(min, (b - a) / (w - 2 * mx), (d - c) / (h - 2 * my)) };
}
class Journey {
  constructor(trip, w, h, pad = 0) {
    Object.assign(this, { trip, w, h, pad });
    const s = trip.stops, raw = s.map(q => placed(q) ? [X(q.lo), Y(q.la)] : null);
    this.known = raw.map(Boolean);
    this.pos = raw.map((p, i) => p || raw.slice(0, i).reverse().find(Boolean) || raw.slice(i).find(Boolean) || [X(137.5), Y(36.5)]);
    this.over = this.known.some(Boolean) ? fit(raw.filter(Boolean), w, h * .46, 60, 60, 2.2) : { cx: X(137.5), cy: Y(37.5), u: 15000 / w };
    this.len = this.pos.slice(1).map((p, j) => Math.hypot(p[0] - this.pos[j][0], p[1] - this.pos[j][1]));
    this.zoom = this.pos.map((_, j) => { const near = [this.len[j - 1], this.len[j]].filter(d => d > 1).map(d => d / (w * .5)); return Math.min(this.over.u, Math.max(.35, Math.min(this.over.u * .55, ...near))); });
    // stops at the same spot (or with no place) share one zoom, so nothing lurches between them
    for (const dir of [1, -1]) for (let i = dir > 0 ? 0 : this.len.length - 1; this.len[i] !== undefined; i += dir) if (this.len[i] <= 1) this.zoom[i] = this.zoom[i + 1] = Math.min(this.zoom[i], this.zoom[i + 1]);
    const legs = typeof legsOf === 'function' ? legsOf(trip) : []; this.legs = legs;
    this.arcs = this.pos.slice(1).map((b, j) => { const l = legs[j + 1], a = this.pos[j]; if (l && l.pts) { const p = l.pts.map(q => [X(q[1]), Y(q[0])]); p[0] = a; p[p.length - 1] = b; return thin(p, Math.min(this.zoom[j], this.zoom[j + 1]) * .5); } const m = [(a[0] + b[0]) / 2 + (b[1] - a[1]) * .16, (a[1] + b[1]) / 2 - (b[0] - a[0]) * .16]; return Array.from({ length: 41 }, (_, i) => { const k = i / 40; return [(1 - k) ** 2 * a[0] + 2 * k * (1 - k) * m[0] + k * k * b[0], (1 - k) ** 2 * a[1] + 2 * k * (1 - k) * m[1] + k * k * b[1]]; }); });
    this.sofar = this.arcs.map(p => { let n = 0; return p.map((q, i) => i ? n += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0); });
    const slow = (a, b) => 1100 + 450 * Math.max(0, Math.abs(Math.log(a / b)) - 1); // big zooms take longer
    this.zin = slow(this.over.u, this.zoom[0]); this.zout = slow(this.over.u, this.zoom[s.length - 1]);
    this.segs = [{ k: 'intro', j: 0, d: 1500 + this.zin }];
    s.forEach((q, j) => { const n = q.photos.length; this.segs.push({ k: 'stop', j, d: 700 + (n < 2 ? 2600 : n * Math.max(900, Math.min(1700, 9000 / n))) + Math.min(1200, (q.note || '').length * 18) }); if (j < s.length - 1) this.segs.push({ k: 'leg', j, d: this.len[j] > 1 ? 3000 + 900 * Math.max(0, Math.log(this.len[j] / (w * .6) / Math.min(this.zoom[j], this.zoom[j + 1]))) : 350 }); });
    this.segs.push({ k: 'end', j: s.length - 1, d: 2700 + this.zout });
    let t = 0; this.segs.forEach(g => { g.t = t; t += g.d; }); this.total = t;
  }
  /** The point a share k along leg j, and the piece of line it is on. */
  along(j, k) { const P = this.arcs[j], S = this.sofar[j], n = P.length - 1, want = clamp(k) * S[n]; let a = 0, b = n - 1; while (a < b) { const m = a + b + 1 >> 1; S[m] <= want ? a = m : b = m - 1; } const q = S[a + 1] > S[a] ? (want - S[a]) / (S[a + 1] - S[a]) : 1; return [mix(P[a][0], P[a + 1][0], q), mix(P[a][1], P[a + 1][1], q), a]; }
  /** The camera takes bends gently: it looks at the middle of the stretch around the traveller. */
  gaze(j, k) { const r = Math.min(.09, k, 1 - k); let x = 0, y = 0; for (let i = -4; i <= 4; i++) { const p = this.along(j, k + r * i / 4); x += p[0]; y += p[1]; } return [x / 9, y / 9]; }
  startOf(j) { return j <= 0 ? this.segs[1].t : j >= this.pos.length ? this.segs[this.segs.length - 1].t : this.segs.find(g => g.k === 'stop' && g.j === j).t; }
  at(t) {
    t = clamp(t, 0, this.total); let g = this.segs[0]; for (const q of this.segs) if (q.t <= t) g = q;
    const e = t - g.t, h = this.h - this.pad, H = this.h, o = { g, e, j: g.j, k: g.k }, look = (p, u, f) => ({ u, cx: p[0], cy: p[1] + (H / 2 - f * h) * u });
    const ov = { u: this.over.u, cx: this.over.cx, cy: this.over.cy + (H / 2 - .3 * h) * this.over.u };
    const between = (a, b, k) => { const u = a.u * (b.u / a.u) ** k, f = Math.abs(b.u / a.u - 1) < .05 ? k : (u - a.u) / (b.u - a.u); return { u, cx: mix(a.cx, b.cx, f), cy: mix(a.cy, b.cy, f) }; };
    if (g.k === 'intro') { const st = look(this.pos[0], this.zoom[0], .25), k = ease(clamp((e - 1500) / this.zin)); o.v = between(ov, st, k); o.pos = this.pos[0]; o.title = clamp(e / 350) * clamp((1900 - e) / 300); }
    else if (g.k === 'stop') {
      o.pos = this.pos[g.j]; o.v = look(o.pos, this.zoom[g.j], .25);
      o.card = clamp(e / 380) * clamp((g.d - e) / 220); const n = this.trip.stops[g.j].photos.length, per = (g.d - 300) / Math.max(1, n);
      o.pic = Math.min(n - 1, Math.floor(Math.max(0, e - 150) / per)); o.fade = clamp((Math.max(0, e - 150) - o.pic * per) / 450); o.along = clamp((Math.max(0, e - 150) - o.pic * per) / per);
    } else if (g.k === 'leg') {
      const k = ease(clamp(e / (g.d - 80))), p = this.along(g.j, k), a = this.zoom[g.j], z = this.zoom[g.j + 1];
      o.pos = [p[0], p[1]]; o.i = p[2]; o.moving = this.len[g.j] > 1;
      const bump = Math.sin(Math.PI * k), out = Math.max(1, this.len[g.j] / (this.w * .6) / Math.sqrt(a * z)); o.v = look(this.gaze(g.j, k), a * (z / a) ** k * out ** bump, .25 + .2 * bump * (o.moving ? 1 : 0));
      o.label = o.moving ? clamp((e - 150) / 250) * clamp((g.d - e) / 250) : 0;
    } else { const j = g.j; o.pos = this.pos[j]; o.v = between(look(o.pos, this.zoom[j], .25), ov, ease(clamp(e / this.zout))); o.stats = clamp((e - 500) / 400); }
    return o;
  }
}
/** Push pins apart so none covers another. */
function spread(pts, gap) {
  const s = pts.map(p => p && p.slice());
  for (let n = 0; n < 60; n++) for (let i = 0; i < s.length; i++) for (let j = 0; j < i; j++) if (s[i] && s[j]) {
    let dx = s[i][0] - s[j][0], dy = s[i][1] - s[j][1], d = Math.hypot(dx, dy); if (d >= gap) continue;
    if (d < .5) { const a = (i * 2.4 + j) % 6.28; dx = Math.cos(a); dy = Math.sin(a); d = 1; const m = gap / 2; s[i][0] += dx * m; s[i][1] += dy * m; s[j][0] -= dx * m; s[j][1] -= dy * m; continue; }
    const m = (gap - d) / 2 / d; s[i][0] += dx * m; s[i][1] += dy * m; s[j][0] -= dx * m; s[j][1] -= dy * m;
  }
  return s;
}
if (typeof module !== 'undefined') module.exports = { X, Y, uid, span, t0, thin, clamp, km, dayOf, dayStart, niceRange, niceDay, search, nameFor, prefOf, timelineAt, toStops, addPhotos, settle, tidy, join, Journey, spread, distance, placed, inJapan, PREF };
