'use client';

import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { firstGeometry } from './holdTransform';

/**
 * Renders small PNG previews of hold models with ONE shared offscreen WebGL
 * renderer. Browsers cap live WebGL contexts (~16), so a <Canvas> per library
 * card would break; snapshotting to data URLs keeps it to a single context.
 */

const SIZE = 160; // px, rendered at 2x for crisp 80px thumbnails

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;
let mesh: THREE.Mesh;

const loader = new GLTFLoader();
const geometries = new Map<string, Promise<THREE.BufferGeometry>>();
const thumbnails = new Map<string, Promise<string>>();

function setup() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE, false);
  renderer.setClearColor(0x000000, 0);

  scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404050, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(1.5, 2.5, 3);
  scene.add(key);

  camera = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
  mesh = new THREE.Mesh(undefined, new THREE.MeshStandardMaterial({ roughness: 0.75 }));
  scene.add(mesh);
}

function loadGeometry(url: string): Promise<THREE.BufferGeometry> {
  if (!geometries.has(url)) {
    geometries.set(url, loader.loadAsync(url).then(gltf => {
      const g = firstGeometry(gltf.scene);
      if (!g) throw new Error(`no mesh in ${url}`);
      g.computeBoundingSphere();
      return g;
    }));
  }
  return geometries.get(url)!;
}

async function render(url: string, color: string): Promise<string> {
  const geometry = await loadGeometry(url);
  if (!renderer) setup();

  mesh.geometry = geometry;
  const mat = mesh.material as THREE.MeshStandardMaterial;
  mat.color.set(color);
  if (mat.vertexColors !== !!geometry.attributes.color) {
    mat.vertexColors = !!geometry.attributes.color;
    mat.needsUpdate = true;
  }
  // Three-quarter view from slightly above, as a setter sees a hold on the
  // wall: the face, the incut on top, and the depth off the wall all read.
  mesh.rotation.set(0.4, -0.6, 0);
  mesh.updateMatrix();

  // Rotation happens about the model origin (the flat back), not the bounding
  // centre, so rotate the centre too before cancelling it out.
  const { center, radius } = geometry.boundingSphere!;
  mesh.position.copy(center).applyEuler(mesh.rotation).multiplyScalar(-1);
  const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.05;
  camera.position.set(0, 0, dist);
  camera.lookAt(0, 0, 0);

  renderer!.render(scene, camera);
  return renderer!.domElement.toDataURL('image/png');
}

/** Data-URL preview of a hold model tinted `color`; null while rendering. */
export function useHoldThumbnail(modelUrl: string, color: string): string | null {
  const key = `${modelUrl}|${color}`;
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (!thumbnails.has(key)) thumbnails.set(key, render(modelUrl, color));
    thumbnails.get(key)!
      .then(url => { if (alive) setSrc(url); })
      .catch(() => { thumbnails.delete(key); });
    return () => { alive = false; };
  }, [key, modelUrl, color]);

  return src;
}
