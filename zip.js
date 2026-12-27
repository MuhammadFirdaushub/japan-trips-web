// Reads and writes the same zip files as the Android app.
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
const crc32 = b => { let c = ~0; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ c >>> 8; return ~c >>> 0; };
/** add(name, bytes) for each file, then done() gives a Blob. Photos are stored as they are, since JPEGs do not shrink. */
function zipWriter() {
  const parts = [], dir = []; let at = 0, n = 0;
  const head = (sig, name, b, crc, extra) => { const v = new DataView(new ArrayBuffer(extra ? 46 : 30)), o = extra ? 2 : 0; v.setUint32(0, sig, true); if (extra) v.setUint16(4, 20, true); v.setUint16(4 + o, 20, true); v.setUint16(6 + o, 0x800, true); v.setUint16(12 + o, 0x5A21, true); v.setUint32(14 + o, crc, true); v.setUint32(18 + o, b.length, true); v.setUint32(22 + o, b.length, true); v.setUint16(26 + o, name.length, true); if (extra) v.setUint32(42, at, true); return v; };
  return {
    add(name, b) { const m = new TextEncoder().encode(name), c = crc32(b); dir.push(head(0x02014b50, m, b, c, true), m); const h = head(0x04034b50, m, b, c, false); parts.push(h, m, new Blob([b])); at += 30 + m.length + b.length; n++; },
    done() { const d = new Blob(dir), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, n, true); e.setUint16(10, n, true); e.setUint32(12, d.size, true); e.setUint32(16, at, true); return new Blob([...parts, d, e], { type: 'application/zip' }); },
  };
}
/** Returns a Map of name -> function that reads that file's bytes. */
async function zipReader(file) {
  const bytes = async (a, b) => new DataView(await file.slice(a, b).arrayBuffer()), bad = () => new Error('This file is damaged or is not a zip file.');
  const from = Math.max(0, file.size - 65557), tail = await bytes(from, file.size); let e = tail.byteLength - 22; while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw bad();
  const start = tail.getUint32(e + 16, true), d = await bytes(start, start + tail.getUint32(e + 12, true)), out = new Map();
  for (let o = 0; o + 46 <= d.byteLength && d.getUint32(o, true) === 0x02014b50;) {
    const how = d.getUint16(o + 10, true), crc = d.getUint32(o + 16, true), size = d.getUint32(o + 20, true), full = d.getUint32(o + 24, true), nl = d.getUint16(o + 28, true), at = d.getUint32(o + 42, true), name = new TextDecoder().decode(new Uint8Array(d.buffer, o + 46, nl));
    out.set(name, async () => {
      if (full > 1e8) throw bad(); const h = await bytes(at, at + 30); if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50) throw bad(); const s = at + 30 + h.getUint16(26, true) + h.getUint16(28, true); let b = file.slice(s, s + size);
      if (how === 8) b = new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))); else if (how) throw bad(); const u = new Uint8Array(await b.arrayBuffer()); if (u.length !== full || crc32(u) !== crc) throw bad(); return u;
    });
    o += 46 + nl + d.getUint16(o + 30, true) + d.getUint16(o + 32, true);
  }
  return out;
}
