/**
 * Minimal, dependency-free glTF 2.0 binary (.glb) and PNG writers for the
 * asset generators in scripts/.
 *
 * writeGLB(path, { meshes, materials })
 *   meshes:    [{ name, primitives: [{ positions, normals, uvs?, colors?, indices?, material }] }]
 *              positions/normals: Float32Array (xyz), uvs: Float32Array (uv),
 *              colors: Float32Array (rgb, linear 0–1) or Uint8Array (rgba bytes),
 *              indices: Uint32Array (written as 16-bit when they fit)
 *   materials: [{ name, color: [r,g,b,a], roughness, metallic?, doubleSided?, texture?: Buffer (PNG) }]
 */

import { writeFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';
import { deflateSync } from 'zlib';

const FLOAT = 5126, UINT = 5125, USHORT = 5123, UBYTE = 5121;
const ARRAY_BUFFER = 34962, ELEMENT_ARRAY_BUFFER = 34963;
const REPEAT = 10497, LINEAR = 9729, LINEAR_MIPMAP_LINEAR = 9987;

function minMax3(a) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < a.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      if (a[i + k] < min[k]) min[k] = a[i + k];
      if (a[i + k] > max[k]) max[k] = a[i + k];
    }
  }
  return { min, max };
}

export function buildGLB({ meshes, materials }) {
  const chunks = [];
  let offset = 0;
  const bufferViews = [], accessors = [];

  function addView(buf, target) {
    const pad = (4 - (offset % 4)) % 4;
    if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, ...(target ? { target } : {}) });
    chunks.push(buf);
    offset += buf.length;
    return bufferViews.length - 1;
  }

  function addAccessor(typed, type, componentType, target, extra = {}) {
    const view = addView(Buffer.from(typed.buffer, typed.byteOffset, typed.byteLength), target);
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type];
    accessors.push({ bufferView: view, componentType, count: typed.length / size, type, ...extra });
    return accessors.length - 1;
  }

  const images = [], textures = [];
  const textureIndex = new Map(); // same PNG buffer → one embedded image
  const gltfMaterials = materials.map(m => {
    const pbr = {
      baseColorFactor: m.color ?? [1, 1, 1, 1],
      roughnessFactor: m.roughness ?? 0.8,
      metallicFactor: m.metallic ?? 0,
    };
    if (m.texture) {
      if (!textureIndex.has(m.texture)) {
        images.push({ bufferView: addView(m.texture), mimeType: 'image/png' });
        textures.push({ source: images.length - 1, sampler: 0 });
        textureIndex.set(m.texture, textures.length - 1);
      }
      pbr.baseColorTexture = { index: textureIndex.get(m.texture) };
    }
    return { name: m.name, pbrMetallicRoughness: pbr, doubleSided: !!m.doubleSided };
  });

  const gltfMeshes = meshes.map(mesh => ({
    name: mesh.name,
    primitives: mesh.primitives.map(p => {
      const attributes = {
        POSITION: addAccessor(p.positions, 'VEC3', FLOAT, ARRAY_BUFFER, minMax3(p.positions)),
        NORMAL: addAccessor(p.normals, 'VEC3', FLOAT, ARRAY_BUFFER),
      };
      if (p.uvs) attributes.TEXCOORD_0 = addAccessor(p.uvs, 'VEC2', FLOAT, ARRAY_BUFFER);
      if (p.colors) {
        // Float RGB, or compact normalised RGBA bytes (Uint8Array).
        attributes.COLOR_0 = p.colors instanceof Uint8Array
          ? addAccessor(p.colors, 'VEC4', UBYTE, ARRAY_BUFFER, { normalized: true })
          : addAccessor(p.colors, 'VEC3', FLOAT, ARRAY_BUFFER);
      }
      const prim = { attributes, material: p.material };
      if (p.indices) {
        const count = p.positions.length / 3;
        prim.indices = count <= 65535
          ? addAccessor(Uint16Array.from(p.indices), 'SCALAR', USHORT, ELEMENT_ARRAY_BUFFER)
          : addAccessor(p.indices, 'SCALAR', UINT, ELEMENT_ARRAY_BUFFER);
      }
      return prim;
    }),
  }));

  const bin = Buffer.concat(chunks);
  const binPadded = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);

  const gltf = {
    asset: { version: '2.0', generator: 'BetaDraft3D asset generator' },
    scene: 0,
    scenes: [{ nodes: gltfMeshes.map((_, i) => i) }],
    nodes: gltfMeshes.map((m, i) => ({ mesh: i, name: m.name })),
    meshes: gltfMeshes,
    materials: gltfMaterials,
    accessors,
    bufferViews,
    buffers: [{ byteLength: binPadded.length }],
  };
  if (textures.length) {
    gltf.images = images;
    gltf.textures = textures;
    gltf.samplers = [{ magFilter: LINEAR, minFilter: LINEAR_MIPMAP_LINEAR, wrapS: REPEAT, wrapT: REPEAT }];
  }

  const jsonRaw = Buffer.from(JSON.stringify(gltf), 'utf8');
  const json = Buffer.concat([jsonRaw, Buffer.alloc((4 - (jsonRaw.length % 4)) % 4, 0x20)]);

  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0); // 'glTF'
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(12 + 8 + json.length + 8 + binPadded.length, 8);
  const jsonHead = Buffer.alloc(8);
  jsonHead.writeUInt32LE(json.length, 0);
  jsonHead.writeUInt32LE(0x4e4f534a, 4); // 'JSON'
  const binHead = Buffer.alloc(8);
  binHead.writeUInt32LE(binPadded.length, 0);
  binHead.writeUInt32LE(0x004e4942, 4); // 'BIN\0'
  return Buffer.concat([header, jsonHead, json, binHead, binPadded]);
}

export function writeGLB(path, scene) {
  mkdirSync(dirname(path), { recursive: true });
  const glb = buildGLB(scene);
  writeFileSync(path, glb);
  return glb.length;
}

// ── PNG ──────────────────────────────────────────────────────────────────────

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}

/** Encode 8-bit RGB pixels (Uint8Array, length w*h*3) as a PNG. */
export function encodePNG(width, height, rgb) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 3 + 1)] = 0; // filter: none
    Buffer.from(rgb.buffer, rgb.byteOffset + y * width * 3, width * 3).copy(raw, y * (width * 3 + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8-bit, truecolour RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── noise ────────────────────────────────────────────────────────────────────

export function mulberry32(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
