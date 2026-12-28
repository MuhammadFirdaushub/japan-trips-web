// Sharing one trip between two phones by sending a file back and forth. Pure logic, tested in tools/test-share.js.
// Every edit is stamped with its time, so either phone can work out what is newer without a server:
//   trip.m / stop.m  when each field was last edited      photo.m  when it was moved to its present stop
//   trip.gone        photos taken out, and when           photo.k  when a person chose to keep it after the other took it out
if (typeof module !== 'undefined') Object.assign(globalThis, require('./core.js'));
const FIELDS = { note: ['note'], by: ['by'], rail: ['rail'], road: ['road'], rec: ['rec'], place: ['name', 'ja', 'la', 'lo', 'set', 'guess'] };
const same = (a, b, keys) => keys.every(k => (a[k] || '') === (b[k] || ''));
const homes = t => new Map(t.stops.flatMap(s => s.photos.map(p => [p.f, s.id])));
/** Compare an edited trip with how it was, and stamp whatever changed. */
function stamp(old, trip, now) {
  trip.m = { ...(old || trip).m }; trip.gone = { ...(old || trip).gone }; if (!old) return trip;
  const was = homes(old), is = homes(trip); let any = false; const mark = (o, k) => { o[k] = now; any = true; };
  for (const k of ['name', 'cover']) if (!same(old, trip, [k])) mark(trip.m, k);
  for (const s of trip.stops) {
    const o = old.stops.find(q => q.id === s.id); s.m = { ...(o || s).m }; if (o) for (const k in FIELDS) if (!same(o, s, FIELDS[k])) mark(s.m, k);
    for (const p of s.photos) if (!was.has(p.f)) { any = true; delete trip.gone[p.f]; } else if (was.get(p.f) !== s.id) mark(p, 'm');
  }
  for (const f of was.keys()) if (!is.has(f)) mark(trip.gone, f);
  if (any) trip.at = now; return trip;
}
/** What goes in the file: nothing that only means something on this phone. */
function outgoing(t) { const c = JSON.parse(JSON.stringify(t)); for (const k of ['c', 'share', 'sent', 'at']) delete c[k]; for (const s of c.stops) for (const p of s.photos) delete p.i; return c; }
const newer = (a, b, ta = 0, tb = 0) => ta !== tb ? tb > ta : JSON.stringify(b) > JSON.stringify(a); // a tie must fall the same way on both phones
/** Bring the partner's copy into mine. Photos they took out are listed, not removed: that is for a person to say. */
function merge(mine, theirs) {
  const A = JSON.parse(JSON.stringify(mine)), B = JSON.parse(JSON.stringify(theirs)), info = { added: 0, changed: 0, removed: [] }, ga = A.gone || {}, gb = B.gone || {};
  const T = { ...A, m: { ...A.m }, gone: {}, stops: [] };
  for (const k of ['name', 'cover']) { const a = A.m?.[k] || 0, b = B.m?.[k] || 0; if (!same(A, B, [k]) && newer(A[k] ?? '', B[k] ?? '', a, b)) { T[k] = B[k]; if (k === 'name') info.changed++; } T.m[k] = Math.max(a, b); }
  const S = new Map(); for (const s of A.stops) S.set(s.id, { ...s, m: { ...s.m }, photos: [] });
  for (const s of B.stops) {
    const o = S.get(s.id); if (!o) { S.set(s.id, { ...s, m: { ...s.m }, photos: [] }); continue; }
    for (const k in FIELDS) {
      const ks = FIELDS[k], a = o.m[k] || 0, b = s.m?.[k] || 0, v = q => ks.map(x => q[x] || ''); o.m[k] = Math.max(a, b); if (same(o, s, ks)) continue;
      const take = k === 'place' && !!o.set !== !!s.set ? !!s.set : newer(v(o), v(s), a, b); // a place someone chose beats one worked out from photos
      if (take) { for (const x of ks) if (s[x] === undefined) delete o[x]; else o[x] = s[x]; info.changed++; }
    }
  }
  const pa = new Map(A.stops.flatMap(s => s.photos.map(p => [p.f, [p, s.id]]))), pb = new Map(B.stops.flatMap(s => s.photos.map(p => [p.f, [p, s.id]])));
  for (const f of new Set([...pa.keys(), ...pb.keys()])) {
    const a = pa.get(f), b = pb.get(f); let p, id;
    if (a && b) { const go = a[1] !== b[1] && newer(a[1], b[1], a[0].m, b[0].m); p = a[0]; id = go ? b[1] : a[1]; if (go) info.changed++; const m = Math.max(a[0].m || 0, b[0].m || 0), k = Math.max(a[0].k || 0, b[0].k || 0); if (m) p.m = m; if (k) p.k = k; }
    else if (a) { [p, id] = a; if ((gb[f] || 0) > (p.k || 0)) info.removed.push([f, gb[f]]); }
    else { [p, id] = b; if ((ga[f] || 0) > (p.k || 0)) { T.gone[f] = ga[f]; continue; } delete p.i; info.added++; }
    S.get(id).photos.push(p);
  }
  for (const g of [ga, gb]) for (const f in g) if (!pa.has(f) && !pb.has(f)) T.gone[f] = Math.max(T.gone[f] || 0, g[f]);
  T.stops = order([...S.values()]); [T.from, T.to] = span(T); return { trip: T, ...info };
}
function order(stops) { stops = stops.filter(s => s.photos.length); for (const s of stops) { s.photos.sort((a, b) => a.t - b.t || (a.f < b.f ? -1 : 1)); settle(s); } return stops.sort((a, b) => t0(a) - t0(b) || (a.id < b.id ? -1 : 1)); }
/** The answer to "your partner took these out": take them out here too, or keep them on both phones. */
function answer(trip, removed, out, now) {
  const m = new Map(removed); trip.gone ||= {};
  for (const s of trip.stops) s.photos = s.photos.filter(p => { if (!m.has(p.f)) return true; if (out) { trip.gone[p.f] = m.get(p.f); return false; } p.k = now; return true; });
  trip.stops = order(trip.stops); [trip.from, trip.to] = span(trip); if (!out) trip.at = now; return trip;
}
/** A file can hold anything, so rebuild the trip from only the parts we know, each checked. Returns null if it is not a trip. */
function clean(t) {
  const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', num = v => typeof v === 'number' && Number.isFinite(v), ID = /^[a-z0-9]{1,40}$/, F = /^[A-Za-z0-9-]{1,60}\.jpg$/, D8 = /^\d{4}-\d\d-\d\d$/;
  const times = (o, ok) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, v]) => ok(k) && num(v) && v > 0).slice(0, 5000)), seen = new Set(), ids = new Set();
  if (!t || typeof t !== 'object' || !ID.test(t.id) || !Array.isArray(t.stops)) return null;
  const at = o => num(o.la) && num(o.lo) && Math.abs(o.la) <= 90 && Math.abs(o.lo) <= 180 ? { la: o.la, lo: o.lo } : {};
  const stops = t.stops.slice(0, 1000).filter(s => s && ID.test(s.id) && !ids.has(s.id) && ids.add(s.id) && Array.isArray(s.photos)).map(s => ({
    id: s.id, name: str(s.name, 80), ja: str(s.ja, 80), note: str(s.note, 1000), by: /^[a-z]{0,12}$/.test(s.by) ? s.by : '', ...(/^\d[\d,]{0,300}$/.test(s.rail) ? { rail: s.rail } : {}), ...(/^[cfb]\|[?-~]{4,8000}$/.test(s.road) ? { road: s.road } : {}), ...(/^r\|[?-~]{4,8000}$/.test(s.rec) ? { rec: s.rec } : {}), ...at(s), set: s.set ? 1 : 0, guess: s.guess ? 1 : 0, m: times(s.m, k => k in FIELDS),
    photos: s.photos.filter(p => p && F.test(p.f) && !seen.has(p.f) && num(p.t) && Math.abs(p.t) < 4e12 && seen.add(p.f)).map(p => ({ f: p.f, t: p.t, r: num(p.r) && p.r > .05 && p.r < 20 ? p.r : 1, ...at(p), ...(p.src === 'timeline' ? { src: p.src } : {}), ...(num(p.m) ? { m: p.m } : {}), ...(num(p.k) ? { k: p.k } : {}), ...(num(p.i) ? { i: p.i } : {}) })),
  })).filter(s => s.photos.length).sort((a, b) => t0(a) - t0(b));
  const o = { id: t.id, name: str(t.name, 60) || 'Trip', stops, m: times(t.m, k => k === 'name' || k === 'cover'), gone: times(t.gone, k => F.test(k)) };
  for (const k of ['at', 'sent']) if (num(t[k])) o[k] = t[k]; if (t.share) o.share = 1; if (F.test(t.cover)) o.cover = t.cover; o.c = Number.isInteger(t.c) && t.c >= 0 ? t.c : 0;
  [o.from, o.to] = stops.length ? span(o) : [D8.test(t.from) ? t.from : '2000-01-01', D8.test(t.to) ? t.to : '2000-01-01']; return o;
}
if (typeof module !== 'undefined') module.exports = { stamp, outgoing, merge, answer, clean };
