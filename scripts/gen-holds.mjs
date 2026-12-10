/**
 * Generates the starter hold library: original, procedurally shaped climbing
 * holds exported as .glb files.
 *
 * Output: apps/web/public/holds/<slug>.glb
 * Run:    node scripts/gen-holds.mjs
 *
 * Model-space convention (every hold, generated or uploaded, must follow it):
 *   - The wall is the XY plane; the hold's flat back sits at z ≈ 0.
 *   - +Z points out of the wall, +Y is "up" on the wall.
 *   - Units are metres; the origin is the centre of the hold's footprint.
 * The viewer aligns +Z to the wall's surface normal when a hold is placed.
 *
 * Holds are exported white with greyscale vertex colours (baked shading:
 * darker incuts and pockets, a bolt hole, faint mottling); the app multiplies
 * them by the inventory colour.
 *
 * DESIGNS below must stay in sync with hold_designs rows in
 * services/core-api/internal/db/seed.sql (matched by slug → model_url).
 */

import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { writeGLB, mulberry32 } from './lib/glb.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT_DIR = join(__dirname, '..', 'apps', 'web', 'public', 'holds');

export const DESIGNS = [
  { slug: 'jug-bucket-m',    kind: 'jug',    size: 'm',  seed: 11 },
  { slug: 'jug-handlebar-l', kind: 'jug',    size: 'l',  seed: 12 },
  { slug: 'jug-chunk-s',     kind: 'jug',    size: 's',  seed: 13 },
  { slug: 'crimp-razor-xs',  kind: 'crimp',  size: 'xs', seed: 21 },
  { slug: 'crimp-ledge-s',   kind: 'crimp',  size: 's',  seed: 22 },
  { slug: 'crimp-shelf-m',   kind: 'crimp',  size: 'm',  seed: 23 },
  { slug: 'sloper-dome-l',   kind: 'sloper', size: 'l',  seed: 31 },
  { slug: 'sloper-palm-m',   kind: 'sloper', size: 'm',  seed: 32 },
  { slug: 'pinch-fin-m',     kind: 'pinch',  size: 'm',  seed: 41 },
  { slug: 'pinch-tooth-s',   kind: 'pinch',  size: 's',  seed: 42 },
  { slug: 'pocket-mono-s',   kind: 'pocket', size: 's',  seed: 51 },
  { slug: 'pocket-twofer-m', kind: 'pocket', size: 'm',  seed: 52 },
  { slug: 'volume-ridge-xl', kind: 'volume', size: 'xl', seed: 61 },
  { slug: 'volume-wedge-l',  kind: 'volume', size: 'l',  seed: 62 },
];

const SIZE_SCALE = { xs: 0.6, s: 0.8, m: 1.0, l: 1.3, xl: 1.7 };

// Base half-extents (metres) at size "m", surface bumpiness, and where the
// bolt hole sits on the face (unit-sphere x/y; null = screw-on, no bolt).
const KIND = {
  jug:    { r: [0.100, 0.075, 0.080], noise: 0.08, bolt: [0, -0.35] },
  crimp:  { r: [0.065, 0.030, 0.035], noise: 0.05, bolt: null },
  sloper: { r: [0.130, 0.110, 0.055], noise: 0.05, bolt: [0, -0.1] },
  pinch:  { r: [0.040, 0.100, 0.060], noise: 0.07, bolt: [0, -0.2] },
  pocket: { r: [0.075, 0.070, 0.060], noise: 0.07, bolt: [0, -0.5] },
  volume: { r: [0.320, 0.260, 0.180], noise: 0.00, bolt: null },
};

const BOLT_CORE = 0.0075; // m: dark hex-bolt head
const BOLT_SINK = 0.016;  // m: countersink around it

// ── helpers ─────────────────────────────────────────────────────────────────

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Smooth seeded noise on the unit sphere: a sum of random plane waves. */
function makeNoise(rand, amplitude, count = 5, fMin = 2, fMax = 5) {
  const waves = Array.from({ length: count }, () => {
    const k = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
    return { k, freq: fMin + rand() * (fMax - fMin), phase: rand() * Math.PI * 2, amp: amplitude * (0.4 + rand() * 0.6) };
  });
  return n => waves.reduce((s, w) => s + w.amp * Math.sin(w.freq * w.k.dot(n) + w.phase), 0);
}

// ── shape ───────────────────────────────────────────────────────────────────

/**
 * Map a unit-sphere direction n to a point on the hold's surface.
 * Returns the point plus `carve` (0–1, how deep a feature cut in here, used
 * for baked shading) and `bolt` (0–1, inside the bolt head).
 */
function shapePoint(kind, n, r, noise, boltAt) {
  const [rx, ry, rz] = r;
  const k = 1 + noise(n);
  const p = new THREE.Vector3(n.x * rx * k, n.y * ry * k, n.z * rz * k);
  let carve = 0;

  switch (kind) {
    case 'jug': {
      // Deep incut bucket across the top-front, leaving a lip to pull on.
      const t = smoothstep(0.05, 0.75, n.y) * smoothstep(-0.15, 0.55, n.z);
      p.z -= 0.8 * rz * t;
      p.y -= 0.45 * ry * t;
      carve = t;
      break;
    }
    case 'crimp': {
      // Flat-topped, slightly incut edge.
      if (n.y > 0.25) p.y = Math.min(p.y, ry * 0.5);
      const t = smoothstep(0.25, 0.9, n.y) * smoothstep(0, 0.8, n.z);
      p.z -= 0.35 * rz * t;
      carve = 0.7 * t;
      break;
    }
    case 'sloper': {
      // Rounded top that rolls away: nothing positive to grab.
      p.y *= 1 - 0.3 * Math.max(n.y, 0);
      break;
    }
    case 'pinch': {
      // Flattened, tapering sides to squeeze.
      p.x *= 0.72 * (1 - 0.25 * Math.max(n.y, 0));
      break;
    }
    case 'pocket': {
      // A deep finger hole above centre.
      const d2 = n.x * n.x + (n.y - 0.15) * (n.y - 0.15);
      const t = Math.exp(-d2 / 0.05) * smoothstep(0, 0.5, n.z);
      p.z -= rz * 1.1 * t;
      carve = t;
      break;
    }
  }

  // Countersunk bolt hole on the face.
  let bolt = 0;
  if (boltAt && n.z > 0.3) {
    const d = Math.hypot((n.x - boltAt[0]) * rx, (n.y - boltAt[1]) * ry);
    const sink = 1 - smoothstep(BOLT_CORE, BOLT_SINK, d);
    p.z -= 0.008 * sink;
    bolt = 1 - smoothstep(BOLT_CORE * 0.7, BOLT_CORE, d);
    carve = Math.max(carve, 0.5 * sink);
  }

  // Flatten the back onto the wall plane.
  if (p.z < 0) p.z *= 0.03;
  return { p, carve, bolt };
}

function buildGeometry({ kind, size, seed }) {
  const rand  = mulberry32(seed);
  const base  = KIND[kind];
  const scale = SIZE_SCALE[size];
  // Small per-design proportion jitter so two jugs never look identical.
  const r = base.r.map(v => v * scale * (0.85 + rand() * 0.3));
  const noise = makeNoise(rand, base.noise);
  const mottle = makeNoise(rand, 1, 6, 8, 16); // high-frequency, for colour only

  let geo;
  if (kind === 'volume') {
    // Faceted: low detail, non-indexed so every face keeps a flat normal.
    geo = new THREE.IcosahedronGeometry(1, 1);
    geo.deleteAttribute('uv');
    const pos = geo.attributes.position;
    const jitter = new Map(); // shared corners move together
    for (let i = 0; i < pos.count; i++) {
      const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(v => v.toFixed(4)).join(',');
      if (!jitter.has(key)) jitter.set(key, 0.85 + rand() * 0.3);
      const n = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const { p } = shapePoint(kind, n, r, () => jitter.get(key) - 1, null);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    geo.computeVertexNormals();
    // Faint per-face tone variation so facets read even under flat light.
    const colors = new Float32Array(pos.count * 3);
    for (let f = 0; f < pos.count; f += 3) {
      const tone = 0.9 + rand() * 0.1;
      for (let v = 0; v < 3; v++) colors.set([tone, tone, tone], (f + v) * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  } else {
    // Smooth: dense sphere (20·(detail+1)² ≈ 4.5k triangles), welded so
    // normals average across faces.
    geo = new THREE.IcosahedronGeometry(1, 14);
    geo.deleteAttribute('normal');
    geo.deleteAttribute('uv');
    geo = mergeVertices(geo);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const n = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const { p, carve, bolt } = shapePoint(kind, n, r, noise, base.bolt);
      pos.setXYZ(i, p.x, p.y, p.z);
      // Baked shading: occlusion in carved areas, a dark bolt head, mottling.
      let c = (1 - 0.5 * carve) * (1 + 0.035 * mottle(n));
      c *= 1 - 0.88 * bolt;
      colors.set([c, c, c], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
  }
  geo.computeBoundingBox();
  return geo;
}

// ── main ────────────────────────────────────────────────────────────────────

/** Float RGB (0–1) → RGBA bytes: a quarter of the size, plenty for shading. */
function toRGBA8(rgb) {
  const out = new Uint8Array((rgb.length / 3) * 4);
  for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) {
    out[j]     = Math.round(Math.min(1, rgb[i])     * 255);
    out[j + 1] = Math.round(Math.min(1, rgb[i + 1]) * 255);
    out[j + 2] = Math.round(Math.min(1, rgb[i + 2]) * 255);
    out[j + 3] = 255;
  }
  return out;
}

for (const d of DESIGNS) {
  const geo = buildGeometry(d);
  const bytes = writeGLB(join(OUT_DIR, `${d.slug}.glb`), {
    meshes: [{
      name: d.slug,
      primitives: [{
        positions: new Float32Array(geo.attributes.position.array),
        normals: new Float32Array(geo.attributes.normal.array),
        colors: toRGBA8(geo.attributes.color.array),
        indices: geo.index ? new Uint32Array(geo.index.array) : undefined,
        material: 0,
      }],
    }],
    materials: [{ name: 'hold', color: [1, 1, 1, 1], roughness: 0.82 }],
  });
  const s = new THREE.Vector3();
  geo.boundingBox.getSize(s);
  console.log(
    `✓ ${d.slug.padEnd(16)} ${(bytes / 1024).toFixed(1).padStart(6)} kB  ` +
    `${(s.x * 100).toFixed(0)}×${(s.y * 100).toFixed(0)}×${(s.z * 100).toFixed(0)} cm`,
  );
}
