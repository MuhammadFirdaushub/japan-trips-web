// The app's storage on this phone. Shared by the page and by sw.js, which hands stored photos to the page.
const dbOpen = () => new Promise((ok, no) => { const r = indexedDB.open('japantrips', 1); r.onupgradeneeded = () => ['kv', 'p', 't'].forEach(n => r.result.createObjectStore(n)); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
let dbNow; const db = () => dbNow ||= dbOpen().then(d => { d.onclose = d.onversionchange = () => { d.close(); dbNow = null; }; return d; }, e => { dbNow = null; throw e; });
/** Run f on the stores in one transaction; resolves once it is safely written. */
const dbDo = async (stores, mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction(stores, mode); let out; const r = f(...stores.map(s => t.objectStore(s))); if (r) r.onsuccess = () => { out = r.result; }; t.oncomplete = () => ok(out); t.onabort = t.onerror = () => no(t.error || new Error('Storage failed.')); }); };
const dbGet = (s, k) => dbDo([s], 'readonly', o => o.get(k));
