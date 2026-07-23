'use client';

import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import type { Hold } from '@betadraft3d/types';

interface Props {
  hold: Hold;
  index: number;
  onClick?: () => void;
}

export default function HoldMarker({ hold, index, onClick }: Props) {
  const { x, y, z } = hold.coordinate;

  function handleClick(event: ThreeEvent<MouseEvent>) {
    // Always stop propagation so clicks on holds don't also fire the wall placement handler.
    event.stopPropagation();
    onClick?.();
  }

  return (
    <group position={[x, y, z + 0.09]}>
      <mesh onClick={handleClick}>
        <sphereGeometry args={[0.08, 16, 16]} />
        <meshStandardMaterial color={hold.color} roughness={0.3} metalness={0.15} />
      </mesh>
      {/* Sequence label — rendered as DOM so no troika-three-text worker dependency */}
      <Html
        position={[0, 0.15, 0]}
        center
        zIndexRange={[0, 10]}
        style={{ pointerEvents: 'none', userSelect: 'none' }}
      >
        <span style={{
          color:      'white',
          fontSize:   '11px',
          fontWeight: 700,
          fontFamily: 'monospace',
          textShadow: '0 1px 3px rgba(0,0,0,0.85)',
          display:    'block',
          width:      '16px',
          textAlign:  'center',
        }}>
          {index}
        </span>
      </Html>
    </group>
  );
}
