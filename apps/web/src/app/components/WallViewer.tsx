'use client';

import { Suspense, Component, useState, type ReactNode } from 'react';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, useGLTF, Line } from '@react-three/drei';
import type { Hold, Vector3D } from '@betadraft3d/types';
import HoldMarker from './HoldMarker';
import { FONT } from '../theme';

interface Props {
  meshUrl?: string;
  holds?: Hold[];
  onHoldPlaced?: (coord: Vector3D) => void;
  readOnly?: boolean;
}

// ── Box fallback — used when no meshUrl is provided or as Suspense fallback ──

function WallMesh({ onHoldPlaced }: Pick<Props, 'onHoldPlaced'>) {
  function handleClick(event: ThreeEvent<MouseEvent>) {
    event.stopPropagation();
    const coord: Vector3D = { x: event.point.x, y: event.point.y, z: event.point.z };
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
    onHoldPlaced?.(coord);
  }

  return <primitive object={scene} onClick={handleClick} />;
}

// ── Canvas root ────────────────────────────────────────────────────────────

export default function WallViewer({ meshUrl, holds = [], onHoldPlaced, readOnly = false }: Props) {
  const [selectedHold, setSelectedHold] = useState<{ hold: Hold; index: number } | null>(null);

  // In readOnly mode, wall clicks are disabled entirely.
  const wallClick = readOnly ? undefined : onHoldPlaced;

  const pathPoints = holds.map(h =>
    [h.coordinate.x, h.coordinate.y, h.coordinate.z + 0.09] as [number, number, number]
  );

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas
        camera={{ position: [0, 2, 10], fov: 50 }}
        style={{ width: '100%', height: '100%' }}
      >
        <ambientLight intensity={0.4} />
        <directionalLight position={[5, 10, 5]} intensity={1.2} castShadow />

        {meshUrl
          ? (
            <GLBErrorBoundary url={meshUrl} fallback={<WallMesh onHoldPlaced={wallClick} />}>
              <Suspense fallback={<WallMesh onHoldPlaced={wallClick} />}>
                <WallMeshGLTF url={meshUrl} onHoldPlaced={wallClick} />
              </Suspense>
            </GLBErrorBoundary>
          )
          : <WallMesh onHoldPlaced={wallClick} />
        }

        {/* Route path line — connects holds in placement order */}
        {holds.length > 1 && (
          <Line points={pathPoints} color="#94a3b8" lineWidth={1.5} />
        )}

        {holds.map((hold, i) => (
          <HoldMarker
            key={hold.id}
            hold={hold}
            index={i + 1}
            onClick={readOnly ? () => setSelectedHold({ hold, index: i + 1 }) : undefined}
          />
        ))}

        <OrbitControls makeDefault />
      </Canvas>

      {/* Hold info card — shown in readOnly mode when a hold is clicked */}
      {readOnly && selectedHold && (
        <div style={infoCardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#f3f4f6' }}>
              Hold #{selectedHold.index}
            </span>
            <button
              onClick={() => setSelectedHold(null)}
              style={{ background: 'none', border: 'none', color: '#4b5563', cursor: 'pointer', fontSize: 18, lineHeight: 1, padding: 0 }}
            >
              ×
            </button>
          </div>
          <div style={{ display: 'flex', gap: 7, alignItems: 'center', marginBottom: 8 }}>
            <span style={{
              display: 'inline-block', width: 10, height: 10, borderRadius: '50%',
              background: selectedHold.hold.color, flexShrink: 0,
            }} />
            <span style={{ color: '#9ca3af', textTransform: 'capitalize', fontSize: 12 }}>
              {selectedHold.hold.type}
            </span>
          </div>
          <div style={{ fontSize: 10, color: '#4b5563', letterSpacing: '0.04em', fontFamily: FONT }}>
            {`x ${selectedHold.hold.coordinate.x.toFixed(2)}  ·  y ${selectedHold.hold.coordinate.y.toFixed(2)}  ·  z ${selectedHold.hold.coordinate.z.toFixed(2)}`}
          </div>
        </div>
      )}
    </div>
  );
}

const infoCardStyle: React.CSSProperties = {
  position:       'absolute',
  bottom:         16,
  left:           16,
  minWidth:       168,
  background:     'rgba(13,13,20,0.92)',
  border:         '1px solid rgba(255,255,255,0.07)',
  borderRadius:   10,
  padding:        '12px 14px',
  backdropFilter: 'blur(10px)',
  fontFamily:     FONT,
  fontSize:       12,
  color:          '#e5e7eb',
  userSelect:     'none',
  zIndex:         10,
};
