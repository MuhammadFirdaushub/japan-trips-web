// Which way did a leg go? Follows railway tracks, a recorded path or a found road; otherwise there is no path and the app draws a plain curve.
// Pure logic, tested in tools/test-route.js. Points are [la, lo]. A stop keeps what a person or a recording decided about the way to it:
//   by    how they travelled ('' = not set, so guess)     rail  the train route they picked, as line codes
//   road  a found road, 'c|' car, 'f|' foot, 'b|' bike    rec   a recorded path, 'r|'
if (typeof module !== 'undefined') { Object.assign(globalThis, require('./core.js')); Object.assign(globalThis, require('./rail.js')); }
function unpack(s, k) { const out = []; let i = 0, a = 0, b = 0; const n = () => { let v = 0, h = 0, c; do { c = s.charCodeAt(i++) - 63; v |= (c & 31) << h; h += 5; } while (c >= 32 && i < s.length); return v & 1 ? ~(v >> 1) : v >> 1; }; while (i < s.length) { a += n(); b += n(); out.push([a / k, b / k]); } return out; }
function packed(pts, k) { const e = n => { n = n < 0 ? ~(n << 1) : n << 1; let s = ''; while (n >= 32) { s += String.fromCharCode((32 | n & 31) + 63); n >>= 5; } return s + String.fromCharCode(n + 63); }; let a = 0, b = 0, s = ''; for (const [la, lo] of pts) { const x = Math.round(la * k), y = Math.round(lo * k); s += e(x - a) + e(y - b); a = x; b = y; } return s; }
const far = (a, b) => km(a[0], a[1], b[0], b[1]), lengthOf = p => { let n = 0; for (let i = 1; i < p.length; i++) n += far(p[i - 1], p[i]); return n; };
const flatM = p => [X(p[1]) * .11119, Y(p[0]) * .11119], thinKm = (pts, e) => { const m = pts.map(flatM); m.forEach((q, i) => { q.p = pts[i]; }); return thin(m, e).map(q => q.p); };
/** Text for a path, coarse enough to stay small. */
function pathText(tag, pts) { let e = .015, s; do { s = tag + '|' + packed(thinKm(pts, e), 1e5); e *= 2; } while (s.length > 6000 && e < 9); return s; }
/** A kept path only counts while it still runs between the two stops. */
function pathOf(s, a, b) { if (!s) return null; const p = unpack(s.slice(2), 1e5); return p.length > 1 && far(p[0], [a.la, a.lo]) < 1 && far(p[p.length - 1], [b.la, b.lo]) < 1 ? [[a.la, a.lo], ...p, [b.la, b.lo]] : null; }

// ---- the railway network ----
let NET;
function net() {
  if (NET) return NET; const S = unpack(RAIL.s, 1e4), n = RAIL.n, N = { S, adj: [], line: [], hubs: n }, add = (a, b, min, part) => { (N.adj[a] ||= []).push([b, min, part]); }; let next = S.length; // the first n are stations, the rest up to S.length are joints
  RAIL.l.forEach((L, li) => {
    const at = new Map(), node = s => { let k = at.get(s); if (k === undefined) { at.set(s, k = next++); N.line[k] = li; if (s < n) { add(s, k, [5, 5, 9, 25][L[3]]); add(k, s, 1); } } return k; };
    for (const p of L[4]) { const d = lengthOf(unpack(p[2], 1e4)), min = L[3] === 2 ? d / 230 * 60 + 1 : L[3] ? d / 85 * 60 + .5 : d / 30 * 60 + .5, a = node(p[0]), b = node(p[1]); add(a, b, min, [p, 0]); add(b, a, min, [p, 1]); }
  });
  // trains of one company often run on from line to line, so changing between those costs less
  const firm = l => l[3] === 2 ? (l[0] === 1002 ? 'T' : 'S') : l[3] === 1 ? l[1].split(' ')[0] : ''; for (let s = 0; s < n; s++) { const l = (N.adj[s] || []).map(q => q[0]).filter(k => firm(RAIL.l[N.line[k]])); for (const a of l) for (const b of l) { const x = RAIL.l[N.line[a]], y = RAIL.l[N.line[b]]; if (a !== b && (firm(x) === firm(y) || (x[3] === 2 && y[3] === 2 && [x[0], y[0]].includes(1003)))) add(a, b, 2.5); } }
  const grid = new Map(), cell = (a, b) => a * 1e4 + b; S.slice(0, n).forEach((p, i) => { const k = cell(Math.floor(p[0] * 200), Math.floor(p[1] * 200)); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
  for (let i = 0; i < n; i++) { const a = Math.floor(S[i][0] * 200), b = Math.floor(S[i][1] * 200); for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (const j of grid.get(cell(a + x, b + y)) || []) if (j !== i) { const d = far(S[i], S[j]); if (d < .45) add(i, j, d * 17 + 1); } }
  N.size = next; return NET = N;
}
const onFoot = d => d < 3 ? d * 17 : 51 + (d - 3) * 3; // minutes; further than 3 km there must have been a bus
/** Quickest way by rail. slow: line -> how much to discourage it (Infinity: never). */
function railway(a, b, slow) {
  const N = net(), A = [a.la, a.lo], B = [b.la, b.lo], near = P => { const l = []; for (let i = 0; i < N.hubs; i++) { if (Math.abs(N.S[i][0] - P[0]) > .4 || Math.abs(N.S[i][1] - P[1]) > .5) continue; const d = far(N.S[i], P); if (d < 40) l.push([d, i]); } l.sort((x, y) => x[0] - y[0]); return l.length ? l.filter(q => q[0] < Math.max(2.2, l[0][0] + .8)).slice(0, 24) : l; };
  const from = near(A), to = new Map(near(B).map(([d, i]) => [i, d])); if (!from.length || !to.size) return null;
  const best = new Float64Array(N.size).fill(Infinity), prev = [], heap = []; let end = Infinity, last = -1;
  const push = (c, i) => { let k = heap.length; heap.push([c, i]); while (k) { const p = k - 1 >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } }, pop = () => { const top = heap[0], q = heap.pop(); if (heap.length) { heap[0] = q; let k = 0; for (;;) { let m = 2 * k + 1; if (m >= heap.length) break; if (m + 1 < heap.length && heap[m + 1][0] < heap[m][0]) m++; if (heap[k][0] <= heap[m][0]) break; [heap[k], heap[m]] = [heap[m], heap[k]]; k = m; } } return top; };
  for (const [d, i] of from) { best[i] = onFoot(d); push(best[i], i); }
  while (heap.length) {
    const [c, i] = pop(); if (c > best[i]) continue; if (c >= end) break; if (to.has(i) && prev[i]) { const e = c + onFoot(to.get(i)); if (e < end) { end = e; last = i; } }
    for (const l of N.adj[i] || []) { const s = l[2] && slow && slow.get(N.line[i]) || 1; if (s === Infinity) continue; const q = c + l[1] * s; if (q < best[l[0]]) { best[l[0]] = q; prev[l[0]] = [i, l]; push(q, l[0]); } }
  }
  if (last < 0) return null; const steps = []; let i = last; while (prev[i]) { steps.unshift([i, ...prev[i]]); i = prev[i][0]; } if (!steps.some(s => s[2][2])) return null;
  const pts = [A, N.S[i]], lines = [], share = new Map(); let min = onFoot(far(A, N.S[i])) + onFoot(to.get(last)), ride = 0;
  for (const [, p, l] of steps) { min += l[1]; if (l[2]) { ride += l[1]; const g = unpack(l[2][0][2], 1e4); if (l[2][1]) g.reverse(); pts.push(...g); const nm = RAIL.l[N.line[p]][1]; share.set(nm, (share.get(nm) || 0) + lengthOf(g)); if (lines[lines.length - 1] !== N.line[p]) lines.push(N.line[p]); } else if (l[0] < N.hubs) pts.push(N.S[l[0]]); }
  pts.push(B); return { pts, min, ride, km: lengthOf(pts), key: lines.map(l => RAIL.l[l][0]).join(), lines, main: [...share].sort((x, y) => y[1] - x[1])[0][0], walk: Math.max(far(A, N.S[i]), to.get(last)) };
}
/** The quickest way by rail, or with all set, up to three different ones, quickest first. */
const BY_RAIL = new Map();
function railways(a, b, all) {
  const id = [a.la, a.lo, b.la, b.lo].map(v => v.toFixed(5)).join(); let e = BY_RAIL.get(id); if (!e) { if (BY_RAIL.size > 600) BY_RAIL.clear(); BY_RAIL.set(id, e = { l: [railway(a, b)].filter(Boolean) }); }
  if (!all || e.all || !e.l.length) return e.l; e.all = true;
  const r = e.l[0], ban = (is, k) => new Map(is.map(i => [i, k])), fast = i => RAIL.l[i][3] === 2, used = [...new Set(r.lines)], quick = used.filter(fast), l = [r], d = far([a.la, a.lo], [b.la, b.lo]);
  const other = (p, q) => { const x = p.pts.slice(1, -1), y = q.pts.slice(1, -1); return Math.max(apart(thinKm(x, .1), q.pts), apart(thinKm(y, .1), p.pts)) > Math.max(.15, d * .008); };
  for (const s of [...quick.map(i => ban([i], Infinity)), ...(quick.length ? [ban(RAIL.l.map((_, i) => i).filter(fast), Infinity)] : []), ban(used, 1.8), ban(used, 5)]) { if (l.length > 3) break; const q = railway(a, b, s); if (q && q.km < r.km * 1.6 + 8 && q.min < r.min * 3 + 20 && l.every(o => other(o, q))) l.push(q); }
  return e.l = [r, ...l.slice(1).sort((x, y) => x.min - y.min).slice(0, 2)];
}
const lineNames = r => r.lines.map(i => RAIL.l[i][1]).filter((n, i, l) => n !== l[i - 1]);
/** How far a recording lies from a route, on average, in km. */
function apart(rec, pts) { const m = thinKm(pts, .03).map(flatM); let s = 0; for (const q of rec) { const [x, y] = flatM(q); let d = Infinity; for (let i = 1; i < m.length; i++) { const [ax, ay] = m[i - 1], dx = m[i][0] - ax, dy = m[i][1] - ay, l = dx * dx + dy * dy, t = l ? clamp(((x - ax) * dx + (y - ay) * dy) / l) : 0; d = Math.min(d, Math.hypot(x - ax - t * dx, y - ay - t * dy)); } s += d; } return s / rec.length; }

// ---- one leg ----
const brief = s => s ? s.length + s.slice(0, 24) + s.slice(-24) : ''; // enough to notice a change
const LEGS = new Map(), ROADS = { car: 'c', bus: 'c', walk: 'f', bike: 'b' };
const legId = (a, b) => [a.la, a.lo, b.la, b.lo, b.by, b.rail, Math.round((t0(b) - tEnd(a)) / 6e4), brief(b.road), brief(b.rec)].join('~'), tEnd = s => s.photos.length ? s.photos[s.photos.length - 1].t : 0;
/** Already worked out, or undefined. */
const legKnown = (a, b) => placed(a) && placed(b) ? LEGS.get(legId(a, b)) : { by: b.by || '', pts: null, km: 0 };
function leg(a, b) {
  const id = placed(a) && placed(b) ? legId(a, b) : null; if (!id) return legKnown(a, b); let r = LEGS.get(id); if (!r) { if (LEGS.size > 3000) LEGS.clear(); LEGS.set(id, r = work(a, b)); } return r;
}
function work(a, b) {
  const by = b.by || '', d = km(a.la, a.lo, b.la, b.lo), plain = { by, pts: null, km: d }; if (by === 'plane' || by === 'ferry' || d < .05) return plain;
  const rec = pathOf(b.rec, a, b), mid = rec && rec.slice(1, -1), path = (src, pts) => ({ by, src, pts, km: lengthOf(pts) }), train = (r, guess) => ({ by: 'train', guess, src: 'rail', pts: r.pts, km: r.km, key: r.key, lines: lineNames(r), main: r.main });
  if (by === 'train' || (!by && d > 1.2)) {
    const l = railways(a, b, !!(mid || b.rail)), fits = mid ? l.map(r => apart(mid, r.pts)) : null, i = fits ? fits.indexOf(Math.min(...fits)) : 0;
    if (by) { const r = l.find(q => q.key === b.rail) || l[i]; return r ? train(r) : rec ? path('rec', rec) : plain; }
    if (mid) { if (l.length && fits[i] < .3) return train(l[i], true); }
    else if (l.length) { const r = l[0], had = (t0(b) - tEnd(a)) / 6e4; if (r.walk <= Math.min(4, 2 + d * .05) && r.min < d * 17 * .9 && r.km < d * 4 + 5 && r.ride * .6 < had + 10) return train(r, true); }
  }
  if (rec) return path('rec', rec); const want = ROADS[by]; const road = b.road && (!want || b.road[0] === want) && pathOf(b.road, a, b); return road ? path('road', road) : plain;
}
const legsOf = trip => trip.stops.map((s, j) => j ? leg(trip.stops[j - 1], s) : null);
/** Legs that could follow a road but don't yet. */
function roadsToFind(trip) {
  const out = []; trip.stops.forEach((b, j) => { const a = trip.stops[j - 1]; if (!j || !placed(a) || !placed(b)) return; const r = leg(a, b), d = km(a.la, a.lo, b.la, b.lo); if (r.pts || r.by === 'train' || r.by === 'plane' || r.by === 'ferry' || d < .15) return; const m = ROADS[r.by] || (d < 2 ? 'f' : 'c'), q = s => [+s.la.toFixed(3), +s.lo.toFixed(3)]; out.push({ j, id: b.id, m, a: q(a), b: q(b) }); }); return out;
}
/** Take in an answer from the road service. Returns false if it is no use. */
function takeRoad(trip, q, answer) {
  const j = trip.stops.findIndex(s => s.id === q.id), a = trip.stops[j - 1], b = trip.stops[j], r = answer && answer.code === 'Ok' && answer.routes && answer.routes[0]; if (!r || !a || !b || !placed(a) || !placed(b) || typeof r.geometry !== 'string') return false;
  const p = unpack(r.geometry, 1e5), d = km(a.la, a.lo, b.la, b.lo); if (p.length < 2 || p.some(q => !(Math.abs(q[0]) <= 90 && Math.abs(q[1]) <= 180)) || lengthOf(p) > d * 6 + 5) return false;
  const s = pathText(q.m, p); if (!pathOf(s, a, b)) return false; b.road = s; return true;
}
/** Add recorded paths between the stops, and only between them. Returns how many legs got one. */
function addRecorded(trip, tl) {
  if (!tl || !(tl.p || []).length) return 0; const P = tl.sorted ||= [...tl.p, ...(tl.v || []).flatMap(([a, b, la, lo]) => [[a, la, lo], [b, la, lo]])].sort((x, y) => x[0] - y[0]); let n = 0;
  const first = t => { let a = 0, b = P.length; while (a < b) { const m = a + b >> 1; P[m][0] < t ? a = m + 1 : b = m; } return a; };
  trip.stops.forEach((b, j) => {
    const a = trip.stops[j - 1]; if (!j || !placed(a) || !placed(b) || pathOf(b.rec, a, b)) return; const d = km(a.la, a.lo, b.la, b.lo), s = tEnd(a), e = t0(b); if (d < .15 || e <= s) return;
    const l = []; for (let i = first(s); i < P.length && P[i][0] <= e; i++) { const p = P[i], q = l[l.length - 1]; if (q && far([q[1], q[2]], [p[1], p[2]]) > .3 + (p[0] - q[0]) / 36e5 * 400) continue; if (!q || q[1] !== p[1] || q[2] !== p[2]) l.push(p); }
    const pts = l.map(p => [p[1], p[2]]), all = [[a.la, a.lo], ...pts, [b.la, b.lo]]; if (pts.length < 3 || lengthOf(all) > d * 6 + 10) return; for (let i = 1; i < all.length; i++) if (far(all[i - 1], all[i]) > Math.max(1.2, d * .4)) return;
    b.rec = pathText('r', all); n++;
  }); return n;
}
if (typeof module !== 'undefined') module.exports = { unpack, packed, railway, railways, lineNames, leg, legKnown, legsOf, roadsToFind, takeRoad, addRecorded, pathOf, lengthOf, apart };
