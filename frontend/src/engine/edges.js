import { makeRng } from './random.js';

/**
 * Decorative scissors (round 47, gift shop): the cut follows the hand like the normal scissors, but its edge gets
 * a pattern – like real craft scissors with shaped blades. decorateCut() turns the hand-drawn cut line into the
 * patterned line that is really cut (and shown dashed while cutting).
 *
 * Each edge is a function of the phase u in [0, 1) along one repeat, giving a sideways offset in [-1, 1]
 * (times the amplitude); `random` edges (torn paper) are different on every cut.
 */
export const EDGES = [
  { id: 'zigzag', label: 'Zigzag', hint: 'pinking shears', f: (u) => (u < 0.5 ? 4 * u - 1 : 3 - 4 * u) },
  { id: 'scallop', label: 'Scallops', hint: 'round bumps', f: (u) => 2 * Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)) - 1 },
  { id: 'wave', label: 'Waves', hint: 'soft and smooth', f: (u) => Math.sin(u * Math.PI * 2) },
  { id: 'castle', label: 'Castle', hint: 'square teeth', f: (u) => (u < 0.06 ? -1 + (u / 0.06) * 2 : u < 0.5 ? 1 : u < 0.56 ? 1 - ((u - 0.5) / 0.06) * 2 : -1) },
  { id: 'stamp', label: 'Postage stamp', hint: 'little round bites', f: (u) => (Math.abs(u - 0.5) < 0.3 ? 1 - 2 * Math.sqrt(Math.max(0, 1 - ((u - 0.5) / 0.3) ** 2)) : 1) },
  { id: 'ricrac', label: 'Ric-rac', hint: 'pointy waves', f: (u) => Math.sign(Math.sin(u * Math.PI * 2)) * Math.abs(Math.sin(u * Math.PI * 2)) ** 0.45 },
  { id: 'deckle', label: 'Torn paper', hint: 'different every time', random: true },
];
export const EDGE_SIZES = [
  { id: 'small', label: 'Small', period: 16 },
  { id: 'medium', label: 'Medium', period: 26 },
  { id: 'big', label: 'Big', period: 42 },
];

export const edgeById = (id) => EDGES.find((e) => e.id === id) || EDGES[0];
export const edgePeriod = (sizeId) => (EDGE_SIZES.find((s) => s.id === sizeId) || EDGE_SIZES[1]).period;

/** A smooth random line for the torn edge: values in about [-1, 1], one every `step` of length, smoothed. */
function tornNoise(seed, count) {
  const r = makeRng(seed);
  const raw = Array.from({ length: count + 4 }, () => r() * 2 - 1);
  // a bit of fine roughness on top of bigger bumps
  return raw.map((v, i) => 0.55 * v + 0.25 * (raw[i + 1] ?? v) + 0.2 * (raw[i + 2] ?? v));
}

/**
 * The patterned cut line for the hand-drawn `points` ({x, y}[]). `edge` = edge id, `period` = length of one repeat
 * in canvas px, `seed` = for the torn edge. The line is first evened out (resampled every period/16) and
 * smoothed a little so a wobbly hand doesn't make the pattern jumpy, then each point moves sideways by the pattern.
 */
export function decorateCut(points, edge = 'zigzag', period = 26, seed = 1) {
  if (!points || points.length < 2) return points || [];
  const step = Math.max(0.75, period / 16);
  // resample by length
  const even = [points[0]];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    let d = step - carry;
    while (d <= len) { even.push({ x: a.x + ((b.x - a.x) * d) / len, y: a.y + ((b.y - a.y) * d) / len }); d += step; }
    carry = len - (d - step);
  }
  const last = points[points.length - 1];
  if (Math.hypot(last.x - even[even.length - 1].x, last.y - even[even.length - 1].y) > 0.01) even.push(last);
  if (even.length < 3) return even;
  // smooth the direction (not the points' places) over about one repeat
  const n = even.length, w = Math.max(2, Math.round(16 / 2));
  const E = edgeById(edge), amp = period * (E.id === 'wave' ? 0.22 : E.id === 'deckle' ? 0.3 : 0.28);
  const torn = E.random ? tornNoise(seed, Math.ceil((n * step) / (period * 0.35)) + 2) : null;
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = even[Math.max(0, i - w)], b = even[Math.min(n - 1, i + w)];
    let dx = b.x - a.x, dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const s = i * step; // length along the cut
    let off;
    if (torn) {
      const k = s / (period * 0.35), j = Math.floor(k), t = k - j;
      off = torn[j] * (1 - t) + torn[j + 1] * t;
    } else off = E.f((s / period) % 1);
    out.push({ x: even[i].x - dy * off * amp, y: even[i].y + dx * off * amp });
  }
  return out;
}
