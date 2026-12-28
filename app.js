// Screens. Data lives in D and is saved through Phone.save after every change.
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, m => '&#' + m.charCodeAt(0) + ';');
const root = $('#app'), calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
let D = { v: 1, trips: [] }, TL = null;
try { const j = Phone.load(); if (j) D = { ...D, ...JSON.parse(j) }; } catch { }
try { TL = JSON.parse(Phone.timeline() || 'null'); } catch { }
function save() { if (!Phone.save(JSON.stringify(D))) toast('Could not save. Is the phone’s storage full?'); }
function toast(s) { $('.toast')?.remove(); const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.textContent = s; root.append(e); setTimeout(() => e.remove(), 3500); }
const fileName = s => s.replace(/[^\p{L}\p{N} &-]/gu, '').trim().slice(0, 50) || 'Japan trip';
const plain = p => p.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const colorOf = t => COLORS[t.c % COLORS.length], vars = t => `--tc:${colorOf(t)[0]};--td:${colorOf(t)[1]}`;
const cover = t => t.cover && t.stops.some(s => s.photos.some(p => p.f === t.cover)) ? t.cover : t.stops.flatMap(s => s.photos)[0]?.f;
const latest = () => D.trips.slice().sort((a, b) => a.from < b.from ? 1 : -1);
function tints(only) { const m = {}; for (const t of D.trips) if (!only || t === only) for (const s of t.stops) if (placed(s)) { const p = prefOf(s.la, s.lo); if (p >= 0) m[p] = tint(colorOf(t)[0]); } return m; }

// ---- screens stack: each has an element and a way back ----
const stack = [];
function show(cls, html, back) { const e = document.createElement('section'); e.className = 'scr ' + cls; e.innerHTML = html; root.append(e); const s = { e, back }; stack.push(s); return s; }
function drop(s) { const i = stack.indexOf(s); if (i >= 0) { stack.splice(i, 1); s.e.remove(); s.gone && s.gone(); } }
window.goBack = () => { const s = stack[stack.length - 1]; if (!s) { if (open) { openTrip(null); return true; } return false; } s.back ? s.back() : drop(s); return true; };
function ask(title, text, buttons) {
  const s = show('dlg', `<div class="sheet" role="dialog" aria-modal="true"><h2>${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}${buttons.map((b, i) => `<button class="btn ${b[2] || 'w'}" data-i="${i}">${esc(b[0])}</button>`).join('')}</div>`);
  s.e.onclick = e => { if (e.target === s.e) return drop(s); const b = e.target.closest('[data-i]'); if (b) { drop(s); buttons[b.dataset.i][1]?.(); } }; $('button', s.e).focus({ preventScroll: true }); return s;
}
const heard = {}; window.onPhone = (n, d) => { if (/^(backedUp|restored|timeline|tripIn|tripSent|tripReady)$/.test(n)) busy(); const f = heard[n]; if (f) f(d); };
heard.error = m => { busy(); ask('That didn’t work', m, [['OK', null, '']]); };
heard.cancelled = () => busy(); heard.working = m => busy(m, 'Keep the app open.');
let wait = null; function busy(title, sub) { if (wait) { drop(wait); wait = null; } if (title) { wait = show('dlg', `<div class="sheet" role="status"><h2>${esc(title)}</h2><p>${esc(sub || '')}</p><div class="prog"><i></i></div></div>`, () => { }); } return wait; }

// ---- a canvas map you can drag and pinch ----
class MapBox {
  constructor(el, draw, moved) {
    this.el = el; this.draw = draw; const c = this.c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true'); el.prepend(c); this.x = c.getContext('2d', { alpha: false }); this.v = null; const P = new Map();
    c.addEventListener('pointerdown', e => { c.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.offsetX, e.offsetY]); cancelAnimationFrame(this.raf); });
    c.addEventListener('pointermove', e => {
      if (!P.has(e.pointerId) || !this.v) return; const was = [...P.values()].map(p => p.slice()); P.set(e.pointerId, [e.offsetX, e.offsetY]); const now = [...P.values()], v = this.v;
      const mid = a => a.length > 1 ? [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2] : a[0], d = a => Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1]) || 1, m = mid(was), n = mid(now);
      const k = now.length > 1 ? d(was) / d(now) : 1, u = clamp(v.u * k, .25, 60), wx = v.cx + (m[0] - this.w / 2) * v.u, wy = v.cy + (m[1] - this.h / 2) * v.u;
      this.v = { u, cx: clamp(wx - (n[0] - this.w / 2) * u, X(122), X(147)), cy: clamp(wy - (n[1] - this.h / 2) * u, Y(46), Y(23.5)) }; this.paint(); moved && moved();
    });
    for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, e => P.delete(e.pointerId));
    this.ro = new ResizeObserver(() => { this.size(); this.onsize ? this.onsize() : this.paint(); }); this.ro.observe(el); this.size();
  }
  size() { this.w = this.el.clientWidth; this.h = this.el.clientHeight; const r = Math.min(devicePixelRatio || 1, 2.5); this.c.width = this.w * r; this.c.height = this.h * r; this.r = r; }
  paint() { if (!this.v || !this.w) return; this.x.setTransform(this.r, 0, 0, this.r, 0, 0); this.draw(this.x, this.w, this.h, this.v); }
  go(to, ms = 750) {
    cancelAnimationFrame(this.raf); const a = this.v; if (!a || !ms || calm()) { this.v = to; return this.paint(); } const t0 = performance.now();
    const f = n => { const k = ease(clamp((n - t0) / ms)), u = a.u * (to.u / a.u) ** k, q = Math.abs(to.u / a.u - 1) < .05 ? k : (u - a.u) / (to.u - a.u); this.v = { u, cx: mix(a.cx, to.cx, q), cy: mix(a.cy, to.cy, q) }; this.paint(); if (k < 1) this.raf = requestAnimationFrame(f); }; this.raf = requestAnimationFrame(f);
  }
  end() { this.ro.disconnect(); cancelAnimationFrame(this.raf); }
}

// ---- home, and a trip opened from it ----
let open = null, act = 0;
const base = document.createElement('section'); base.className = 'scr'; root.append(base);
const world = new MapBox(base, paintWorld); world.onsize = () => { world.v = aim(); world.paint(); };
const ui = document.createElement('div'); base.append(ui); ui.addEventListener('click', tapped);
let tintNow = {};
function aim() {
  const w = world.w, h = world.h; if (open) { const q = open.stops.filter(placed).map(s => [X(s.lo), Y(s.la)]); if (!q.length) return { cx: X(137.5), cy: Y(37.5) + .3 * h * 15000 / w, u: 15000 / w }; const v = fit(q, w, h * .4, 60, 66, 2.2); v.cy += (h / 2 - h * .2 - 14) * v.u; return v; }
  const foot = $('.home', ui)?.offsetHeight || 230, H = h - foot; const far = Math.min(30, ...D.trips.flatMap(t => t.stops.filter(placed).map(s => s.la))), lo = far < 30 ? far - 1 : 30.2, tall = (45.6 - lo) * 1000, west = far < 27 ? 123.5 : far < 30 ? 126.5 : 128.7; const u = Math.max((X(146.3) - X(west)) / w, tall / Math.max(120, H - 80)); return { u, cx: X((146.3 + west) / 2), cy: Y((45.6 + lo) / 2) + (h / 2 - H / 2 - 24) * u };
}
/** Trace a trip's way on the map: real routes where they are known, straight lines where not. */
const thinned = new WeakMap();
function tripLine(c, t, px, u) {
  const e = 2 ** Math.floor(Math.log2(u)) * .7; let last = null; c.beginPath();
  t.stops.forEach((s, j) => {
    if (!placed(s)) return; const a = t.stops[j - 1], l = last && last === a && legKnown(a, s); last = s;
    if (l && l.pts) { let m = thinned.get(l); if (!m) thinned.set(l, m = {}); (m[e] ||= thin(l.pts.map(q => [X(q[1]), Y(q[0])]), e)).forEach(q => c.lineTo(...px(...q))); } else c.lineTo(...px(X(s.lo), Y(s.la)));
  });
}
/** Work out routes a little at a time, so the screen never freezes. */
let warming; function warm() {
  clearTimeout(warming); const todo = [...(open ? [open] : []), ...D.trips].flatMap(t => t.stops.map((s, j) => [t.stops[j - 1], s]).slice(1)).filter(([a, b]) => !legKnown(a, b)); let did = false;
  const step = () => { const end = performance.now() + 12; while (todo.length && performance.now() < end) { leg(...todo.shift()); did = true; } if (todo.length) { warming = setTimeout(step, 8); if (!open) return; } if (did && !world.busy) world.paint(); legUi(); }; warming = setTimeout(step, 30);
}
const roundKm = k => (k < 10 ? k.toFixed(1) : Math.round(k)) + ' km';
function legText(l) { const p = []; if (l.by) p.push(WAYS[l.by] || ''); if (l.lines) p.push(l.lines.length > 1 ? 'mostly ' + l.main : l.main); if (l.src === 'rec') p.push('as recorded'); p.push(roundKm(l.km)); return p.filter(Boolean).join(', '); }
const OSM = 'Roads © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>. <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noopener">Fix the map</a>';
function legUi() {
  if (!open) return; $$('.leg', ui).forEach(e => { const j = +e.dataset.j, a = open.stops[j - 1], b = open.stops[j], l = a && placed(a) && placed(b) && legKnown(a, b); e.textContent = l ? legText(l) : ''; });
  const box = $('.roads', ui); if (!box || open.stops.some((s, j) => j && !legKnown(open.stops[j - 1], s))) return; const n = roadsToFind(open).length, has = legsOf(open).some(l => l && l.src === 'road');
  box.innerHTML = (n ? (Phone.web ? '' : '<button class="btn w" data-do="roads">Find roads</button>') + `<p class="hint sync">${n} ${plural(n, 'leg')} by road or on foot still ${n > 1 ? 'use' : 'uses'} a simple curve.${Phone.web ? ' Your partner’s Android app can find the roads.' : ''}</p>` : '') + (has ? `<p class="hint sync">${OSM}</p>` : '');
}
function findRoads(t) {
  const q = roadsToFind(t), n = q.length; if (!n) return;
  ask('Find roads for this trip?', `This goes online. It sends the start and end of ${n} ${plural(n, 'leg')}, rounded to about 100 metres, to the free OpenStreetMap route service (routing.openstreetmap.de), which keeps a log. Your photos, notes, names and dates are never sent.`, [['Find roads', () => {
    const got = [], s = show('dlg', `<div class="sheet" role="status"><h2>Finding roads</h2><p>0 of ${n}</p><div class="prog"><i></i></div><button class="btn w">Stop</button></div>`, () => Phone.stopRoads()); $('button', s.e).onclick = () => Phone.stopRoads();
    heard.road = ([i, a]) => { got.push([q[i], a]); $('p', s.e).textContent = `${got.length} of ${n}`; $('.prog i', s.e).style.width = got.length / n * 100 + '%'; };
    heard.roadsDone = why => {
      drop(s); const now = D.trips.find(x => x.id === t.id); if (!now) return; const old = JSON.parse(JSON.stringify(now)); let k = 0; for (const [w, a] of got) try { if (takeRoad(now, w, JSON.parse(a))) k++; } catch { /* no use */ }
      if (k) { stamp(old, now, Date.now()); save(); legsOf(now); } refresh(); if (why) ask(k ? `Found ${k} of ${n} roads` : 'No roads found yet', why, [['OK', null, '']]); else toast(k === n ? `Found ${k === 1 ? 'the road' : `${k} roads`}.` : `Found ${k} of ${n} roads. The others keep the simple curve.`);
    };
    Phone.findRoads(JSON.stringify(q.map(x => [x.m, x.a, x.b])));
  }, 'c'], ['Cancel']]);
}
function paintWorld(c, w, h, v) {
  const px = toPx(v, w, h); drawMap(c, w, h, v, { tint: tintNow }); c.save(); c.lineCap = c.lineJoin = 'round';
  if (open) {
    const P = open.stops.map(s => placed(s) ? px(X(s.lo), Y(s.la)) : null), S = spread(P, 44), col = colorOf(open)[0]; if (v.u < 12) drawLabels(c, w, h, v, S.concat(P));
    tripLine(c, open, px, v.u); c.strokeStyle = col; c.lineWidth = 3; c.stroke();
    P.forEach((p, i) => { if (!p) return; if (Math.hypot(p[0] - S[i][0], p[1] - S[i][1]) > 6) { poly(c, [p, S[i]]); c.strokeStyle = INK; c.lineWidth = 1; c.stroke(); } c.beginPath(); c.arc(p[0], p[1], 4, 0, 7); c.fillStyle = '#fff'; c.fill(); c.strokeStyle = col; c.lineWidth = 3; c.stroke(); const b = $(`.pin[data-j="${i}"]`, ui); if (b) { b.style.left = S[i][0] + 'px'; b.style.top = S[i][1] + 'px'; b.style.display = S[i][1] > h * .4 - 10 ? 'none' : ''; } });
  } else {
    const all = latest().map(t => ({ t, p: t.stops.filter(placed).map(s => px(X(s.lo), Y(s.la))) })).filter(q => q.p.length), dots = all.flatMap(q => q.p), used = [], bottom = h - ($('.home', ui)?.offsetHeight || 0) - 6;
    const top = $('.title', ui); if (top) used.push([0, 0, top.offsetWidth + 20, 84]);
    $$('.lab', ui).forEach(e => { const q = all.find(o => o.t.id === e.dataset.id); if (!q) { e.style.display = 'none'; return; }
      const m = [0, 1].map(i => q.p.reduce((a, p) => a + p[i], 0) / q.p.length), bw = e.offsetWidth || 120, bh = e.offsetHeight || 46; let best = null;
      for (const r of [52, 84, 120, 165]) for (let a = 0; a < 12; a++) { const x = clamp(m[0] + Math.cos(a * .5236) * (r + bw * .35), bw / 2 + 6, w - bw / 2 - 6), y = m[1] + Math.sin(a * .5236) * r; if (y - bh / 2 < 6 || y + bh / 2 > bottom) continue; const R = [x - bw / 2 - 4, y - bh / 2 - 4, x + bw / 2 + 4, y + bh / 2 + 4]; const hit = used.reduce((n, o) => n + Math.max(0, Math.min(R[2], o[2]) - Math.max(R[0], o[0])) * Math.max(0, Math.min(R[3], o[3]) - Math.max(R[1], o[1])), 0), cov = dots.filter(d => d[0] > R[0] && d[0] < R[2] && d[1] > R[1] && d[1] < R[3]).length; const cost = hit * 5 + cov * 900 + Math.hypot(x - m[0], y - m[1]); if (!best || cost < best[0]) best = [cost, x, y, R, hit]; }
      if (!best || best[4] > 200 || m[0] < 0 || m[0] > w || m[1] > bottom || m[1] < 0) { e.style.display = 'none'; return; } used.push(best[3]); e.style.display = ''; e.style.left = best[1] + 'px'; e.style.top = best[2] + 'px'; poly(c, [m, [best[1], best[2]]]); c.strokeStyle = INK; c.lineWidth = 1; c.stroke(); });
    for (const { t, p } of all.reverse()) { const col = colorOf(t)[0]; c.strokeStyle = col; c.lineWidth = 3; tripLine(c, t, px, v.u); c.stroke(); for (const q of p) { c.beginPath(); c.arc(q[0], q[1], 3.5, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2.5; c.stroke(); } }
  }
  c.restore();
}
function home() {
  const L = latest(), n = D.trips.reduce((a, t) => a + t.stops.length, 0);
  ui.innerHTML = `<div class="title"><h1>Japan</h1><p>${L.length ? `${L.length} ${plural(L.length, 'trip')}, ${n} ${plural(n, 'stop')}` : ''}</p></div><button class="round menu" data-do="menu">More</button>`
    + L.slice(0, 9).map(t => `<button class="lab" style="${vars(t)}" data-id="${t.id}" data-do="trip"><b>${esc(t.name)}</b><span>${MON[+t.from.slice(5, 7) - 1]} ${t.from.slice(0, 4)}</span></button>`).join('')
    + `<div class="home">${L.length ? `<div class="cards">${L.map(t => `<button class="card" style="${vars(t)}" data-id="${t.id}" data-do="trip">${cover(t) ? `<img src="t/${cover(t)}" alt="">` : '<i></i>'}<b>${esc(t.name)}</b><span>${niceRange(...span(t))}</span></button>`).join('')}</div><div class="pair"><button class="btn" data-do="new">New trip</button><button class="btn w" data-do="playlast"><i class="tri"></i>Play latest</button></div>`
      : `<div class="empty"><h2>Put your first trip on the map</h2><p>Choose the dates, pick your best photos, and they become a journey you can play.</p><button class="btn" data-do="new">New trip</button><button class="btn w" data-do="open" style="margin-top:10px">Open a trip your partner sent</button></div>`}</div>`;
  tintNow = tints();
}
function tripUi(t) {
  let d = '', n = 0; ui.innerHTML = t.stops.map((s, j) => placed(s) ? `<button class="pin" style="${vars(t)}" data-j="${j}" data-do="pin" aria-label="${esc(s.name)}">${j + 1}</button>` : '').join('')
    + `<button class="round back" data-do="back">All trips</button><div class="story" style="${vars(t)}"><div class="hd"><h2>${esc(t.name)}</h2><p>${niceRange(...span(t))}, ${t.stops.length} ${plural(t.stops.length, 'stop')}</p>${t.stops.length ? '<button class="btn c" data-do="play"><i class="tri"></i>Play the journey</button>' : ''}</div>`
    + t.stops.map((s, j) => { const q = dayOf(t0(s)), h = q !== d ? (d = q, `<div class="day">Day ${++n}, ${niceDay(q)}</div>`) : ''; const k = s.photos.length; return h + `<div class="stop"><span class="num">${j + 1}</span>${j ? `<p class="leg" data-j="${j}"></p>` : ''}<h3>${esc(s.name) || 'Place not set'}</h3>${s.ja ? `<p class="ja" lang="ja">${esc(s.ja)}</p>` : ''}${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}<div class="phs n${k}">${s.photos.map((p, i) => `<button class="ph" data-j="${j}" data-p="${i}" data-do="photo" aria-label="Open photo ${i + 1}"><img loading="lazy" src="${i && k > 2 ? 't' : 'p'}/${p.f}" alt=""></button>`).join('')}</div></div>`; }).join('')
    + `<div class="tail"><div class="roads"></div>${t.stops.length ? '<button class="btn w" data-do="film">Save as video</button>' : ''}<button class="btn w" data-do="edit">Edit trip</button>${t.stops.length ? `<button class="btn w" data-do="send">${t.share ? 'Send to your partner' : 'Share with your partner'}</button>${t.share ? `<p class="hint sync">${unsent(t) ? 'You have changes your partner hasn’t got yet.' : 'You haven’t changed anything since you last sent or opened it.'}</p>` : ''}` : ''}</div></div>`;
  const st = $('.story', ui); st.addEventListener('scroll', () => { let k = 0; const m = st.scrollTop + st.clientHeight * .45; $$('.stop', st).forEach((e, j) => { if (e.offsetTop < m) k = j; }); if (k !== act) { act = k; mark(); } }, { passive: true }); act = 0; mark(); tintNow = tints(t);
}
const mark = () => $$('.pin', ui).forEach(p => p.classList.toggle('act', +p.dataset.j === act));
function openTrip(t, still) { open = t; t ? tripUi(t) : home(); world.go(aim(), still ? 0 : 750); legUi(); warm(); }
function refresh() { if (open && !D.trips.includes(open)) open = null; openTrip(open, true); }
function tapped(e) {
  const b = e.target.closest('[data-do]'); if (!b) return; const w = b.dataset.do;
  if (w === 'trip') openTrip(D.trips.find(t => t.id === b.dataset.id)); else if (w === 'back') openTrip(null); else if (w === 'menu') menu(); else if (w === 'new') newTrip(); else if (w === 'open') openFile(); else if (w === 'play') play(open);
  else if (w === 'playlast') { const t = latest().find(q => q.stops.length); if (t) { openTrip(t, true); play(t); } } else if (w === 'edit') edit(open); else if (w === 'send') send(open); else if (w === 'film') film(open); else if (w === 'roads') findRoads(open);
  else if (w === 'pin') { const s = $$('.stop', ui)[b.dataset.j]; $('.story', ui).scrollTo({ top: s.offsetTop - 10, behavior: calm() ? 'auto' : 'smooth' }); }
  else if (w === 'photo') { const s = open.stops[b.dataset.j], x = show('box', `<div class="roll">${s.photos.map(p => `<img loading="lazy" src="p/${p.f}" alt="">`).join('')}</div><p>${esc([s.name, s.note].filter(Boolean).join('. '))}</p><button class="round">Close</button>`); const r = $('.roll', x.e); r.scrollLeft = b.dataset.p * r.clientWidth; $('.round', x.e).onclick = () => drop(x); }
}

// ---- playing ----
function play(trip) {
  const s = show('play', `<button class="tap" aria-label="Pause or play"></button><button class="round back">Close</button><div class="fin" style="${vars(trip)}"><h2>${esc(trip.name)}</h2><dl>${stats(trip).map(q => `<div><dt>${q[0]}</dt><dd>${q[1]}</dd></div>`).join('')}</dl><button class="btn c again"><i class="tri"></i>Play again</button><button class="btn w film">Save as video</button></div><div class="ctl" style="${vars(trip)}"><div class="segs">${trip.stops.map((q, j) => `<button data-j="${j}" aria-label="Go to stop ${j + 1}, ${esc(q.name)}"><i><b></b></i></button>`).join('')}</div><div class="btns"><button class="pv">Back</button><button class="pp">Pause</button><button class="nx">Next</button></div></div>`);
  const tn = tints(trip), pics = new Pictures(900), bars = $$('.segs b', s.e), fin = $('.fin', s.e); let J, t = 0, on = true, last = 0, have = -1, raf, hold = true;
  const m = new MapBox(s.e, () => { }); m.c.style.pointerEvents = 'none';
  const build = () => { const k = J ? t / J.total : 0; J = new Journey(trip, m.w, m.h, 98); t = k * J.total; }; m.onsize = build; build();
  const set = v => { on = v; Phone.awake(v); $('.pp', s.e).textContent = v ? 'Pause' : t >= J.total ? 'Replay' : 'Play'; };
  const jump = q => { t = q; fin.classList.remove('on'); set(true); };
  const frame = n => {
    raf = requestAnimationFrame(frame); const dt = Math.min(50, n - (last || n)); last = n; if (on && !hold) t = Math.min(J.total, t + dt);
    const a = J.at(t); if (a.j !== have) { have = a.j; pics.want(filesAt(trip, have)); }
    m.x.setTransform(m.r, 0, 0, m.r, 0, 0); drawJourney(m.x, J, t, f => pics.get(f), { tint: tn, quiet: 1 });
    bars.forEach((b, j) => { const k = a.k === 'end' || j < a.j || (j === a.j && a.k === 'leg') ? 1 : j === a.j && a.k === 'stop' ? a.e / a.g.d : 0; b.style.transform = `scaleX(${k})`; });
    if (a.k === 'end' && a.stats === 1) fin.classList.add('on'); if (t >= J.total && on) set(false);
  };
  // give the first pictures a moment, but never wait long
  Promise.race([pics.want(filesAt(trip, 0)), new Promise(r => setTimeout(r, 1500))]).then(() => { hold = false; }); have = 0; raf = requestAnimationFrame(frame); set(true);
  s.gone = () => { cancelAnimationFrame(raf); m.end(); pics.want([]); Phone.awake(false); heard.paused = keepDraft; }; heard.paused = () => { if (on) set(false); };
  const toggle = () => t >= J.total ? jump(0) : set(!on);
  s.e.onclick = e => { const b = e.target.closest('button'); if (!b) return; const a = J.at(t); if (b.matches('.back')) drop(s); else if (b.matches('.pp,.tap')) toggle(); else if (b.matches('.again')) jump(0); else if (b.matches('.film')) { drop(s); film(trip); } else if (b.dataset.j) jump(J.startOf(+b.dataset.j)); else if (b.matches('.nx')) { if (a.k !== 'end') jump(J.startOf(a.k === 'intro' ? 0 : a.j + 1)); } else if (b.matches('.pv')) jump(a.k === 'end' ? J.startOf(trip.stops.length - 1) : a.k === 'stop' && a.e < 1500 ? J.startOf(a.j - 1) : J.startOf(a.j)); };
}
async function film(trip) {
  let stop = false; const s = show('dlg', `<div class="sheet" role="status"><h2>Making your video</h2><p>Keep the app open. <span>0%</span></p><div class="prog"><i></i></div><button class="btn w">Cancel</button></div>`, () => { stop = true; }); $('button', s.e).onclick = () => { stop = true; }; Phone.awake(true);
  try {
    const buf = await makeFilm(trip, tints(trip), k => { $('.prog i', s.e).style.width = k * 100 + '%'; $('span', s.e).textContent = Math.round(k * 100) + '%'; return !stop; });
    if (!buf) return drop(s);
    heard.videoSaved = u => { drop(s); ask('Your video is ready', Phone.web ? 'Tap Share to send it. To keep it on this iPhone, choose Save Video.' : 'It’s in your gallery, in the Japan Trips folder.', [['Share', () => Phone.share(u), 'c'], ['Done']]); }; heard.videoFailed = m => { drop(s); heard.error(m); };
const name = fileName(trip.name);
    if (buf === true) return Phone.filmDone(name);
    const b = new Uint8Array(buf), n = 3 * 65536;
    for (let i = 0; i < b.length; i += n) { let q = ''; const p = b.subarray(i, i + n); for (let k = 0; k < p.length; k += 8192) q += String.fromCharCode(...p.subarray(k, k + 8192)); if (!Phone.videoPart(btoa(q), i === 0)) throw new Error('The phone’s storage may be full.'); }
    Phone.videoDone(name);
  } catch (e) { drop(s); heard.error(e.message || 'The video could not be made.'); } finally { Phone.awake(false); }
}

// ---- new trip: dates, then photos ----
const iso = d => dayOf(+d);
function newTrip() {
  const now = iso(Date.now()); const s = show('page', `<div class="bar"><button class="no">Cancel</button><h2>New trip</h2><button class="go">Next</button></div><div class="body"><label>Name<input id="nm" maxlength="60" placeholder="Kyoto in autumn" autocomplete="off"></label>${Phone.web ? '<p class="hint">Next, choose your best photos. The app reads the day and place from each one.</p>' : `<label>First day<input id="a" type="date" max="${now}" value="${iso(Date.now() - 2 * DAY)}"></label><label>Last day<input id="b" type="date" max="${now}" value="${now}"></label><p class="hint">Next you’ll see the photos you took on these days, and choose the best ones.</p>`}</div>`);
  $('.no', s.e).onclick = () => drop(s); if (!Phone.web) $('#a', s.e).onchange = e => { if ($('#b', s.e).value < e.target.value) $('#b', s.e).value = e.target.value; };
  $('.go', s.e).onclick = () => { const a = Phone.web ? now : $('#a', s.e).value, b = Phone.web ? now : $('#b', s.e).value; if (!a || !b) return toast('Choose both days first.'); if (b < a) return toast('The last day is before the first day.'); const t = { id: uid(), name: $('#nm', s.e).value.trim(), from: a, to: b, c: nextColor(), stops: [] }; pickPhotos(t, () => { drop(s); edit(t, true); }); };
}
function nextColor() { const n = COLORS.map((_, i) => D.trips.filter(t => t.c % COLORS.length === i).length); return n.indexOf(Math.min(...n)); }
function pickWeb(trip, done) {
  const s = show('page', `<div class="bar"><button class="no">Back</button><h2>Choose photos</h2><button style="visibility:hidden" tabindex="-1"></button></div><div class="body"><p class="hint">Pick the best few from each place. If you see <b>Options</b> while choosing, make sure <b>Location</b> is on, so the photos can place themselves on the map.</p><button class="btn pk">Choose photos</button><p class="hint" style="margin-top:14px">They’re copied into the app on this phone. Nothing is uploaded.</p></div>`);
  $('.no', s.e).onclick = () => drop(s); $('.pk', s.e).onclick = () => { receive(trip, s, done); Phone.pick(); };
}
function pickPhotos(trip, done) {
  if (Phone.web) return pickWeb(trip, done);
  const sel = new Set(), had = new Set(trip.stops.flatMap(s => s.photos.map(p => p.i)).filter(Boolean)); let list = [];
  const s = show('page', `<div class="bar"><button class="no">Back</button><h2>Choose photos</h2><button class="go" disabled>Add</button></div><div class="body"></div><div class="foot"><button class="btn w other">Choose from Google Photos</button></div>`), body = $('.body', s.e), go = $('.go', s.e);
  s.gone = () => { delete heard.found; delete heard.access; };
  const count = () => { go.disabled = !sel.size; go.textContent = sel.size ? 'Add ' + sel.size : 'Add'; };
  const load = () => {
    const a = Phone.access(); sel.clear(); count();
    if (a.startsWith('none')) { body.innerHTML = `<h2 style="font-size:24px;margin-bottom:8px">Let the app see your photos</h2><p class="hint">It needs this to find photos from your trip and read where each one was taken. Photos stay on this phone.</p><button class="btn allow">Allow photos</button><button class="btn w sets" style="margin-top:10px">Open phone settings</button>`; return; }
    body.innerHTML = '<p class="hint">Looking for photos…</p>'; Phone.find(dayStart(trip.from), dayStart(trip.to) + DAY - 1);
  };
  heard.access = load; heard.found = d => {
    list = d.filter(p => !/screenshot/i.test(p.b)); const a = Phone.access(); let h = '';
    if (a.startsWith('some')) h += '<div class="warn">You’ve shared only some photos with this app. <button class="allow">Share more photos</button></div>';
    if (!a.endsWith('+place')) h += '<div class="warn">Photo location is off, so photos can’t place themselves on the map. <button class="allow">Turn it on</button></div>';
    if (!list.length) h += `<h2 style="font-size:22px;margin-bottom:8px">No photos on this phone from ${niceRange(trip.from, trip.to)}</h2><p class="hint">If they’re only in Google Photos online, use the button below.</p>`;
    for (const q of [...new Set(list.map(p => dayOf(p.t)))]) { const l = list.filter(p => dayOf(p.t) === q); h += `<div class="dh"><span>${niceDay(q)}</span><button data-day="${q}">Select all ${l.length}</button></div><div class="grid">${l.map(p => `<button data-id="${p.id}" ${had.has(p.id) ? 'disabled class="old" aria-label="Already in this trip"' : 'aria-pressed="false" aria-label="Photo"'}><img loading="lazy" src="m/${p.id}" alt=""></button>`).join('')}</div>`; }
    body.innerHTML = h;
  };
  const flip = (b, v) => { const id = +b.dataset.id; v ? sel.add(id) : sel.delete(id); b.setAttribute('aria-pressed', v); };
  s.e.onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.matches('.no')) drop(s); else if (b.matches('.allow')) Phone.askAccess(); else if (b.matches('.sets')) Phone.settings();
    else if (b.dataset.day) { const l = $$('button:not(:disabled)', b.parentElement.nextElementSibling), v = !l.every(q => sel.has(+q.dataset.id)); l.forEach(q => flip(q, v)); count(); }
    else if (b.dataset.id) { flip(b, !sel.has(+b.dataset.id)); count(); }
    else if (b.matches('.other')) { ready(); Phone.pick(); } else if (b.matches('.go')) { ready(); busy('Adding photos'); Phone.bring(JSON.stringify(list.filter(p => sel.has(p.id)).map(p => [p.id, p.t]))); }
  };
  const ready = () => receive(trip, s, done);
  load();
}
function receive(trip, s, done) {
  heard.progress = ([i, n]) => { if (!wait) busy('Adding photos'); $('p', wait.e).textContent = `${i} of ${n}`; $('.prog i', wait.e).style.width = i / n * 100 + '%'; };
  heard.importFailed = heard.error;
  heard.imported = d => {
    busy(); const abroad = d.photos.filter(p => 'la' in p && !inJapan(p.la, p.lo)), have = trip.stops.flatMap(q => q.photos), twice = Phone.web ? d.photos.filter(p => have.some(q => q.t === p.t && q.r === p.r)) : [], ok = d.photos.filter(p => !abroad.includes(p) && !twice.includes(p)), out = d.photos.filter(p => !ok.includes(p)); if (out.length) Phone.remove(JSON.stringify(out.map(p => p.f)));
    const msg = [d.bad && `${d.bad} ${plural(d.bad, 'photo')} couldn’t be opened`, twice.length && `${twice.length} already in this trip`, abroad.length && `${abroad.length} ${plural(abroad.length, 'photo')} taken outside Japan ${abroad.length > 1 ? 'were' : 'was'} left out`].filter(Boolean).join('. ');
    if (ok.length) { trip.stops = trip.stops.length ? addPhotos(trip.stops, ok, TL) : toStops(ok, TL); drop(s); done(); } if (msg) toast(msg + '.');
  };
}

// ---- editing ----
let draft = null;
function keepDraft() { if (draft) { D.draft = draft; save(); } } heard.paused = keepDraft;
function edit(src, isNew) {
  const t = JSON.parse(JSON.stringify(src)); draft = { t, isNew: !!isNew }; keepDraft();
  const s = show('page', `<div class="bar"><button class="no">Cancel</button><h2>${isNew ? 'Check your stops' : 'Edit trip'}</h2><button class="go">Save</button></div><div class="body" style="${vars(t)}"></div>`, () => quit()), body = $('.body', s.e);
  const close = () => { draft = null; delete D.draft; save(); drop(s); Phone.sweep(); refresh(); Phone.takeOpened?.(); };
  const quit = () => ask(isNew ? 'Discard this trip?' : 'Discard your changes?', isNew ? 'The photos stay in your gallery.' : '', [[isNew ? 'Discard trip' : 'Discard changes', close, 'bad'], ['Keep editing']]);
  const draw = () => {
    const y = body.scrollTop, no = t.stops.filter(q => !placed(q)).length; let d = '', n = 0;
    body.innerHTML = `<label>Trip name<input data-k="name" maxlength="60" value="${esc(t.name)}" placeholder="Kyoto in autumn"></label>` + (no ? `<div class="warn"><b>${no} ${plural(no, 'stop')} ${no > 1 ? 'need' : 'needs'} a place.</b> These photos have no location saved in them. Tap each one to choose where it was.</div>` : '')
      + t.stops.map((q, j) => { const l = j && placed(q) && placed(t.stops[j - 1]) ? leg(t.stops[j - 1], q) : null; const k = dayOf(t0(q)), h = k !== d ? (d = k, `<div class="day" style="padding-left:0">Day ${++n}, ${niceDay(k)}</div>`) : ''; const tm = p => new Date(p.t + JST).toISOString().slice(11, 16), a = tm(q.photos[0]), b = tm(q.photos[q.photos.length - 1]);
        return h + `<div class="es ${placed(q) ? '' : 'no'}" data-j="${j}"><button class="where" data-a="where"><i>${j + 1}</i><span><b>${esc(q.name) || 'Where was this?'}</b>${a === b ? a : a + ' to ' + b}${placed(q) && q.guess && !q.set ? '. <span class="chk">Placed partly by time, please check</span>' : ''}</span></button><div class="row">${q.photos.map((p, i) => `<button data-a="ph" data-p="${i}" aria-label="Photo ${i + 1} options"><img loading="lazy" src="t/${p.f}" alt=""></button>`).join('')}</div><label>Note<input data-k="note" maxlength="200" value="${esc(q.note)}" placeholder="One line to remember it by"></label>${j ? `<label>How you got here<select data-k="by">${Object.entries(WAYS).map(([k, v]) => `<option value="${k}"${k === q.by ? ' selected' : ''}>${!k && l && l.guess ? 'Not set, looks like a train' : v}</option>`).join('')}</select></label>${l && l.by === 'train' && l.src === 'rail' ? `<button class="mini" data-a="rail">${esc(l.lines.length > 1 ? 'Mostly ' + l.main : l.main)}. Change route</button>` : l && l.src ? `<p class="hint" style="margin:0 0 8px;font-size:14px">${l.src === 'rec' ? 'Follows your recorded path' : 'Follows the road'}, ${roundKm(l.km)}</p>` : ''}${dayOf(t0(t.stops[j - 1])) === k ? '<button class="mini" data-a="join">Join with the stop above</button>' : ''}` : ''}</div>`; }).join('')
      + `<div style="display:grid;gap:10px;margin-top:20px"><button class="btn w" data-a="more">Add more photos</button>${t.share ? '<button class="btn w" data-a="unshare">Stop sharing this trip</button>' : ''}${isNew ? '' : '<button class="btn w" data-a="del" style="color:#b3261e">Delete trip</button>'}</div>`; body.scrollTop = y;
  };
  body.oninput = e => { const k = e.target.dataset.k; if (!k) return; const c = e.target.closest('.es'); (c ? t.stops[c.dataset.j] : t)[k] = e.target.value; };
  body.onchange = e => { if (e.target.dataset.k === 'by') { keepDraft(); draw(); } };
  const move = (q, p, to) => { q.photos.splice(q.photos.indexOf(p), 1); if (to) { to.photos.push(p); to.photos.sort((a, b) => a.t - b.t); settle(to); } if (q.photos.length) settle(q); t.stops = t.stops.filter(x => x.photos.length); };
  s.e.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; if (b.matches('.no')) return quit();
    if (b.matches('.go')) { const sp = span(t); [t.from, t.to] = sp; t.stops.forEach(q => { q.note = q.note.trim(); }); t.name = t.name.trim() || autoName(t); if (!t.stops.length) return toast('Add at least one photo first.'); addRecorded(t, TL); const i = D.trips.findIndex(q => q.id === t.id); stamp(D.trips[i] || null, t, Date.now()); if (i >= 0) D.trips[i] = t; else D.trips.push(t); open = t; return close(); }
    const a = b.dataset.a, j = +b.closest('.es')?.dataset.j, q = t.stops[j];
    if (a === 'where') choosePlace(t, j, r => { Object.assign(q, r, { set: 1, guess: 0 }); keepDraft(); draw(); });
    else if (a === 'rail') {
      const at = t.stops[j - 1], now = leg(at, q).key, l = railways(at, q, true), say = r => { const n = lineNames(r).map(x => x.replace(/^JR (?=.*Shinkansen)/, '')); return (n.length > 3 ? `${r.main} and ${n.length - 1} other lines` : n.join(', then ')) + `, ${roundKm(r.km)}`; };
      ask('Which train?', l.length > 1 ? 'Times aren’t checked. These are the likely ways between the two stops.' : 'This is the only likely train route the app found.', [...l.map(r => [(r.key === now ? '✓ ' : '') + say(r), () => { q.by = 'train'; q.rail = r.key; keepDraft(); draw(); }]), ['Cancel', null, '']]);
    }
    else if (a === 'join') { join(t.stops[j - 1], q); t.stops.splice(j, 1); draw(); }
    else if (a === 'more') pickPhotos(t, () => { keepDraft(); draw(); });
    else if (a === 'unshare') { delete t.share; draw(); toast('Tap Save to stop sharing. Your partner keeps the copy they have.'); }
    else if (a === 'del') ask('Delete this trip?', t.share ? 'Your partner keeps their copy. Photos they took will be gone from this phone.' : 'The original photos stay in your gallery.', [['Delete trip', () => { D.trips = D.trips.filter(x => x.id !== t.id); open = null; close(); }, 'bad'], ['Keep it']]);
    else if (a === 'ph') { const p = q.photos[b.dataset.p], i = +b.dataset.p, prev = t.stops[j - 1], next = t.stops[j + 1], day = dayOf(p.t); ask('This photo', '', [
      ['Use as trip cover', () => { t.cover = p.f; toast('Cover changed.'); }],
      i > 0 && ['Start a new stop from here', () => { const n = { id: uid(), photos: q.photos.splice(i), name: '', ja: '', note: '', by: '' }; settle(n); settle(q); t.stops.splice(j + 1, 0, n); draw(); }],
      prev && dayOf(t0(prev)) === day && ['Move to the stop above', () => { move(q, p, prev); draw(); }], next && dayOf(t0(next)) === day && ['Move to the stop below', () => { move(q, p, next); draw(); }],
      ['Remove from trip', () => { move(q, p); draw(); }, 'bad']].filter(Boolean)); }
  }; draw();
}
function autoName(t) { const n = {}; t.stops.forEach(s => { if (placed(s)) { const p = PREF[prefOf(s.la, s.lo)]; n[p] = (n[p] || 0) + 1; } }); const l = Object.keys(n).sort((a, b) => n[b] - n[a]).slice(0, 2).map(plain); return l.length ? l.join(' & ') : 'Trip in ' + MON[+t.from.slice(5, 7) - 1]; }

// ---- sharing: a file goes to the partner, theirs comes back and is merged ----
const unsent = t => (t.at || 0) > (t.sent || 0);
function send(t) {
  const go = () => {
    t.share = 1; heard.tripSent = () => { t.sent = Date.now(); save(); refresh(); };
    heard.tripReady = () => ask('The trip file is ready', 'Choose LINE, or any app you both use, and send it to your partner.', [['Send', () => Phone.shareTrip(), 'c'], ['Not now']]);
    save(); Phone.sendTrip(JSON.stringify({ app: 'japan-trips', v: 1, trip: outgoing(t) }), JSON.stringify(t.stops.flatMap(s => s.photos.map(p => p.f))), fileName(t.name));
  };
  t.share ? go() : ask('Share this trip?', 'Your partner gets their own copy of this trip only, with its photos, notes, exact places and the paths between them, and can edit it. You send it as a file, so it goes only where you send it.', [['Share this trip', go, 'c'], ['Cancel']]);
}
function openFile() { ask('Open a trip your partner sent', Phone.web ? 'In LINE, first save the file to Files on this iPhone. Then choose it here.' : 'Choose the trip file. If they sent it on LINE, save it from the chat first.', [['Choose the file', () => Phone.openTrip(), ''], ['Cancel']]); }
heard.opened = () => { if (draft) return toast('Save or cancel your editing, and the trip file will open next.'); while (stack.length) drop(stack[stack.length - 1]); Phone.takeOpened(); };
heard.tripIn = d => {
  let t = null; try { const j = typeof d === 'string' ? JSON.parse(d) : d; if (j.app === 'japan-trips') t = clean(j.trip); } catch { }
  if (!t || !t.stops.length) { Phone.sweep(); return heard.error('This is not a Japan Trips trip file.'); }
  const i = D.trips.findIndex(q => q.id === t.id), n = t.stops.flatMap(s => s.photos).length, now = Date.now();
  if (i < 0) return ask(t.name, `${niceRange(t.from, t.to)}. ${t.stops.length} ${plural(t.stops.length, 'stop')} and ${n} ${plural(n, 'photo')} from your partner.`, [['Add to my map', () => { t.share = 1; t.c = nextColor(); t.sent = now; delete t.at; D.trips.push(t); save(); openTrip(t); }, 'c'], ['Don’t add', () => Phone.sweep()]]);
  const mine = D.trips[i], had = unsent(mine), r = merge(mine, t); r.trip.share = 1; if (!had) r.trip.sent = now; D.trips[i] = r.trip; save(); openTrip(r.trip);
  const bits = [r.added && `${r.added} new ${plural(r.added, 'photo')}`, r.changed && `${r.changed} ${plural(r.changed, 'change')}`].filter(Boolean).join(' and ');
  if (!r.removed.length) { Phone.sweep(); return toast(bits ? `Merged ${bits} from your partner.` : 'You already had everything in this file.'); }
  const k = r.removed.length, done = out => { answer(r.trip, r.removed, out, Date.now()); if (!r.trip.stops.length) { D.trips = D.trips.filter(q => q !== r.trip); open = null; } save(); Phone.sweep(); refresh(); };
  const s = ask(`Your partner took out ${k} ${plural(k, 'photo')}`, `${bits ? `Merged ${bits}. ` : ''}Take ${k > 1 ? 'them' : 'it'} out of your copy too? No one’s own gallery is touched.`, [['Take out', () => done(true), 'bad'], ['Keep, and give back to my partner', () => done(false)]]);
  $('.sheet p', s.e).insertAdjacentHTML('afterend', `<div class="row">${r.removed.slice(0, 12).map(([f]) => `<button tabindex="-1" aria-hidden="true"><img src="t/${f}" alt=""></button>`).join('')}</div>`);
};

// ---- choosing a place: search, or slide the map under the marker ----
function choosePlace(t, j, done) {
  const q = t.stops[j], near = placed(q) ? q : t.stops.slice(0, j).reverse().find(placed) || t.stops.slice(j).find(placed); let pick = placed(q) ? { name: q.name, ja: q.ja } : null, own = false;
  const s = show('page', `<div class="bar"><button class="no">Back</button><h2>Where was this?</h2><button class="go">Use</button></div><div class="find"><input type="search" placeholder="Search, in English or 日本語" aria-label="Search for a place" autocomplete="off" enterkeyhint="search"></div><div class="body map" style="${vars(t)}"><svg class="cross" viewBox="0 0 34 44" aria-hidden="true"><path d="M17 43C7 28 2 23 2 16a15 15 0 0 1 30 0c0 7-5 12-15 27z" fill="${colorOf(t)[1]}" stroke="#fff" stroke-width="2"/><circle cx="17" cy="16" r="5" fill="#fff"/></svg><div class="res" hidden></div></div><div class="foot"><label style="margin:0">Name of this place<input class="nm" maxlength="60" placeholder="Drag the map, or search" value="${esc(q.name)}"></label></div>`);
  const nm = $('.nm', s.e), res = $('.res', s.e), inp = $('.find input', s.e), go = $('.go', s.e); let tm;
  const m = new MapBox($('.map', s.e), (c, w, h, v) => { drawMap(c, w, h, v, {}); drawLabels(c, w, h, v, [], true); }, () => { clearTimeout(tm); go.disabled = false; tm = setTimeout(() => { const la = LA(m.v.cy), lo = LO(m.v.cx); if (!own) { const [a, b] = nameFor(la, lo); pick = { name: a, ja: b }; nm.value = a; } else pick = { name: nm.value, ja: '' }; }, 180); });
  m.v = near ? { cx: X(near.lo), cy: Y(near.la), u: placed(q) ? 1 : 3 } : { cx: X(137.5), cy: Y(37), u: 15000 / m.w }; m.paint(); s.gone = () => m.end(); go.disabled = !placed(q);
  nm.oninput = () => { own = !!nm.value.trim(); if (pick) pick = { ...pick, ja: '' }; };
  inp.oninput = () => { const l = search(inp.value.trim()); res.hidden = !inp.value.trim(); res.scrollTop = 0; res.innerHTML = l.length ? l.map((p, i) => `<button data-i="${PLACES.indexOf(p)}"><b>${esc(p[0])}</b><span>${esc([p[1], plain(PREF[p[5]] || '')].filter(Boolean).join(', '))}</span></button>`).join('') : '<p>Nothing found. Search for the nearest station or town, then drag the map and type your own name.</p>'; };
  s.e.onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.matches('.no')) drop(s); else if (b.dataset.i) { const p = PLACES[b.dataset.i]; pick = { name: p[0], ja: p[1] }; own = false; nm.value = p[0]; inp.value = ''; inp.blur(); res.hidden = true; go.disabled = false; m.go({ cx: X(p[3]), cy: Y(p[2]), u: p[4] === 2 ? 3 : .6 }); m.to = [p[2], p[3]]; }
    else if (b.matches('.go')) { clearTimeout(tm); const at = m.to ? m.to : [LA(m.v.cy), LO(m.v.cx)]; if (!inJapan(...at)) return toast('That spot is outside Japan.'); const auto = nameFor(...at); drop(s); done({ la: at[0], lo: at[1], name: nm.value.trim() || auto[0], ja: nm.value.trim() === pick?.name ? pick.ja || '' : '' }); } };
  m.c.addEventListener('pointerdown', () => { m.to = null; });
}

// ---- more ----
function menu() {
  const n = D.trips.length; ask('Japan Trips', 'Your trips are kept only on this phone. Save a backup after each trip, so a lost phone doesn’t lose them.' + (Phone.web ? ' Deleting this app’s icon deletes its trips.' : ''), [
    ['Save a backup file', () => { if (!n) return toast('Add a trip first.'); heard.backedUp = k => { busy(); toast(`Backup saved with ${k} ${plural(k, 'photo')}.`); }; Phone.backup(`Japan Trips ${iso(Date.now())}.zip`); }, ''],
    ['Restore from a backup', () => { const go = () => { heard.restored = k => { D = { v: 1, trips: [], ...JSON.parse(Phone.load()) }; D.trips = D.trips.map(clean).filter(Boolean); delete D.draft; save(); open = null; refresh(); Phone.sweep(); toast(`Restored ${D.trips.length} ${plural(D.trips.length, 'trip')}.`); }; Phone.restore(); }; n ? ask('Replace the trips in this app?', `The backup will replace your ${n} current ${plural(n, 'trip')}.`, [['Choose backup file', go, 'bad'], ['Cancel']]) : go(); }],
    ['Open a trip your partner sent', openFile],
    !Phone.web && [TL ? 'Import a newer Google Maps Timeline' : 'Import Google Maps Timeline', () => ask('Google Maps Timeline', 'If Google Maps recorded where you went, your trips can follow your real path. It can also place photos that have no location. On your phone, open Settings, Location, Location services, Timeline, then Export Timeline data. Then choose that file here.', [['Choose Timeline file', () => { heard.timeline = d => { const x = typeof d === 'string' ? JSON.parse(d) : d; TL = x; const k = x.v.length + x.p.length; let n = 0; for (const t of D.trips) { const old = JSON.parse(JSON.stringify(t)), m = addRecorded(t, TL); if (m) { n += m; stamp(old, t, Date.now()); } } if (n) { save(); refresh(); } ask(k ? 'Timeline imported' : 'No Japan days in this file', k ? (n ? `${n} ${plural(n, 'leg')} in your trips now ${n > 1 ? 'follow' : 'follows'} your recorded path. ` : '') + 'New trips will use it for your path, and to place photos that have no location.' : 'The file was read, but it has no places in Japan.', [['OK', null, '']]); }; Phone.pickTimeline(); }, ''], ['Cancel']])],
    ['About and credits', () => ask('About', 'Map: Natural Earth. Roads: © OpenStreetMap contributors (ODbL), found by OSRM on the FOSSGIS server. Stations and railway tracks: station_database by Seo-4d696b75 (CC BY 4.0). Towns: GeoNames (CC BY 4.0). Lettering: Zen Kaku Gothic New (OFL). Video: mp4-muxer (MIT). ' + (Phone.web ? 'Your trips stay on this phone.' : 'This app goes online only when you tap Find roads.'), [['OK', null, '']])], ['Close']].filter(Boolean));
}

// ---- start ----
const start = D.draft; openTrip(null, true); Promise.all([400, 500, 700, 900].map(w => document.fonts.load(w + ' 14px Zen'))).catch(() => { }).then(() => { world.v = aim(); world.paint(); });
if (start && start.t && start.t.stops.length) edit(start.t, start.isNew); else Phone.sweep();
if (!draft) Phone.takeOpened?.();
