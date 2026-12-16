// Small statistics for the balance report. Only + - * / and Math.sqrt (correctly rounded everywhere), so the
// report comes out the same to the last digit on every machine.

const Z = 1.96; // 95%

/** Wilson score interval for k successes out of n, as percentages [rate, low, high]. */
export function wilson(k: number, n: number): [number, number, number] {
  if (n === 0) return [0, 0, 0];
  const p = k / n, z2 = Z * Z, den = 1 + z2 / n;
  const mid = (p + z2 / (2 * n)) / den;
  const half = (Z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / den;
  return [100 * p, 100 * Math.max(0, mid - half), 100 * Math.min(1, mid + half)];
}

/** "41.3% (39.5–43.1)". */
export function pct(k: number, n: number, digits = 1): string {
  const [p, lo, hi] = wilson(k, n);
  return `${p.toFixed(digits)}% (${lo.toFixed(digits)}–${hi.toFixed(digits)})`;
}

/** Mean and the half-width of its 95% interval (normal approximation). */
export function meanCI(xs: readonly number[]): [number, number] {
  const n = xs.length;
  if (n === 0) return [0, 0];
  let sum = 0;
  for (const x of xs) sum += x;
  const mean = sum / n;
  if (n < 2) return [mean, 0];
  let ss = 0;
  for (const x of xs) ss += (x - mean) * (x - mean);
  return [mean, Z * Math.sqrt(ss / (n - 1) / n)];
}

/** "12.4 ± 0.3". */
export function mean(xs: readonly number[], digits = 1): string {
  const [m, h] = meanCI(xs);
  return `${m.toFixed(digits)} ± ${h.toFixed(digits)}`;
}

/** A ratio of totals (sum of a over sum of b, e.g. lights per heavy over many matches) and the half-width of its 95%
 *  interval, treating each match as one sample (delta method), so matches that differ widely widen it. */
export function ratioCI(a: readonly number[], b: readonly number[]): [number, number] {
  const n = a.length;
  let sa = 0, sb = 0;
  for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; }
  if (!n || !sb) return [0, 0];
  const r = sa / sb;
  if (n < 2) return [r, 0];
  let ss = 0;
  for (let i = 0; i < n; i++) { const d = a[i] - r * b[i]; ss += d * d; }
  const mb = sb / n;
  return [r, Z * Math.sqrt(ss / (n - 1) / n) / mb];
}

const sorted = (xs: readonly number[]) => [...xs].sort((a, b) => a - b);

/** Nearest-rank percentile (q from 0 to 1). */
export function quantile(xs: readonly number[], q: number): number {
  const s = sorted(xs);
  if (!s.length) return 0;
  const r = Math.min(s.length, Math.max(1, Math.ceil(q * s.length)));
  return s[r - 1];
}

/** The median and a 95% interval for it from order statistics: [median, low, high]. */
export function medianCI(xs: readonly number[]): [number, number, number] {
  const s = sorted(xs), n = s.length;
  if (!n) return [0, 0, 0];
  const half = (Z * Math.sqrt(n)) / 2;
  const lo = Math.max(1, Math.floor(n / 2 - half)), hi = Math.min(n, Math.ceil(n / 2 + half + 1));
  return [quantile(s, 0.5), s[lo - 1], s[hi - 1]];
}

/** FNV-1a over a list of 32-bit numbers: one fingerprint for a whole batch of matches. */
export function digest(xs: readonly number[]): string {
  let h = 2166136261 >>> 0;
  for (const x of xs) for (let k = 0; k < 4; k++) h = Math.imul(h ^ ((x >>> (8 * k)) & 0xff), 16777619) >>> 0;
  return h.toString(16).padStart(8, '0');
}
