/* Illuminance from a photo of a white sheet: the exposure the camera wrote in the file
   (EXIF shutter, aperture, ISO) times how bright the sheet came out in the picture.
   ISO 12232 (SOS): sRGB mid-grey, linear 0.18, is H = 10/S lx.s, and H = 0.65 L t/N^2.
   A matt sheet of reflectance r has E = pi L / r. */
const LUX_PAPER = 0.85;
function exifOf(buf) {
  const u = new Uint8Array(buf), v = new DataView(buf); let at = -1;
  for (let i = 0; i + 14 < u.length; i++) {
    if (u[i] === 0x45 && u[i + 1] === 0x78 && u[i + 2] === 0x69 && u[i + 3] === 0x66 && u[i + 4] === 0 && u[i + 5] === 0 && ((u[i + 6] === 0x49 && u[i + 7] === 0x49 && u[i + 8] === 42) || (u[i + 6] === 0x4d && u[i + 7] === 0x4d && u[i + 9] === 42))) { at = i + 6; break; }
  }
  if (at < 0) return null;
  const le = u[at] === 0x49, o = {}, SZ = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8];
  const val = (type, p) => type === 3 ? v.getUint16(p, le) : type === 4 ? v.getUint32(p, le) : type === 5 ? v.getUint32(p, le) / (v.getUint32(p + 4, le) || 1) : type === 10 ? v.getInt32(p, le) / (v.getInt32(p + 4, le) || 1) : NaN;
  const ifd = (off) => {
    const n = v.getUint16(at + off, le);
    for (let i = 0; i < n; i++) {
      const e = at + off + 2 + i * 12, tag = v.getUint16(e, le), type = v.getUint16(e + 2, le), cnt = v.getUint32(e + 4, le), p = (SZ[type] || 1) * cnt > 4 ? at + v.getUint32(e + 8, le) : e + 8;
      if (tag === 0x8769) ifd(v.getUint32(e + 8, le));
      else if (tag === 0x829a) o.t = val(type, p); else if (tag === 0x829d) o.N = val(type, p);
      else if (tag === 0x8827) o.S = val(type, p); else if (tag === 0x9209) o.flash = val(type, p) & 1;
      else if (tag === 0x9003 || tag === 0x0110) { let s = ""; for (let k = 0; k < cnt && u[p + k]; k++) s += String.fromCharCode(u[p + k]); o[tag === 0x9003 ? "when" : "model"] = s.trim(); }
    }
  };
  try { ifd(v.getUint32(at + 4, le)); } catch (e) { /* a damaged block: keep what was read */ }
  return o;
}
/* RGBA pixels of the middle of the picture → linear luminance, burnt share, evenness */
function sheetOf(px, w, h) {
  const lin = (c) => (c /= 255) <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4), G = 4, g = new Float64Array(G * G), c = new Float64Array(G * G);
  let sum = 0, burnt = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, Y = 0.2126 * lin(px[i]) + 0.7152 * lin(px[i + 1]) + 0.0722 * lin(px[i + 2]), q = Math.floor(y * G / h) * G + Math.floor(x * G / w);
    sum += Y; g[q] += Y; c[q]++; if (px[i] > 250 && px[i + 1] > 250 && px[i + 2] > 250) burnt++;
  }
  const m = Array.from(g, (v, i) => v / c[i]);
  return { Y: sum / (w * h), burnt: burnt / (w * h), even: Math.max(...m) / Math.max(1e-6, Math.min(...m)) };
}
function luxFrom(x, Y) { const L = (10 / x.S) * x.N * x.N / (0.65 * x.t) * (Y / 0.18); return Math.PI * L / LUX_PAPER; }
