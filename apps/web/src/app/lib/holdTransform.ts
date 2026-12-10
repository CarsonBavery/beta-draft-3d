import * as THREE from 'three';
import type { Vector3D } from '@betadraft3d/types';

const WORLD_UP = new THREE.Vector3(0, 1, 0);
// On a roof or floor the wall normal is (anti)parallel to world up, so "up"
// on the hold is undefined. Point it out of the wall into the room instead.
const ROOF_UP = new THREE.Vector3(0, 0, 1);

/**
 * Orientation for a hold mounted on a wall.
 *
 * Hold models have their flat back on the XY plane, +Z out of the wall and +Y
 * up. We align model +Z with the surface normal and model +Y with world-up
 * projected onto the wall, so an unrotated hold stands "upright" on slabs,
 * verticals and overhangs alike. `rotation` then spins it around the normal.
 */
export function holdQuaternion(normal: Vector3D, rotation: number): THREE.Quaternion {
  const z = new THREE.Vector3(normal.x, normal.y, normal.z).normalize();

  let y = WORLD_UP.clone().addScaledVector(z, -WORLD_UP.dot(z));
  if (y.lengthSq() < 1e-6) y = ROOF_UP.clone().addScaledVector(z, -ROOF_UP.dot(z));
  y.normalize();

  const x = new THREE.Vector3().crossVectors(y, z);
  const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  return q.premultiply(new THREE.Quaternion().setFromAxisAngle(z, rotation));
}

/** First mesh geometry in a loaded glTF scene. */
export function firstGeometry(root: THREE.Object3D): THREE.BufferGeometry | null {
  let found: THREE.BufferGeometry | null = null;
  root.traverse(o => {
    if (!found && (o as THREE.Mesh).isMesh) found = (o as THREE.Mesh).geometry;
  });
  return found;
}
