// What the Android side does for the app, done here with the browser: storage, photos, files and sharing.
(() => {
const NAME = /^[A-Za-z0-9-]{1,60}\.jpg$/, tell = (n, d) => window.onPhone && onPhone(n, d);
let mem = '', saving = Promise.resolve(), ready = null, isTrip = false, film = [], lock = null;
const oops = e => tell('error', e && e.name === 'QuotaExceededError' ? 'This iPhone is out of space for the app.' : e && e.message || 'Something went wrong.');
/** Ask for files. Must run straight from a tap. */
function choose(accept, multiple, then) {
  const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; i.multiple = multiple; i.hidden = true; document.body.append(i);
  i.onchange = () => { const l = [...i.files]; i.remove(); if (l.length) Promise.resolve(then(l)).catch(oops); }; i.oncancel = () => { i.remove(); tell('cancelled', ''); }; i.click();
}
async function shrink(img, max, q) {
  const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); c.width = c.height = 0; if (!b) throw new Error('no picture'); return new Uint8Array(await b.arrayBuffer());
}
async function bring(file) {
  const x = readExif(await file.arrayBuffer()), img = await createImageBitmap(file, { imageOrientation: 'from-image' }), f = crypto.randomUUID() + '.jpg', r = Math.round(img.width / img.height * 100) / 100;
  const big = await shrink(img, 2048, .88), small = await shrink(img, 480, .82); img.close(); await dbDo(['p', 't'], 'readwrite', (p, t) => { p.put(big, f); t.put(small, f); });
  const o = { f, t: x.t || file.lastModified, r }; if ('la' in x) { o.la = x.la; o.lo = x.lo; } return o;
}
async function pack(index, json, names) { const z = zipWriter(); z.add(index, new TextEncoder().encode(json)); for (const d of ['p', 't']) for (const n of names) { const b = await dbGet(d, n); if (b) z.add(d + '/' + n, b); } return z.done(); }
/** Read a file's index and take in its photos. Existing photos are left alone unless replace is set. */
async function unpack(file, index, word, replace) {
  const wrong = new Error('This is not a Japan Trips ' + word + ' file.'); let z; try { z = await zipReader(file); } catch { throw wrong; } if (!z.has(index)) throw wrong;
  const json = new TextDecoder().decode(await z.get(index)()); try { JSON.parse(json); } catch { throw wrong; } const have = new Set(replace ? [] : await dbDo(['p'], 'readonly', p => p.getAllKeys())); let n = 0;
  for (const [k, read] of z) { const m = k.match(/^([pt])\/(.+)$/); if (!m || !NAME.test(m[2]) || have.has(m[2])) continue; const b = await read(); await dbDo([m[1]], 'readwrite', s => { s.put(b, m[2]); }); if (m[1] === 'p') n++; }
  return [json, n];
}
async function give(file) {
  if (navigator.canShare?.({ files: [file] })) try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
}
const make = (title, job) => { tell('working', title); job().then(f => { ready = f; tell('tripReady', ''); }, oops); };
window.Phone = {
  web: true, load: () => mem, timeline: () => '', access: () => 'all+place',
  save(j) { mem = j; saving = saving.then(() => dbDo(['kv'], 'readwrite', k => { k.put(j, 'data'); })).catch(oops); return true; },
  pick: () => choose('image/*', true, async l => { const photos = []; let bad = 0; for (const [i, f] of l.entries()) { tell('progress', [i, l.length]); try { photos.push(await bring(f)); } catch (e) { if (e && e.name === 'QuotaExceededError') throw e; bad++; } } tell('progress', [l.length, l.length]); tell('imported', { photos, bad }); }),
  remove(j) { const l = JSON.parse(j); dbDo(['p', 't'], 'readwrite', (p, t) => l.forEach(f => { p.delete(f); t.delete(f); })).catch(oops); },
  sweep() { const j = mem; if (j) dbDo(['p'], 'readonly', p => p.getAllKeys()).then(l => { const x = l.filter(f => !j.includes(`"${f}"`)); if (x.length) return Phone.remove(JSON.stringify(x)); }).catch(oops); },
  backup(name) { isTrip = false; heard.tripReady = () => ask('Your backup is ready', 'Choose Save to Files, and pick iCloud Drive so it survives a lost phone.', [['Save it', () => Phone.shareTrip(), ''], ['Not now']]); make('Preparing your backup', async () => { await saving; return new File([await pack('data.json', mem, await dbDo(['p'], 'readonly', p => p.getAllKeys()))], name, { type: 'application/zip' }); }); },
  restore: () => choose('', false, async ([f]) => { tell('working', 'Restoring your trips'); const [j, n] = await unpack(f, 'data.json', 'backup', true); if (!Array.isArray(JSON.parse(j).trips)) throw new Error('This is not a Japan Trips backup file.'); Phone.save(j); await saving; tell('restored', n); }),
  sendTrip(json, names, title) { isTrip = true; make('Preparing the trip file', async () => new File([await pack('trip.json', json, JSON.parse(names))], title + '.zip', { type: 'application/zip' })); },
  shareTrip() { const f = ready; if (!f) return; give(f); if (isTrip) tell('tripSent', ''); },
  openTrip: () => choose('', false, async ([f]) => { tell('working', 'Opening the trip'); tell('tripIn', (await unpack(f, 'trip.json', 'trip', false))[0]); }),
  async awake(on) { try { if (on) lock ||= await navigator.wakeLock.request('screen'); else { const l = lock; lock = null; await l?.release(); } } catch { lock = null; } },
  filmStart: () => false, filmFrame: () => false, filmStop() { },
  videoPart(s, first) { if (first) film = []; film.push(Uint8Array.from(atob(s), c => c.charCodeAt(0))); return true; },
  videoDone(name) { ready = new File(film, name + '.mp4', { type: 'video/mp4' }); film = []; tell('videoSaved', ''); },
  share() { if (ready) give(ready); },
};
document.addEventListener('visibilitychange', () => { if (document.hidden) { lock = null; tell('paused', ''); } });

(async () => {
  const say = (h, p) => { document.querySelector('#app').innerHTML = `<div class="setup"><img src="icon.png" alt=""><h1>${h}</h1>${p}</div>`; };
  // An iPhone keeps Safari's storage apart from the icon's, so trips made in Safari would seem to vanish. Only start from the icon.
  if (navigator.standalone === false) { navigator.serviceWorker?.register('sw.js'); return say('Put Japan Trips on your Home Screen', '<ol><li>In Safari, tap <b>Share</b>. You may find it behind the <b>•••</b> button.</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open <b>Japan Trips</b> from the new icon.</li></ol><p>Your trips and photos stay on this iPhone. Keep the icon: deleting it deletes your trips.</p>'); }
  try {
    const sw = navigator.serviceWorker; await sw.register('sw.js'); await sw.ready;
    if (!sw.controller) await new Promise((ok, no) => { sw.addEventListener('controllerchange', ok, { once: true }); setTimeout(no, 8000); });
    navigator.storage?.persist?.().catch(() => { }); mem = await dbGet('kv', 'data') || '';
    await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'app.js'; s.onload = ok; s.onerror = no; document.body.append(s); });
  } catch { say('Japan Trips couldn’t start', '<p>The first time, it needs the internet for a moment. Check your connection, then try again.</p><button class="btn">Try again</button>'); document.querySelector('.setup .btn').addEventListener('click', () => location.reload()); }
})();
})();
