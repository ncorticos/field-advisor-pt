/* Sound level meter core. Runs inside an AudioWorklet, so it sees every sample.
   A, C and Z weighting (IEC 61672-1 pole frequencies, bilinear transform), Fast (125 ms)
   and Slow (1 s) exponential time weighting, and the plain energy mean for Leq.
   One frame comes out every 125 ms; levels are mean squares re full scale. */
function slmCore(fs) {
  const K = 2 * fs, w = (f) => 2 * Math.PI * f;
  const W1 = w(20.598997), W2 = w(107.65265), W3 = w(737.86223), W4 = w(12194.217);
  /* b2 s^2 + b0 over (s + p)(s + q), through the bilinear transform */
  const sec = (b2, b0, p, q) => {
    const a1 = p + q, a0 = p * q, n = K * K + a1 * K + a0;
    return { b: [(b2 * K * K + b0) / n, 2 * (b0 - b2 * K * K) / n, (b2 * K * K + b0) / n], a: [2 * (a0 - K * K) / n, (K * K - a1 * K + a0) / n], z1: 0, z2: 0 };
  };
  const hp = () => sec(1, 0, W1, W1), lp = () => sec(0, W4 * W4, W4, W4), mid = () => sec(1, 0, W2, W3);
  const gainAt = (ss, f) => ss.reduce((g, s) => {
    const x = w(f) / fs, c = Math.cos(x), n = Math.sin(x), c2 = Math.cos(2 * x), n2 = Math.sin(2 * x);
    const nr = s.b[0] + s.b[1] * c + s.b[2] * c2, ni = s.b[1] * n + s.b[2] * n2, dr = 1 + s.a[0] * c + s.a[1] * c2, di = s.a[0] * n + s.a[1] * n2;
    return g * Math.sqrt((nr * nr + ni * ni) / (dr * dr + di * di));
  }, 1);
  const chain = (ss) => ({ ss, g: 1 / gainAt(ss, 1000) });
  const zdc = [sec(1, 0, w(8), w(8))];
  const ch = [chain([hp(), lp(), mid()]), chain([hp(), lp()]), chain(zdc)];      // A, C, Z
  const aF = 1 - Math.exp(-1 / (fs * 0.125)), aS = 1 - Math.exp(-1 / fs), N = Math.round(fs / 8);
  const F = [0, 0, 0], SL = [0, 0, 0], sum = [0, 0, 0];
  let n = 0, clip = 0, mx = 0, mn = Infinity;
  return {
    gainDb: (k, f) => 20 * Math.log10(gainAt(ch[k].ss, f) * ch[k].g),
    push(d) {
      const out = [];
      for (let i = 0; i < d.length; i++) {
        const x0 = d[i]; if (x0 > 0.985 || x0 < -0.985) clip++;
        for (let k = 0; k < 3; k++) {
          let x = x0 * ch[k].g; const ss = ch[k].ss;
          for (let j = 0; j < ss.length; j++) { const s = ss[j], y = s.b[0] * x + s.z1; s.z1 = s.b[1] * x - s.a[0] * y + s.z2; s.z2 = s.b[2] * x - s.a[1] * y; x = y; }
          const p = x * x; sum[k] += p; F[k] += aF * (p - F[k]); SL[k] += aS * (p - SL[k]);
        }
        if (F[0] > mx) mx = F[0]; if (F[0] < mn) mn = F[0];
        if (++n >= N) { out.push({ n, e: sum.map((v) => v / n), f: F.slice(), s: SL.slice(), mx, mn, clip }); sum.fill(0); n = 0; clip = 0; mx = 0; mn = Infinity; }
      }
      return out;
    },
  };
}
