'use client';

import { useMemo } from 'react';
import { useGLTF, Outlines } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import type { Vector3D } from '@betadraft3d/types';
import { firstGeometry, holdQuaternion } from '../lib/holdTransform';

interface Props {
  modelUrl: string;
  color: string;
  position: Vector3D;
  normal: Vector3D;
  rotation: number;
  /** Translucent preview under the cursor while placing. */
  ghost?: boolean;
  /** Faded out: holds that aren't the focus (other routes on the wall). */
  dimmed?: boolean;
  selected?: boolean;
  onClick?: () => void;
}

export default function HoldModel({
  modelUrl, color, position, normal, rotation, ghost, dimmed, selected, onClick,
}: Props) {
  const { scene } = useGLTF(modelUrl);
  const geometry = useMemo(() => firstGeometry(scene), [scene]);
  const quaternion = useMemo(
    () => holdQuaternion(normal, rotation),
    [normal.x, normal.y, normal.z, rotation], // eslint-disable-line react-hooks/exhaustive-deps
  );

  if (!geometry) return null;

  const opacity = ghost ? 0.6 : dimmed ? 0.3 : 1;

  function handleClick(e: ThreeEvent<MouseEvent>) {
    if (!onClick) return;
    e.stopPropagation(); // don't also place a hold on the wall behind
    onClick();
  }

  return (
    <mesh
      geometry={geometry}
      position={[position.x, position.y, position.z]}
      quaternion={quaternion}
      castShadow={!ghost && !dimmed}
      onClick={handleClick}
      // Ghosts must not block the raycast that positions them.
      raycast={ghost ? () => null : undefined}
    >
      <meshStandardMaterial
        color={color}
        // Generated holds bake shading (incuts, bolt hole) into vertex colours,
        // which multiply the inventory colour.
        vertexColors={!!geometry.attributes.color}
        roughness={0.7}
        metalness={0}
        transparent={opacity < 1}
        opacity={opacity}
        depthWrite={opacity === 1}
      />
      {selected && <Outlines thickness={0.006} color="#ffffff" />}
    </mesh>
  );
}
