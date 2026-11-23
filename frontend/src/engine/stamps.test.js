import { describe, expect, it } from 'vitest';
import { decorateCut, EDGES } from './edges.js';
import { LOW_SPOTS } from './stamps.js';

describe('decorative scissors (round 47)', () => {
  const line = [{ x: 0, y: 100 }, { x: 400, y: 100 }];
  it('every edge makes a patterned line along the cut', () => {
    for (const e of EDGES) {
      const out = decorateCut(line, e.id, 26, 3);
      expect(out.length).toBeGreaterThan(100);
      const ys = out.map((p) => p.y);
      expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(5); // it really goes up and down
      expect(Math.max(...ys.map((y) => Math.abs(y - 100)))).toBeLessThan(26 * 0.35); // ...but stays close to the line
      expect(out.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))).toBe(true);
    }
  });
  it('the torn edge is different on every cut, the others are always the same', () => {
    const a = decorateCut(line, 'deckle', 26, 1), b = decorateCut(line, 'deckle', 26, 2);
    expect(a.map((p) => p.y.toFixed(2)).join()).not.toBe(b.map((p) => p.y.toFixed(2)).join());
    const z1 = decorateCut(line, 'zigzag', 26, 1), z2 = decorateCut(line, 'zigzag', 26, 2);
    expect(z1.map((p) => p.y.toFixed(2)).join()).toBe(z2.map((p) => p.y.toFixed(2)).join());
  });
  it('a bigger pattern has fewer, bigger repeats', () => {
    const spread = (period) => { const ys = decorateCut(line, 'zigzag', period, 1).map((p) => p.y); return Math.max(...ys) - Math.min(...ys); };
    expect(spread(42)).toBeGreaterThan(spread(16));
  });
});

describe('stamps (round 47)', () => {
  it('little ink: nine different parts of the design can print', () => {
    expect(new Set(LOW_SPOTS.map(String)).size).toBe(9);
  });
});
