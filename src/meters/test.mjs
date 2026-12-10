// node test.mjs: known signals through both meters
import { readFileSync } from "node:fs"; import { dirname, join } from "node:path"; import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url)), src = readFileSync(join(here, "slm.js"), "utf8") + readFileSync(join(here, "lux.js"), "utf8");
const { slmCore, luxFrom, sheetOf } = new Function(src + ";return{slmCore,luxFrom,sheetOf}")();
let bad = 0; const ok = (n, got, want, tol) => { const p = Math.abs(got - want) <= tol; if (!p) bad++; console.log((p ? "ok  " : "BAD ") + n, got.toFixed(2), "want", want, "±" + tol); };
const A = { 31.5: -39.4, 63: -26.2, 125: -16.1, 250: -8.6, 500: -3.2, 1000: 0, 2000: 1.2, 4000: 1.0, 8000: -1.1 }, C = { 31.5: -3, 125: -0.2, 1000: 0, 4000: -0.8, 8000: -3 };
const run = (fs, f, secs, amp = 0.1) => { const c = slmCore(fs), fr = []; let i = 0; const b = new Float32Array(128); while (i < fs * secs) { for (let k = 0; k < 128; k++, i++) b[k] = amp * Math.sin(2 * Math.PI * f * i / fs); fr.push(...c.push(b)); } return fr; };
for (const fs of [44100, 48000]) {
  const ref = 10 * Math.log10(0.005), lev = (f, k) => { const r = run(fs, +f, 4).slice(16); return 10 * Math.log10(r.reduce((a, x) => a + x.e[k], 0) / r.length) - ref; };
  for (const f in A) ok(fs + " A " + f, lev(f, 0), A[f], +f >= 8000 ? 1.5 : 0.4);
  for (const f in C) ok(fs + " C " + f, lev(f, 1), C[f], +f >= 8000 ? 1.5 : 0.4);
}
// time weighting: a 1 kHz tone cut off falls 34.7 dB/s on Fast, 4.3 dB/s on Slow
{ const fs = 48000, c = slmCore(fs), b = new Float32Array(fs * 3); for (let i = 0; i < fs * 2; i++) b[i] = 0.1 * Math.sin(2 * Math.PI * 1000 * i / fs); const r = c.push(b), db = (x) => 10 * Math.log10(x); ok("Fast decay dB/s", (db(r[17].f[0]) - db(r[21].f[0])) * 2, 34.7, 0.5); ok("Slow decay dB/s", (db(r[17].s[0]) - db(r[21].s[0])) * 2, 4.3, 0.1); }
// light: the same sheet at two very different exposures must give the same lux; EV 15 sun on mid-grey
ok("exposure cancels", luxFrom({ t: 1 / 100, N: 1.8, S: 100 }, 0.2) / luxFrom({ t: 1 / 400, N: 1.8, S: 100 }, 0.05), 1, 1e-9);
ok("sheet, 500 lx", luxFrom({ t: 1 / 60, N: 1.78, S: 64 }, 500 * 64 / (60 * 1.78 * 1.78 * 316.2)), 500, 1);
{ const px = new Uint8ClampedArray(16 * 16 * 4).fill(118); ok("sRGB 118", sheetOf(px, 16, 16).Y, 0.18, 0.003); }
process.exit(bad ? 1 : 0);
