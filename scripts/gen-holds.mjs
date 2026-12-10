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
 * Holds are exported white; the app tints them with the inventory colour.
 * DESIGNS below must stay in sync with hold_designs rows in
 * services/core-api/internal/db/seed.sql (matched by slug → model_url).
 */

import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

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

// Base half-extents (metres) at size "m", and how bumpy the surface is.
const KIND = {
  jug:    { r: [0.100, 0.075, 0.075], noise: 0.07 },
  crimp:  { r: [0.065, 0.030, 0.035], noise: 0.05 },
  sloper: { r: [0.130, 0.110, 0.055], noise: 0.04 },
  pinch:  { r: [0.040, 0.100, 0.060], noise: 0.06 },
  pocket: { r: [0.075, 0.070, 0.055], noise: 0.06 },
  volume: { r: [0.320, 0.260, 0.180], noise: 0.00 },
};

// ── helpers ─────────────────────────────────────────────────────────────────

function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Smooth seeded noise on the unit sphere: a sum of a few random plane waves. */
function makeNoise(rand, amplitude) {
  const waves = Array.from({ length: 5 }, () => {
    const k = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize();
    return { k, freq: 2 + rand() * 3, phase: rand() * Math.PI * 2, amp: amplitude * (0.4 + rand() * 0.6) };
  });
  return n => waves.reduce((s, w) => s + w.amp * Math.sin(w.freq * w.k.dot(n) + w.phase), 0);
}

// ── shape ───────────────────────────────────────────────────────────────────

/** Map a unit-sphere direction n to a point on the hold's surface. */
function shapePoint(kind, n, r, noise) {
  const [rx, ry, rz] = r;
  const k = 1 + noise(n);
  const p = new THREE.Vector3(n.x * rx * k, n.y * ry * k, n.z * rz * k);

  switch (kind) {
    case 'jug': {
      // Scoop out the top-front to form an incut "bucket" with a lip.
      const t = smoothstep(0.15, 0.85, n.y) * smoothstep(0.0, 0.6, n.z);
      p.z -= 0.55 * rz * t;
      p.y -= 0.35 * ry * t;
      break;
    }
    case 'crimp': {
      // Flat-topped edge.
      if (n.y > 0.3) p.y = Math.min(p.y, ry * 0.55);
      p.z -= 0.25 * rz * smoothstep(0.3, 0.9, n.y) * smoothstep(0, 0.8, n.z);
      break;
    }
    case 'sloper': {
      // Rounded top that rolls away — no positive edge to grab.
      p.y *= 1 - 0.25 * Math.max(n.y, 0);
      break;
    }
    case 'pinch': {
      // Slightly flattened sides to squeeze.
      p.x *= 0.85;
      break;
    }
    case 'pocket': {
      // A finger hole in the face, a little above centre.
      const d2 = n.x * n.x + (n.y - 0.1) * (n.y - 0.1);
      p.z -= rz * 0.85 * Math.exp(-d2 / 0.04) * smoothstep(0, 0.5, n.z);
      break;
    }
  }

  // Flatten the back onto the wall plane.
  if (p.z < 0) p.z *= 0.03;
  return p;
}

function buildGeometry({ kind, size, seed }) {
  const rand  = mulberry32(seed);
  const base  = KIND[kind];
  const scale = SIZE_SCALE[size];
  // Small per-design proportion jitter so two jugs never look identical.
  const r = base.r.map(v => v * scale * (0.85 + rand() * 0.3));
  const noise = makeNoise(rand, base.noise);

  let geo;
  if (kind === 'volume') {
    // Faceted: low-detail, non-indexed so every face gets its own flat normal.
    geo = new THREE.IcosahedronGeometry(1, 1);
    const pos = geo.attributes.position;
    const jitter = new Map(); // keep shared corners welded while jittering
    for (let i = 0; i < pos.count; i++) {
      const key = [pos.getX(i), pos.getY(i), pos.getZ(i)].map(v => v.toFixed(4)).join(',');
      if (!jitter.has(key)) jitter.set(key, 0.85 + rand() * 0.3);
      const n = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const p = shapePoint(kind, n.multiplyScalar(1), r, () => jitter.get(key) - 1);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    geo.deleteAttribute('uv');
    geo.computeVertexNormals();
  } else {
    // Smooth: dense sphere, welded so normals are averaged across faces.
    geo = new THREE.IcosahedronGeometry(1, 5);
    geo.deleteAttribute('normal');
    geo.deleteAttribute('uv');
    geo = mergeVertices(geo);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const n = new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i)).normalize();
      const p = shapePoint(kind, n, r, noise);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    geo.computeVertexNormals();
  }
  geo.computeBoundingBox();
  return geo;
}

// ── GLB writer ──────────────────────────────────────────────────────────────

function pad4(buf, fill) {
  const len = Math.ceil(buf.length / 4) * 4;
  if (len === buf.length) return buf;
  const out = Buffer.alloc(len, fill);
  buf.copy(out);
  return out;
}

function toGLB(geo, name) {
  const positions = Buffer.from(new Float32Array(geo.attributes.position.array).buffer);
  const normals   = Buffer.from(new Float32Array(geo.attributes.normal.array).buffer);
  const count     = geo.attributes.position.count;
  const indexArr  = geo.index ? new Uint32Array(geo.index.array) : null;
  const indices   = indexArr ? Buffer.from(indexArr.buffer) : Buffer.alloc(0);

  const bin = pad4(Buffer.concat([positions, normals, indices]), 0);
  const { min, max } = geo.boundingBox;

  const accessors = [
    { bufferView: 0, componentType: 5126, count, type: 'VEC3', min: min.toArray(), max: max.toArray() },
    { bufferView: 1, componentType: 5126, count, type: 'VEC3' },
  ];
  const bufferViews = [
    { buffer: 0, byteOffset: 0,                byteLength: positions.length, target: 34962 },
    { buffer: 0, byteOffset: positions.length, byteLength: normals.length,   target: 34962 },
  ];
  const primitive = { attributes: { POSITION: 0, NORMAL: 1 }, material: 0 };
  if (indexArr) {
    accessors.push({ bufferView: 2, componentType: 5125, count: indexArr.length, type: 'SCALAR' });
    bufferViews.push({ buffer: 0, byteOffset: positions.length + normals.length, byteLength: indices.length, target: 34963 });
    primitive.indices = 2;
  }

  const gltf = {
    asset: { version: '2.0', generator: 'BetaDraft3D gen-holds' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name }],
    meshes: [{ name, primitives: [primitive] }],
    materials: [{ name: 'hold', pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], roughnessFactor: 0.8, metallicFactor: 0 } }],
    accessors,
    bufferViews,
    buffers: [{ byteLength: bin.length }],
  };

  const json = pad4(Buffer.from(JSON.stringify(gltf), 'utf8'), 0x20);
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8);
  const jsonHead = Buffer.alloc(8);
  jsonHead.writeUInt32LE(json.length, 0);
  jsonHead.writeUInt32LE(0x4e4f534a, 4); // 'JSON'
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(bin.length, 0);
  binHead.writeUInt32LE(0x004e4942, 4); // 'BIN\0'
  return Buffer.concat([header, jsonHead, json, binHead, bin]);
}

// ── main ────────────────────────────────────────────────────────────────────

mkdirSync(OUT_DIR, { recursive: true });
for (const d of DESIGNS) {
  const geo = buildGeometry(d);
  const glb = toGLB(geo, d.slug);
  writeFileSync(join(OUT_DIR, `${d.slug}.glb`), glb);
  const s = new THREE.Vector3();
  geo.boundingBox.getSize(s);
  console.log(
    `✓ ${d.slug.padEnd(16)} ${(glb.length / 1024).toFixed(1).padStart(6)} kB  ` +
    `${(s.x * 100).toFixed(0)}×${(s.y * 100).toFixed(0)}×${(s.z * 100).toFixed(0)} cm`,
  );
}
