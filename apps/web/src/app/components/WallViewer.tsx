'use client';

import { Suspense, Component, useEffect, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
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

/** Wall meshes named "noplace…" (mats, floor) are scenery, not climbing surface. */
const isScenery = (o: THREE.Object3D) => o.name.startsWith('noplace');

/** Pointer position on the wall plus the outward surface normal there. */
function surfaceHit(e: ThreeEvent<PointerEvent | MouseEvent>): SurfaceHit | null {
  if (!e.face || isScenery(e.object)) return null;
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

/** Shown only if the wall's mesh fails to load. */
function BoxWall(handlers: WallHandlers) {
  return (
    <mesh position={[0, 2, -0.15]} receiveShadow {...handlers}>
      <boxGeometry args={[4, 4, 0.3]} />
      <meshStandardMaterial color="#6b7280" roughness={0.9} />
    </mesh>
  );
}

/** Point the camera at the climbable part of the wall, framing all of it. */
function useFrameWall(scene: THREE.Object3D) {
  const { camera, controls, size } = useThree();
  useEffect(() => {
    const box = new THREE.Box3();
    scene.updateMatrixWorld(true);
    scene.traverse(o => { if ((o as THREE.Mesh).isMesh && !isScenery(o)) box.expandByObject(o); });
    if (box.isEmpty() || !(camera instanceof THREE.PerspectiveCamera)) return;

    const center = box.getCenter(new THREE.Vector3());
    const dims = box.getSize(new THREE.Vector3());
    const aspect = size.width / size.height;
    const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
    const dist = (Math.max(dims.y, dims.x / aspect) / 2 / Math.tan(halfFov)) * 1.08;

    // Slightly off-axis and above centre: a three-quarter view shows the panel
    // angles, which a dead-on view flattens.
    camera.position.set(center.x + dims.x * 0.15, center.y + 0.6, box.max.z + dist);
    const orbit = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (orbit) { orbit.target.copy(center); orbit.update(); }
    else camera.lookAt(center);
  }, [scene, controls]); // eslint-disable-line react-hooks/exhaustive-deps
}

function GLTFWall({ url, ...handlers }: { url: string } & WallHandlers) {
  const { scene } = useGLTF(url);
  useEffect(() => {
    scene.traverse(o => {
      if (!(o as THREE.Mesh).isMesh) return;
      o.receiveShadow = true;
      o.castShadow = !isScenery(o); // overhangs and arêtes shade the panels below
    });
  }, [scene]);
  useFrameWall(scene);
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
        camera={{ position: [0, 2.4, 9], fov: 45 }}
        style={{ width: '100%', height: '100%', cursor: placing && hover ? 'crosshair' : 'auto' }}
      >
        <color attach="background" args={['#0d0d14']} />
        <fog attach="fog" args={['#0d0d14', 14, 30]} />

        {/* Gym lighting: soft sky fill, a high frontal key that still reaches
            down-facing overhang panels and casts hold shadows, and a low fill
            standing in for light bounced off the mats. */}
        <hemisphereLight args={['#f4f1ea', '#4a4c58', 1.0]} />
        <directionalLight
          position={[3, 5, 10]}
          intensity={2.0}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-bias={-0.0004}
          shadow-normalBias={0.02}
          shadow-camera-left={-7}
          shadow-camera-right={7}
          shadow-camera-top={7}
          shadow-camera-bottom={-7}
        />
        <directionalLight position={[-6, 3, 6]} intensity={0.45} />
        <directionalLight position={[-2, -1, 8]} intensity={0.5} />

        {meshUrl ? (
          <GLBErrorBoundary url={meshUrl} fallback={wallFallback}>
            <Suspense fallback={null}>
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

        <OrbitControls
          makeDefault
          enableDamping
          minDistance={0.6}
          maxDistance={18}
          maxPolarAngle={Math.PI / 2 - 0.04} // never dip below the floor
        />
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
