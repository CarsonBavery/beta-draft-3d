/**
 * Generates stand-in bouldering walls until real gym scans are available:
 * angled plywood panels (slab / vertical / overhang) painted with a t-nut
 * texture, crash mats and a floor.
 *
 * Output: apps/web/public/walls/<slug>.glb
 * Run:    node scripts/gen-walls.mjs
 *
 * Coordinates: metres, +Y up, +Z out of the wall toward the climber, the base of
 * every panel at z = 0, y = 0 (top of the mats).
 *
 * Meshes whose name starts with "noplace" (mats, floor) are scenery: the
 * viewer won't mount holds on them. Real scans can use the same convention.
 *
 * seed.sql positions the starter routes' holds on these panels using the same
 * angles (Main Slab: 20° slab at x -4..-1.6, vertical at x 0.4..2.4). Keep
 * them in sync if you change WALLS.
 */

import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { writeGLB, encodePNG, mulberry32 } from './lib/glb.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'apps', 'web', 'public', 'walls');

const H = 4.2;        // wall height above the mats (m)
const SHEET = 1.22;   // plywood sheet size: one texture tile (m)
const MAT_T = 0.3;    // crash mat thickness (m)

const rad = d => (d * Math.PI) / 180;
// Profiles are side views: [y, z] points from the base to the top of the wall.
const slab     = a => [[0, 0], [H, -Math.tan(rad(a)) * H]];
const vertical = () => [[0, 0], [H, 0]];
const overhang = (a, kicker) => [[0, 0], [kicker, 0], [H, Math.tan(rad(a)) * (H - kicker)]];

const PAINT = {
  white:    [0.88, 0.87, 0.84, 1],
  grey:     [0.62, 0.64, 0.66, 1],
  slate:    [0.36, 0.40, 0.46, 1],
  charcoal: [0.20, 0.21, 0.24, 1],
};

const WALLS = [
  {
    slug: 'main-slab',
    sections: [
      { x: [-4.0, -1.6], profile: slab(20),         paint: 'white' },
      { x: [-1.6,  0.4], profile: slab(10),         paint: 'grey' },
      { x: [ 0.4,  2.4], profile: vertical(),       paint: 'slate' },
      { x: [ 2.4,  4.0], profile: overhang(15, 0.3), paint: 'grey' },
    ],
  },
  {
    slug: 'overhang-cave',
    sections: [
      { x: [-4.0, -2.2], profile: vertical(),        paint: 'grey' },
      { x: [-2.2,  0.2], profile: overhang(30, 0.5), paint: 'slate' },
      { x: [ 0.2,  2.6], profile: overhang(45, 0.6), paint: 'charcoal' },
      { x: [ 2.6,  4.0], profile: overhang(20, 0.4), paint: 'grey' },
    ],
  },
];

// ── texture: painted plywood sheet with t-nuts ──────────────────────────────

function wallTexture(size = 1024) {
  const rand = mulberry32(7);
  // Tileable value noise: a random lattice that wraps at the texture edge.
  const lattice = (cells) => {
    const v = Array.from({ length: cells * cells }, rand);
    return (x, y) => {
      const fx = (x / size) * cells, fy = (y / size) * cells;
      const x0 = Math.floor(fx), y0 = Math.floor(fy);
      const tx = fx - x0, ty = fy - y0;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
      const at = (i, j) => v[((j % cells) * cells) + (i % cells)];
      const a = at(x0, y0), b = at(x0 + 1, y0), c = at(x0, y0 + 1), d = at(x0 + 1, y0 + 1);
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
  };
  const octaves = [[8, 0.5], [32, 0.3], [128, 0.2]].map(([c, w]) => [lattice(c), w]);
  const fbm = (x, y) => octaves.reduce((s, [n, w]) => s + n(x, y) * w, 0);

  // T-nuts: staggered 6×6 grid per sheet (~20 cm spacing).
  const N = 6, step = size / N;
  const px_per_m = size / SHEET;
  const rBore = 0.006 * px_per_m, rRim = 0.011 * px_per_m;

  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const rgb = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let g = 0.86 + 0.12 * (fbm(x, y) - 0.5) + (rand() - 0.5) * 0.02; // sanded paint

      // sheet seam at the tile border
      const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
      g *= 0.72 + 0.28 * smooth(0, 2.5, edge);

      // nearest t-nut (rows staggered by half a step)
      const row = Math.round(y / step - 0.5);
      let best = Infinity;
      for (const r of [row - 1, row, row + 1]) {
        const cy = (r + 0.5) * step;
        const off = (((r % 2) + 2) % 2) * step * 0.5;
        const col = Math.round((x - off) / step - 0.5);
        for (const c of [col - 1, col, col + 1]) {
          const cx = (c + 0.5) * step + off;
          const d = Math.hypot(x - cx, y - cy);
          if (d < best) best = d;
        }
      }
      const bore = 1 - smooth(rBore - 1, rBore + 1, best);        // dark threaded hole
      const rim  = 1 - smooth(rRim - 1.5, rRim + 1, best);        // slightly darker flange
      g = g * (1 - 0.18 * rim) * (1 - 0.85 * bore);

      const v = Math.max(0, Math.min(255, Math.round(g * 255)));
      const i = (y * size + x) * 3;
      rgb[i] = v; rgb[i + 1] = v; rgb[i + 2] = v;
    }
  }
  return encodePNG(size, size, rgb);
}

// ── geometry ─────────────────────────────────────────────────────────────────

/** z of a profile at height y (profiles are piecewise linear in y). */
function zAt(profile, y) {
  for (let i = 1; i < profile.length; i++) {
    const [y0, z0] = profile[i - 1], [y1, z1] = profile[i];
    if (y <= y1 + 1e-9) return z0 + ((z1 - z0) * (y - y0)) / (y1 - y0 || 1);
  }
  return profile[profile.length - 1][1];
}

class MeshBuilder {
  constructor() { this.p = []; this.n = []; this.uv = []; }
  /** Planar quad a-b-c-d (counter-clockwise seen from the front). */
  quad(a, b, c, d, uvs) {
    // Cross the diagonals, not two edges: side faces are often triangles stored
    // as quads with a == b, where an edge vector is zero but diagonals aren't.
    const e1 = c.map((v, i) => v - a[i]), e2 = d.map((v, i) => v - b[i]);
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const len = Math.hypot(...n) || 1;
    const nn = n.map(v => v / len);
    for (const [k, idx] of [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]]) {
      this.p.push(...k);
      this.n.push(...nn);
      this.uv.push(...(uvs ? uvs[idx] : [0, 0]));
    }
  }
  box([x0, x1], [y0, y1], [z0, z1]) {
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]); // top
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]); // front
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]); // right
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]); // left
  }
  primitive(material) {
    return {
      positions: new Float32Array(this.p),
      normals: new Float32Array(this.n),
      uvs: new Float32Array(this.uv),
      material,
    };
  }
}

function buildWall(wall, texture) {
  const paints = [...new Set(wall.sections.map(s => s.paint))];
  const builders = new Map(paints.map(p => [p, new MeshBuilder()]));

  // Panel faces
  for (const s of wall.sections) {
    const b = builders.get(s.paint);
    const [x0, x1] = s.x;
    let arc = 0;
    for (let i = 1; i < s.profile.length; i++) {
      const [ya, za] = s.profile[i - 1], [yb, zb] = s.profile[i];
      const len = Math.hypot(yb - ya, zb - za);
      const v0 = arc / SHEET, v1 = (arc + len) / SHEET;
      b.quad([x0, ya, za], [x1, ya, za], [x1, yb, zb], [x0, yb, zb],
        [[x0 / SHEET, v0], [x1 / SHEET, v0], [x1 / SHEET, v1], [x0 / SHEET, v1]]);
      arc += len;
    }
  }

  // Side faces where neighbouring sections stick out by different amounts.
  for (let i = 1; i < wall.sections.length; i++) {
    const A = wall.sections[i - 1], B = wall.sections[i];
    const xb = A.x[1];
    const ys = new Set([...A.profile, ...B.profile].map(([y]) => y));
    const sorted = [...ys].sort((a, b) => a - b);
    // Add heights where the two profiles cross, so no quad twists.
    for (let k = 1; k < sorted.length; k++) {
      const ya = sorted[k - 1], yb = sorted[k];
      const da = zAt(A.profile, ya) - zAt(B.profile, ya), db = zAt(A.profile, yb) - zAt(B.profile, yb);
      if (da * db < 0) ys.add(ya + ((yb - ya) * da) / (da - db));
    }
    const hs = [...ys].sort((a, b) => a - b);
    const b = builders.get(A.paint);
    for (let k = 1; k < hs.length; k++) {
      const ya = hs[k - 1], yb = hs[k];
      const zA0 = zAt(A.profile, ya), zA1 = zAt(A.profile, yb);
      const zB0 = zAt(B.profile, ya), zB1 = zAt(B.profile, yb);
      if (Math.abs(zA0 - zB0) < 1e-6 && Math.abs(zA1 - zB1) < 1e-6) continue;
      b.quad([xb, ya, zA0], [xb, ya, zB0], [xb, yb, zB1], [xb, yb, zA1],
        [[zA0 / SHEET, ya / SHEET], [zB0 / SHEET, ya / SHEET], [zB1 / SHEET, yb / SHEET], [zA1 / SHEET, yb / SHEET]]);
    }
  }

  // Scenery: crash mats in front of the wall, and a floor.
  const xMin = wall.sections[0].x[0], xMax = wall.sections.at(-1).x[1];
  const reach = Math.max(...wall.sections.flatMap(s => s.profile.map(([, z]) => z)));
  const mats = new MeshBuilder();
  mats.box([xMin - 0.2, xMax + 0.2], [-MAT_T, 0], [0, Math.max(2.5, reach + 1.6)]);
  const floor = new MeshBuilder();
  floor.quad([-14, -MAT_T - 0.001, 16], [14, -MAT_T - 0.001, 16], [14, -MAT_T - 0.001, -8], [-14, -MAT_T - 0.001, -8]);

  const materials = [
    ...paints.map(p => ({ name: `paint-${p}`, color: PAINT[p], roughness: 0.92, doubleSided: true, texture })),
    { name: 'mat', color: [0.035, 0.04, 0.055, 1], roughness: 0.97 },
    { name: 'floor', color: [0.06, 0.06, 0.08, 1], roughness: 1 },
  ];
  const meshes = [
    ...paints.map((p, i) => ({ name: `wall-${p}`, primitives: [builders.get(p).primitive(i)] })),
    { name: 'noplace-mats', primitives: [mats.primitive(paints.length)] },
    { name: 'noplace-floor', primitives: [floor.primitive(paints.length + 1)] },
  ];
  return { meshes, materials };
}

// ── main ────────────────────────────────────────────────────────────────────

const texture = wallTexture();
console.log(`texture ${(texture.length / 1024).toFixed(0)} kB`);
for (const wall of WALLS) {
  const bytes = writeGLB(join(OUT_DIR, `${wall.slug}.glb`), buildWall(wall, texture));
  console.log(`✓ ${wall.slug.padEnd(14)} ${(bytes / 1024).toFixed(0)} kB`);
}
