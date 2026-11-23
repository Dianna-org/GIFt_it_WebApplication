import { makeRng } from './random.js';

/**
 * Stamp set (round 47, gift shop): rubber stamps pressed onto the card with ink. The AMOUNT OF INK decides how
 * the print comes out (the user's rules):
 *  - lots:   clear and full – every print the same (the rubber's fine grain is always the same too);
 *  - medium: still visible, but with random weak / missing spots – a different pattern every time;
 *  - low:    barely visible, and only a random PART of the design (a corner, the middle, the top…) – the part
 *            is never the same as the print before, so two prints in a row never look alike.
 * Designs are drawn as solid shapes in a square from -1 to 1, with some lines carved out (like a real rubber
 * stamp); they are turned into a black mask, then into a print in the ink colour.
 */
export const STAMP_INKS = [
  { id: 'lots', label: 'Lots of ink', hint: 'clear and full – the same every time' },
  { id: 'medium', label: 'Some ink', hint: 'visible, with random weak spots' },
  { id: 'low', label: 'Little ink', hint: 'faint, only a random part prints' },
];
const INK_ALPHA = { lots: 0.95, medium: 0.88, low: 0.62 };

const TAU = Math.PI * 2;
function heartPath(g, s = 1) {
  g.beginPath();
  g.moveTo(0, 0.85 * s);
  g.bezierCurveTo(-0.15 * s, 0.7 * s, -0.95 * s, 0.25 * s, -0.95 * s, -0.25 * s);
  g.bezierCurveTo(-0.95 * s, -0.75 * s, -0.25 * s, -0.95 * s, 0, -0.45 * s);
  g.bezierCurveTo(0.25 * s, -0.95 * s, 0.95 * s, -0.75 * s, 0.95 * s, -0.25 * s);
  g.bezierCurveTo(0.95 * s, 0.25 * s, 0.15 * s, 0.7 * s, 0, 0.85 * s);
  g.closePath();
}
function starPath(g, R, r, n = 5, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, q = i % 2 ? r : R;
    i ? g.lineTo(Math.cos(a) * q, Math.sin(a) * q) : g.moveTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  g.closePath();
}
// carving = cutting lines/holes out of the rubber
const carve = (g, fn) => { g.save(); g.globalCompositeOperation = 'destination-out'; fn(); g.restore(); };
const circle = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };

export const STAMPS = [
  {
    id: 'heart', label: 'Heart', draw(g) {
      heartPath(g); g.fill();
      carve(g, () => { heartPath(g, 0.72); g.lineWidth = 0.07; g.stroke(); });
    },
  },
  {
    id: 'star', label: 'Star', draw(g) {
      starPath(g, 1, 0.42); g.fill();
      carve(g, () => { starPath(g, 0.68, 0.29); g.lineWidth = 0.07; g.stroke(); });
    },
  },
  {
    id: 'flower', label: 'Flower', draw(g) {
      for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; circle(g, Math.cos(a) * 0.55, Math.sin(a) * 0.55, 0.38); g.fill(); }
      carve(g, () => { circle(g, 0, 0, 0.36); g.fill(); });
      circle(g, 0, 0, 0.24); g.fill();
      carve(g, () => { for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + TAU / 12; g.beginPath(); g.moveTo(Math.cos(a) * 0.42, Math.sin(a) * 0.42); g.lineTo(Math.cos(a) * 0.88, Math.sin(a) * 0.88); g.lineWidth = 0.06; g.stroke(); } });
    },
  },
  {
    id: 'crown', label: 'Crown', draw(g) {
      g.beginPath();
      g.moveTo(-0.9, 0.6); g.lineTo(-0.95, -0.55); g.lineTo(-0.45, -0.05); g.lineTo(0, -0.75); g.lineTo(0.45, -0.05); g.lineTo(0.95, -0.55); g.lineTo(0.9, 0.6);
      g.closePath(); g.fill();
      [[-0.95, -0.62], [0, -0.83], [0.95, -0.62]].forEach(([x, y]) => { circle(g, x, y, 0.12); g.fill(); });
      g.fillRect(-0.92, 0.66, 1.84, 0.2);
      carve(g, () => { g.fillRect(-0.9, 0.35, 1.8, 0.07); [-0.5, 0, 0.5].forEach((x) => { circle(g, x, 0.17, 0.09); g.fill(); }); });
    },
  },
  {
    id: 'cake', label: 'Cake', draw(g) {
      g.fillRect(-0.85, 0.05, 1.7, 0.75); // bottom layer
      g.fillRect(-0.62, -0.42, 1.24, 0.5); // top layer
      g.fillRect(-0.05, -0.78, 0.1, 0.34); // candle
      g.beginPath(); g.moveTo(0, -1); g.quadraticCurveTo(0.12, -0.86, 0, -0.8); g.quadraticCurveTo(-0.12, -0.86, 0, -1); g.fill(); // flame
      carve(g, () => {
        g.lineWidth = 0.07;
        g.beginPath(); for (let i = 0; i <= 8; i++) { const x = -0.85 + (1.7 * i) / 8; i ? g.lineTo(x, 0.3 + (i % 2) * 0.12) : g.moveTo(x, 0.3); } g.stroke(); // icing
        g.beginPath(); for (let i = 0; i <= 6; i++) { const x = -0.62 + (1.24 * i) / 6; i ? g.lineTo(x, -0.2 + (i % 2) * 0.1) : g.moveTo(x, -0.2); } g.stroke();
      });
    },
  },
  {
    id: 'balloon', label: 'Balloon', draw(g) {
      g.beginPath(); g.ellipse(0, -0.3, 0.62, 0.72, 0, 0, TAU); g.fill();
      g.beginPath(); g.moveTo(-0.1, 0.48); g.lineTo(0.1, 0.48); g.lineTo(0, 0.38); g.fill();
      g.lineWidth = 0.06; g.beginPath(); g.moveTo(0, 0.48); g.bezierCurveTo(0.25, 0.65, -0.25, 0.8, 0.05, 1); g.stroke();
      carve(g, () => { g.beginPath(); g.ellipse(-0.25, -0.55, 0.12, 0.24, -0.5, 0, TAU); g.fill(); });
    },
  },
  {
    id: 'butterfly', label: 'Butterfly', draw(g) {
      [[-1, -0.32, 0.5, 0.45, -0.5], [1, -0.32, 0.5, 0.45, 0.5], [-1, 0.38, 0.36, 0.34, 0.4], [1, 0.38, 0.36, 0.34, -0.4]]
        .forEach(([sx, y, rx, ry, r]) => { g.beginPath(); g.ellipse(sx * 0.48, y, rx, ry, r, 0, TAU); g.fill(); });
      carve(g, () => { [[-0.5, -0.35, 0.15], [0.5, -0.35, 0.15], [-0.45, 0.4, 0.1], [0.45, 0.4, 0.1]].forEach(([x, y, r]) => { circle(g, x, y, r); g.fill(); }); g.fillRect(-0.1, -0.85, 0.2, 1.6); });
      g.beginPath(); g.ellipse(0, 0, 0.07, 0.62, 0, 0, TAU); g.fill();
      g.lineWidth = 0.05; g.beginPath(); g.moveTo(0, -0.55); g.quadraticCurveTo(-0.1, -0.85, -0.3, -0.95); g.moveTo(0, -0.55); g.quadraticCurveTo(0.1, -0.85, 0.3, -0.95); g.stroke();
    },
  },
  {
    id: 'paw', label: 'Paw', draw(g) {
      g.beginPath(); g.ellipse(0, 0.35, 0.52, 0.45, 0, 0, TAU); g.fill();
      [[-0.68, -0.15, 0.2, 0.26, -0.4], [-0.27, -0.6, 0.2, 0.27, -0.1], [0.27, -0.6, 0.2, 0.27, 0.1], [0.68, -0.15, 0.2, 0.26, 0.4]]
        .forEach(([x, y, rx, ry, r]) => { g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, TAU); g.fill(); });
    },
  },
  {
    id: 'sun', label: 'Sun', draw(g) {
      circle(g, 0, 0, 0.5); g.fill();
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12;
        g.beginPath(); g.moveTo(Math.cos(a - 0.12) * 0.6, Math.sin(a - 0.12) * 0.6); g.lineTo(Math.cos(a) * 0.98, Math.sin(a) * 0.98); g.lineTo(Math.cos(a + 0.12) * 0.6, Math.sin(a + 0.12) * 0.6); g.fill();
      }
      carve(g, () => { g.lineWidth = 0.07; g.beginPath(); g.arc(0, 0.02, 0.26, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke(); circle(g, -0.17, -0.13, 0.065); g.fill(); circle(g, 0.17, -0.13, 0.065); g.fill(); });
    },
  },
  {
    id: 'birthday', label: 'Happy Birthday', draw(g) {
      g.lineWidth = 0.09; g.beginPath(); g.roundRect(-0.96, -0.56, 1.92, 1.12, 0.22); g.stroke();
      g.lineWidth = 0.035; g.beginPath(); g.roundRect(-0.84, -0.44, 1.68, 0.88, 0.14); g.stroke();
      // text at a normal font size (tiny fractional font sizes aren't reliable), scaled down
      g.save(); g.scale(0.01, 0.01); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'bold 36px Georgia, "Times New Roman", serif'; g.fillText('HAPPY', 0, -17);
      g.font = 'italic bold 30px Georgia, "Times New Roman", serif'; g.fillText('Birthday!', 0, 20);
      g.restore();
    },
  },
];
export const stampById = (id) => STAMPS.find((s) => s.id === id) || STAMPS[0];

/** The design as a black shape on a transparent px × px canvas (cached per size). */
const masks = new Map();
export function stampMask(id, px) {
  const key = `${id}|${px}`;
  if (masks.has(key)) return masks.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = px;
  const g = c.getContext('2d');
  g.translate(px / 2, px / 2); g.scale(px / 2.1, px / 2.1); // a little margin all round
  g.fillStyle = g.strokeStyle = '#000'; g.lineCap = 'round'; g.lineJoin = 'round';
  stampById(id).draw(g);
  if (masks.size > 60) masks.clear();
  masks.set(key, c);
  return c;
}

const hashId = (s) => [...s].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) >>> 0, 7);

/** Little dots of rubber that never take ink – the same for every print of a design (a real stamp's grain). */
function grain(g, S, id, amount) {
  const r = makeRng(hashId(id) ^ S);
  carve(g, () => {
    const n = Math.round((S * S) / 260 * amount);
    for (let i = 0; i < n; i++) { g.globalAlpha = 0.25 + r() * 0.45; circle(g, r() * S, r() * S, 0.35 + r() * 0.7); g.fill(); }
  });
}

/** Random dry spots: a coarse grid of random values, smoothly enlarged, taken out of the print. */
function drySpots(g, S, rand, { cells, threshold, strength }) {
  const c = document.createElement('canvas');
  c.width = c.height = cells;
  const cg = c.getContext('2d'), img = cg.createImageData(cells, cells);
  for (let i = 0; i < cells * cells; i++) {
    const v = rand();
    img.data[i * 4 + 3] = v > threshold ? Math.round(((v - threshold) / (1 - threshold)) * 255 * strength) : 0;
  }
  cg.putImageData(img, 0, 0);
  carve(g, () => { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, -S / cells, -S / cells, S + (2 * S) / cells, S + (2 * S) / cells); });
}

/** Random speckles where the ink didn't reach. */
function speckles(g, S, rand, perPixel) {
  carve(g, () => {
    const n = Math.round(S * S * perPixel);
    for (let i = 0; i < n; i++) { g.globalAlpha = 0.4 + rand() * 0.6; circle(g, rand() * S, rand() * S, 0.4 + rand() * 1.4); g.fill(); }
  });
}

// with little ink only a part of the stamp touches the paper: one of these spots (in -1..1), never twice running
export const LOW_SPOTS = [[-0.5, -0.5], [0, -0.55], [0.5, -0.5], [-0.55, 0], [0, 0], [0.55, 0], [-0.5, 0.5], [0, 0.55], [0.5, 0.5]];

/**
 * One print of the stamp, as a canvas of size × size in the ink colour (transparent elsewhere).
 * `prevSpot` = the spot printed last time with little ink (so the next one is somewhere else);
 * returns { canvas, spot, alpha }. `rand` can be replaced in tests.
 */
export function makeStampPrint({ id, size, color = '#c0392b', ink = 'lots', prevSpot = -1, rand = Math.random }) {
  const S = Math.max(8, Math.round(size));
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.drawImage(stampMask(id, S), 0, 0);
  grain(g, S, id, ink === 'lots' ? 1 : 1.6);
  let spot = -1;
  if (ink === 'medium') {
    drySpots(g, S, rand, { cells: 6 + Math.floor(rand() * 4), threshold: 0.5, strength: 0.9 });
    drySpots(g, S, rand, { cells: 14 + Math.floor(rand() * 6), threshold: 0.62, strength: 0.75 });
    speckles(g, S, rand, 1 / 90);
  } else if (ink === 'low') {
    // a different part than last time
    do { spot = Math.floor(rand() * LOW_SPOTS.length); } while (spot === prevSpot);
    const [sx, sy] = LOW_SPOTS[spot];
    const cx = S / 2 + (sx + (rand() - 0.5) * 0.25) * (S / 2), cy = S / 2 + (sy + (rand() - 0.5) * 0.25) * (S / 2);
    const r = S * (0.2 + rand() * 0.16);
    // keep only a soft, irregular patch around that spot
    const keep = document.createElement('canvas');
    keep.width = keep.height = S;
    const kg = keep.getContext('2d');
    kg.translate(cx, cy); kg.rotate(rand() * Math.PI); kg.scale(1, 0.6 + rand() * 0.5);
    const grad = kg.createRadialGradient(0, 0, r * 0.15, 0, 0, r);
    grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(0.55, 'rgba(0,0,0,.75)'); grad.addColorStop(1, 'rgba(0,0,0,0)');
    kg.fillStyle = grad; circle(kg, 0, 0, r); kg.fill();
    // a second, smaller touch nearby now and then
    if (rand() < 0.5) { kg.globalAlpha = 0.6; circle(kg, (rand() - 0.5) * r * 2.2, (rand() - 0.5) * r * 2.2, r * 0.45); kg.fill(); }
    g.save(); g.globalCompositeOperation = 'destination-in'; g.drawImage(keep, 0, 0); g.restore();
    drySpots(g, S, rand, { cells: 8 + Math.floor(rand() * 6), threshold: 0.4, strength: 0.95 });
    speckles(g, S, rand, 1 / 35);
  }
  g.save(); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, S, S); g.restore();
  return { canvas: c, spot, alpha: INK_ALPHA[ink] ?? 0.9 };
}
