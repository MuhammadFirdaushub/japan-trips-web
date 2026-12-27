// Turns a journey into an MP4, frame by frame, on the phone.
/** Keeps only the pictures needed soon, at a size that fits the card. */
class Pictures {
  constructor(px) { this.px = px; this.m = new Map(); }
  get(f) { const x = this.m.get(f); return x && x.ready || null; }
  load(f) {
    let x = this.m.get(f); if (x) return x.p; x = {}; this.m.set(f, x);
    x.p = fetch('p/' + f).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(b => createImageBitmap(b)).then(async i => { const k = Math.min(1, this.px / Math.min(i.width, i.height)); if (k < 1) { const s = await createImageBitmap(i, { resizeWidth: Math.round(i.width * k), resizeHeight: Math.round(i.height * k), resizeQuality: 'medium' }); i.close(); i = s; } if (this.m.get(f) === x) x.ready = i; else i.close(); }).catch(() => {});
    return x.p;
  }
  want(list) { const s = new Set(list); for (const [f, x] of this.m) if (!s.has(f)) { this.m.delete(f); x.ready && x.ready.close(); } return Promise.all(list.map(f => this.load(f))); }
}
const filesAt = (trip, j) => [j, j + 1].flatMap(i => trip.stops[i] ? trip.stops[i].photos.map(p => p.f) : []);

async function pickCodec(w, h, fps) {
  for (const [codec, kind] of [['avc1.4d001f', 'avc'], ['avc1.42001f', 'avc'], ['avc1.640028', 'avc'], ['avc1.42e01f', 'avc']]) {
    const c = { codec, width: w, height: h, bitrate: 5e6, framerate: fps, ...(kind === 'avc' ? { avc: { format: 'avc' } } : {}) };
    try { if ((await VideoEncoder.isConfigSupported(c)).supported) return [c, kind]; } catch { /* try the next */ }
  }
  return null;
}
/** Draws the journey frame by frame. Gives the MP4 bytes, or true if the phone's own encoder holds them, or null if stopped. */
async function makeFilm(trip, tints, step) {
  const W = 720, H = 1280, S = 2, fps = 30, pick = typeof VideoEncoder === 'undefined' ? null : await pickCodec(W, H, fps);
  await document.fonts.ready;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d', { alpha: false, willReadFrequently: !pick }), J = new Journey(trip, W / S, H / S, 0), pics = new Pictures(720), out = pick ? pageEncoder(cv, fps, pick) : phoneEncoder(cv, fps);
  const N = Math.ceil(J.total / 1000 * fps); let have = -1;
  try {
    for (let i = 0; i < N; i++) {
      const t = i * 1000 / fps, j = J.at(t).j; if (j !== have) { await pics.want(filesAt(trip, j)); have = j; }
      c.setTransform(S, 0, 0, S, 0, 0); drawJourney(c, J, t, f => pics.get(f), { film: 1, tint: tints }); await out.add(i);
      if (i % 6 === 0) { if (step(i / N) === false) { out.stop(); return null; } await new Promise(r => setTimeout(r)); }
    }
    const r = await out.done(); step(1); return r;
  } catch (e) { out.stop(); throw e; } finally { pics.want([]); }
}
function pageEncoder(cv, fps, [conf, kind]) {
  const mux = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: kind, width: cv.width, height: cv.height, frameRate: fps }, fastStart: 'in-memory' }); let bad = null;
  const enc = new VideoEncoder({ output: (k, m) => mux.addVideoChunk(k, m), error: e => { bad = e; } }); enc.configure(conf);
  return {
    async add(i) { const f = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); enc.encode(f, { keyFrame: i % 60 === 0 }); f.close(); while (enc.encodeQueueSize > 6 && !bad) await new Promise(r => setTimeout(r, 4)); if (bad) throw bad; },
    async done() { await enc.flush(); if (bad) throw bad; enc.close(); mux.finalize(); return mux.target.buffer; },
    stop() { if (enc.state !== 'closed') enc.close(); },
  };
}
function phoneEncoder(cv, fps) {
  const fail = () => { throw new Error('This phone could not make the video.'); };
  if (!Phone.filmStart(cv.width, cv.height, fps)) fail();
  return { async add() { if (!Phone.filmFrame(cv.toDataURL('image/jpeg', .92).split(',')[1])) fail(); }, async done() { return true; }, stop() { Phone.filmStop(); } };
}
