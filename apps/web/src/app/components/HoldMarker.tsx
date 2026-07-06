'use client';

import type { Hold } from '@betadraft3d/types';

interface Props {
  hold: Hold;
}

export default function HoldMarker({ hold }: Props) {
  const { x, y, z } = hold.coordinate;

  return (
    // Offset z by one sphere radius so the marker sits on the surface rather than clipping into it.
    <mesh position={[x, y, z + 0.09]}>
      <sphereGeometry args={[0.08, 16, 16]} />
      <meshStandardMaterial color={hold.color} roughness={0.3} metalness={0.15} />
    </mesh>
  );
}
