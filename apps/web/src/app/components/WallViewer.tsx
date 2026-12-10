'use client';

import { Suspense, Component, useEffect, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { Canvas, type ThreeEvent } from '@react-three/fiber';
import { OrbitControls, useGLTF } from '@react-three/drei';
import type { Hold, Vector3D } from '@betadraft3d/types';
import HoldModel from './HoldModel';
import { FONT } from '../theme';

/** The hold a setter is about to mount: shown as a ghost under the cursor. */
export interface Brush {
  modelUrl: string;
  color: string;
  rotation: number;
}

interface Props {
  meshUrl?: string;
  /** Holds in focus (e.g. the route being set or viewed). */
  holds?: Hold[];
  /** Other holds on the wall, drawn faded and not clickable. */
  contextHolds?: Hold[];
  /** View only: no placing; clicking a hold shows its details. */
  readOnly?: boolean;
  brush?: Brush | null;
  onPlace?: (position: Vector3D, normal: Vector3D) => void;
  selectedHoldId?: string | null;
  /** Set mode: a focus hold was clicked. */
  onHoldClick?: (hold: Hold) => void;
}

interface SurfaceHit { position: Vector3D; normal: Vector3D }

/** Pointer position on the wall plus the outward surface normal there. */
function surfaceHit(e: ThreeEvent<PointerEvent | MouseEvent>): SurfaceHit | null {
  if (!e.face) return null;
  const n = e.face.normal.clone().transformDirection(e.object.matrixWorld);
  // Double-sided meshes can report the back face; make the normal face the camera.
  if (n.dot(e.ray.direction) > 0) n.negate();
  return {
    position: { x: e.point.x, y: e.point.y, z: e.point.z },
    normal: { x: n.x, y: n.y, z: n.z },
  };
}

// Pixels the pointer may move between down and up and still count as a click,
// so orbit-dragging never drops a hold.
const CLICK_SLOP_PX = 5;

interface WallHandlers {
  onPointerMove?: (e: ThreeEvent<PointerEvent>) => void;
  onPointerOut?: () => void;
  onClick?: (e: ThreeEvent<MouseEvent>) => void;
}

// ── Wall surfaces ────────────────────────────────────────────────────────────

function BoxWall(handlers: WallHandlers) {
  return (
    <mesh receiveShadow {...handlers}>
      {/* 4 m × 6 m placeholder, front face at z = 0 like the test mesh */}
      <boxGeometry args={[4, 6, 0.3]} />
      <meshStandardMaterial color="#8b7355" roughness={0.85} />
    </mesh>
  );
}

function GLTFWall({ url, ...handlers }: { url: string } & WallHandlers) {
  const { scene } = useGLTF(url);
  useEffect(() => {
    scene.traverse(o => { if ((o as THREE.Mesh).isMesh) o.receiveShadow = true; });
  }, [scene]);
  return <primitive object={scene} {...handlers} />;
}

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

// ── Viewer ───────────────────────────────────────────────────────────────────

export default function WallViewer({
  meshUrl, holds = [], contextHolds = [], readOnly = false,
  brush, onPlace, selectedHoldId, onHoldClick,
}: Props) {
  const [hover, setHover] = useState<SurfaceHit | null>(null);
  const [inspected, setInspected] = useState<Hold | null>(null);

  const placing = !readOnly && !!brush && !!onPlace;

  const wallHandlers: WallHandlers = placing
    ? {
        onPointerMove: e => setHover(surfaceHit(e)),
        onPointerOut: () => setHover(null),
        onClick: e => {
          e.stopPropagation();
          if (e.delta > CLICK_SLOP_PX) return;
          const hit = surfaceHit(e);
          if (hit) onPlace!(hit.position, hit.normal);
        },
      }
    : {};

  useEffect(() => { if (!placing) setHover(null); }, [placing]);

  function handleHoldClick(hold: Hold) {
    if (readOnly) setInspected(hold);
    else onHoldClick?.(hold);
  }

  const wallFallback = <BoxWall {...wallHandlers} />;

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <Canvas
        shadows
        camera={{ position: [0, 0.5, 8], fov: 50 }}
        style={{ width: '100%', height: '100%', cursor: placing && hover ? 'crosshair' : 'auto' }}
      >
        <color attach="background" args={['#0d0d14']} />
        <hemisphereLight args={['#ffffff', '#3a3a48', 0.9]} />
        <directionalLight
          position={[3, 6, 8]}
          intensity={1.8}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0005}
          shadow-camera-left={-5}
          shadow-camera-right={5}
          shadow-camera-top={5}
          shadow-camera-bottom={-5}
        />

        {meshUrl ? (
          <GLBErrorBoundary url={meshUrl} fallback={wallFallback}>
            <Suspense fallback={wallFallback}>
              <GLTFWall url={meshUrl} {...wallHandlers} />
            </Suspense>
          </GLBErrorBoundary>
        ) : wallFallback}

        <Suspense fallback={null}>
          {contextHolds.map(h => (
            <HoldModel
              key={h.id}
              modelUrl={h.design.modelUrl}
              color={h.color}
              position={h.position}
              normal={h.normal}
              rotation={h.rotation}
              dimmed
            />
          ))}

          {holds.map(h => (
            <HoldModel
              key={h.id}
              modelUrl={h.design.modelUrl}
              color={h.color}
              position={h.position}
              normal={h.normal}
              rotation={h.rotation}
              selected={h.id === selectedHoldId || h.id === inspected?.id}
              onClick={() => handleHoldClick(h)}
            />
          ))}

          {placing && hover && (
            <HoldModel
              modelUrl={brush!.modelUrl}
              color={brush!.color}
              position={hover.position}
              normal={hover.normal}
              rotation={brush!.rotation}
              ghost
            />
          )}
        </Suspense>

        <OrbitControls makeDefault />
      </Canvas>

      {readOnly && inspected && (
        <div style={infoCardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: '#f3f4f6' }}>{inspected.design.name}</span>
            <button onClick={() => setInspected(null)} style={closeBtn} aria-label="Close">×</button>
          </div>
          <div style={{ display: 'flex', gap: 7, alignItems: 'center', marginBottom: 4 }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: inspected.color, flexShrink: 0 }} />
            <span style={{ color: '#9ca3af', fontSize: 12 }}>{inspected.colorName}</span>
          </div>
          <div style={{ fontSize: 11, color: '#6b7280', textTransform: 'capitalize' }}>
            {inspected.design.kind} · size {inspected.design.size.toUpperCase()}
          </div>
        </div>
      )}
    </div>
  );
}

const infoCardStyle: React.CSSProperties = {
  position: 'absolute', bottom: 16, left: 16, minWidth: 168,
  background: 'rgba(13,13,20,0.92)', border: '1px solid rgba(255,255,255,0.07)',
  borderRadius: 10, padding: '12px 14px', backdropFilter: 'blur(10px)',
  fontFamily: FONT, fontSize: 12, color: '#e5e7eb', userSelect: 'none', zIndex: 10,
};

const closeBtn: React.CSSProperties = {
  background: 'none', border: 'none', color: '#4b5563', cursor: 'pointer',
  fontSize: 18, lineHeight: 1, padding: 0,
};
