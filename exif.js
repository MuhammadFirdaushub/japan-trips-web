// Reads the date and place a camera wrote into a photo. Works on JPEG and HEIC, and never sends anything anywhere.
function readExif(buf) {
  const b = new Uint8Array(buf), v = new DataView(buf), out = {}; let at = -1;
  for (let i = 0; i + 14 < b.length && at < 0; i++) if (b[i] === 0x45 && b[i + 1] === 0x78 && b[i + 2] === 0x69 && b[i + 3] === 0x66 && !b[i + 4] && !b[i + 5]) { const m = v.getUint32(i + 6); if (m === 0x49492A00 || m === 0x4D4D002A) at = i + 6; }
  if (at < 0) return out;
  const le = b[at] === 0x49, u16 = o => v.getUint16(at + o, le), u32 = o => v.getUint32(at + o, le), size = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];
  const ifd = o => { const t = {}; for (let n = u16(o), i = 0; i < n; i++) { const e = o + 2 + i * 12, k = u16(e + 2), c = u32(e + 4); t[u16(e)] = { k, c, o: (size[k] || 1) * c > 4 ? u32(e + 8) : e + 8 }; } return t; };
  const text = e => { let s = ''; for (let i = 0; i < e.c && b[at + e.o + i]; i++) s += String.fromCharCode(b[at + e.o + i]); return s; };
  const deg = e => [0, 1, 2].reduce((a, i) => a + u32(e.o + i * 8) / (u32(e.o + i * 8 + 4) || 1) / 60 ** i, 0);
  try {
    const m = ifd(u32(4)), x = m[0x8769] ? ifd(u32(m[0x8769].o)) : {}, d = x[0x9003] || m[0x0132];
    if (d) { const p = text(d).match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/); if (p) { const z = x[0x9011] ? text(x[0x9011]) : ''; out.t = Date.parse(`${p[1]}-${p[2]}-${p[3]}T${p[4]}:${p[5]}:${p[6]}${/^[+-]\d\d:\d\d$/.test(z) ? z : '+09:00'}`); } }
    const g = m[0x8825] && ifd(u32(m[0x8825].o));
    if (g && g[2] && g[4]) { const la = deg(g[2]) * (g[1] && text(g[1]) === 'S' ? -1 : 1), lo = deg(g[4]) * (g[3] && text(g[3]) === 'W' ? -1 : 1); if (la || lo) { out.la = la; out.lo = lo; } }
  } catch { /* a damaged header: keep what was read */ }
  return out;
}
if (typeof module !== 'undefined') module.exports = readExif;
