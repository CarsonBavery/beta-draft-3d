'use client';

import { Suspense, Component, type ReactNode } from 'react';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import type { Hold, Vector3D } from '@betadraft3d/types';
import HoldMarker from './HoldMarker';

interface Props {
  meshUrl?: string;
  holds?: Hold[];
  onHoldPlaced?: (coord: Vector3D) => void;
}

// ── Box fallback — used when no meshUrl is provided or as Suspense fallback ──

function WallMesh({ onHoldPlaced }: Pick<Props, 'onHoldPlaced'>) {
  function handleClick(event: ThreeEvent<MouseEvent>) {
    // Stop bubbling so only the nearest intersected surface is recorded.
    event.stopPropagation();
    const coord: Vector3D = { x: event.point.x, y: event.point.y, z: event.point.z };
    console.log('[WallViewer] hold placement →', coord);
    onHoldPlaced?.(coord);
  }

  return (
    <mesh onClick={handleClick}>
      {/* 4 m wide × 6 m tall × 0.3 m deep — placeholder until a real .glb is loaded */}
      <boxGeometry args={[4, 6, 0.3]} />
      <meshStandardMaterial color="#8b7355" roughness={0.85} metalness={0.05} />
    </mesh>
  );
}

// ── Error boundary — catches useGLTF fetch failures and falls back to box ──

class GLBErrorBoundary extends Component<
  { url: string; fallback: ReactNode; children: ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() { return { error: true }; }
  componentDidUpdate(prev: { url: string }) {
    // Reset when the URL changes so a corrected URL retries.
    if (prev.url !== this.props.url) this.setState({ error: false });
  }
  render() { return this.state.error ? this.props.fallback : this.props.children; }
}

// ── GLTF mesh — loaded from meshUrl when provided ──────────────────────────

function WallMeshGLTF({ url, onHoldPlaced }: { url: string } & Pick<Props, 'onHoldPlaced'>) {
  const { scene } = useGLTF(url);

  function handleClick(event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();
    const coord: Vector3D = { x: event.point.x, y: event.point.y, z: event.point.z };
    console.log('[WallViewer] hold placement →', coord);
    onHoldPlaced?.(coord);
  }

  // primitive passes R3F events to the imported scene graph; click bubbles up
  // from any child mesh to the group-level handler here.
  return <primitive object={scene} onClick={handleClick} />;
}

// ── Canvas root ────────────────────────────────────────────────────────────

export default function WallViewer({ meshUrl, holds = [], onHoldPlaced }: Props) {
  return (
    <Canvas
      camera={{ position: [0, 2, 10], fov: 50 }}
      style={{ width: '100%', height: '100vh' }}
    >
      <ambientLight intensity={0.4} />
      <directionalLight position={[5, 10, 5]} intensity={1.2} castShadow />

      {meshUrl
        ? (
          <GLBErrorBoundary url={meshUrl} fallback={<WallMesh onHoldPlaced={onHoldPlaced} />}>
            <Suspense fallback={<WallMesh onHoldPlaced={onHoldPlaced} />}>
              <WallMeshGLTF url={meshUrl} onHoldPlaced={onHoldPlaced} />
            </Suspense>
          </GLBErrorBoundary>
        )
        : <WallMesh onHoldPlaced={onHoldPlaced} />
      }

      {holds.map(hold => (
        <HoldMarker key={hold.id} hold={hold} />
      ))}

      <OrbitControls makeDefault />
    </Canvas>
  );
}
