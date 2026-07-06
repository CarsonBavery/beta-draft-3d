/**
 * Generates a minimal GLB file representing a 4m × 6m wall plane for use
 * as a test asset until the mesh-processor produces real scans (Phase 11).
 *
 * Output: apps/web/public/test-wall.glb
 * Run:    node scripts/gen-test-wall.mjs
 */

import { writeFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dirname, '..', 'apps', 'web', 'public', 'test-wall.glb');

// ── geometry ─────────────────────────────────────────────────────────────────
// 4 vertices: corners of a 4m wide × 6m tall wall panel at z = 0, facing +z.
// Layout (from camera perspective):
//   2 ── 3
//   │  ╲ │
//   0 ── 1
const positions = new Float32Array([
  -2, -3, 0,  // 0 bottom-left
   2, -3, 0,  // 1 bottom-right
  -2,  3, 0,  // 2 top-left
   2,  3, 0,  // 3 top-right
]);

const normals = new Float32Array([
  0, 0, 1,    // all face +z (toward the viewer)
  0, 0, 1,
  0, 0, 1,
  0, 0, 1,
]);

// Two triangles: (0,1,2) and (1,3,2)
const indices = new Uint16Array([0, 1, 2, 1, 3, 2]);

// ── binary buffer ─────────────────────────────────────────────────────────────
const posBytes  = Buffer.from(positions.buffer);
const normBytes = Buffer.from(normals.buffer);
const idxBytes  = Buffer.from(indices.buffer);

const binRaw = Buffer.concat([posBytes, normBytes, idxBytes]);
const binLen = Math.ceil(binRaw.length / 4) * 4;
const bin    = Buffer.alloc(binLen, 0x00);
binRaw.copy(bin);

// ── glTF JSON ─────────────────────────────────────────────────────────────────
const posOffset  = 0;
const normOffset = posBytes.length;
const idxOffset  = posBytes.length + normBytes.length;

const gltf = {
  asset: { version: '2.0', generator: 'BetaDraft3D gen-test-wall' },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes:  [{ mesh: 0, name: 'wall-panel' }],
  meshes: [{
    name: 'WallPanelMesh',
    primitives: [{
      attributes: { POSITION: 0, NORMAL: 1 },
      indices: 2,
      material: 0,
    }],
  }],
  materials: [{
    name: 'WallMaterial',
    pbrMetallicRoughness: {
      baseColorFactor: [0.545, 0.451, 0.333, 1.0],
      roughnessFactor: 0.85,
      metallicFactor:  0.05,
    },
    doubleSided: true,
  }],
  accessors: [
    { // 0 — POSITION
      bufferView: 0, byteOffset: 0,
      componentType: 5126, count: 4, type: 'VEC3',
      min: [-2, -3, 0], max: [2, 3, 0],
    },
    { // 1 — NORMAL
      bufferView: 1, byteOffset: 0,
      componentType: 5126, count: 4, type: 'VEC3',
    },
    { // 2 — indices
      bufferView: 2, byteOffset: 0,
      componentType: 5123, count: 6, type: 'SCALAR',
    },
  ],
  bufferViews: [
    { buffer: 0, byteOffset: posOffset,  byteLength: posBytes.length,  target: 34962 }, // ARRAY_BUFFER
    { buffer: 0, byteOffset: normOffset, byteLength: normBytes.length, target: 34962 },
    { buffer: 0, byteOffset: idxOffset,  byteLength: idxBytes.length,  target: 34963 }, // ELEMENT_ARRAY_BUFFER
  ],
  buffers: [{ byteLength: binLen }],
};

// ── assemble GLB ──────────────────────────────────────────────────────────────
const jsonRaw = Buffer.from(JSON.stringify(gltf), 'utf8');
const jsonLen = Math.ceil(jsonRaw.length / 4) * 4;
const jsonBuf = Buffer.alloc(jsonLen, 0x20); // pad with spaces
jsonRaw.copy(jsonBuf);

const totalLen = 12 + 8 + jsonLen + 8 + binLen;

const header = Buffer.allocUnsafe(12);
header.writeUInt32LE(0x46546C67, 0); // magic 'glTF'
header.writeUInt32LE(2,           4); // version
header.writeUInt32LE(totalLen,    8); // total file length

const jsonChunk = Buffer.allocUnsafe(8);
jsonChunk.writeUInt32LE(jsonLen,     0);
jsonChunk.writeUInt32LE(0x4E4F534A, 4); // 'JSON'

const binChunk = Buffer.allocUnsafe(8);
binChunk.writeUInt32LE(binLen,      0);
binChunk.writeUInt32LE(0x004E4942, 4); // 'BIN\0'

mkdirSync(join(__dirname, '..', 'apps', 'web', 'public'), { recursive: true });
writeFileSync(OUT, Buffer.concat([header, jsonChunk, jsonBuf, binChunk, bin]));
console.log(`✓ ${OUT}  (${totalLen} bytes)`);
