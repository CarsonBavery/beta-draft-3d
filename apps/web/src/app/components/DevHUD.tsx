'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { apiClient, gql } from '@betadraft3d/api-client';
import type { Hold, Vector3D } from '@betadraft3d/types';
import StatusPanel from './StatusPanel';
import SetterPanel from './SetterPanel';

const WallViewer = dynamic(() => import('./WallViewer'), { ssr: false });

// Hardcoded for dev — replaced by the gym selector in a future phase.
const DEV_GYM_ID = '00000000-0000-0000-0000-000000000010';

const HOLD_COLORS: Record<Hold['type'], string> = {
  start:  '#22c55e',
  hand:   '#3b82f6',
  foot:   '#eab308',
  finish: '#ef4444',
};

const MESH_QUERY = gql`{ gyms { walls { meshUrl } } }`;

const CREATE_ROUTE_MUTATION = gql`
  mutation CreateRoute($input: CreateRouteInput!) {
    createRoute(input: $input) { id name grade }
  }
`;

const PLACE_HOLD_MUTATION = gql`
  mutation PlaceHold($input: PlaceHoldInput!) {
    placeHold(input: $input) {
      id type color coordinate { x y z }
    }
  }
`;

interface MeshQueryResult {
  gyms: { walls: { meshUrl: string }[] }[];
}

interface CreateRouteResult {
  createRoute: { id: string; name: string; grade: string };
}

interface PlaceHoldResult {
  placeHold: {
    id: string;
    type: Hold['type'];
    color: string;
    coordinate: { x: number; y: number; z: number };
  };
}

export interface AuthUser { userId: string; email: string }
interface ActiveRoute   { id: string; name: string; grade: string }

export default function DevHUD() {
  const [holds, setHolds]             = useState<Hold[]>([]);
  const [meshUrl, setMeshUrl]         = useState<string | undefined>(undefined);
  const [mode, setMode]               = useState<'view' | 'set'>('view');
  const [holdType, setHoldType]       = useState<Hold['type']>('hand');
  const [activeRoute, setActiveRoute] = useState<ActiveRoute | null>(null);
  const [creating, setCreating]       = useState(false);
  const [user, setUser]               = useState<AuthUser | null>(null);

  useEffect(() => {
    // Resolve current user from the auth cookie (set on login).
    fetch('/api/auth/me', { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then((data: AuthUser | null) => { if (data) setUser(data); })
      .catch(() => {});

    // Resolve wall mesh URL from the API.
    apiClient
      .request<MeshQueryResult>(MESH_QUERY)
      .then(data => {
        const url = data.gyms[0]?.walls[0]?.meshUrl;
        if (url) setMeshUrl(url);
      })
      .catch(() => {});
  }, []);

  async function handleCreateRoute(name: string, grade: string) {
    if (!user) return;
    setCreating(true);
    try {
      const data = await apiClient.request<CreateRouteResult>(CREATE_ROUTE_MUTATION, {
        input: { gymId: DEV_GYM_ID, setterId: user.userId, name, grade },
      });
      setActiveRoute(data.createRoute);
      setHolds([]);
    } catch (e) {
      console.error('[DevHUD] createRoute failed', e);
    } finally {
      setCreating(false);
    }
  }

  async function handleHoldPlaced(coord: Vector3D) {
    if (mode !== 'set' || !activeRoute) return;
    const color = HOLD_COLORS[holdType];
    try {
      const data = await apiClient.request<PlaceHoldResult>(PLACE_HOLD_MUTATION, {
        input: { routeId: activeRoute.id, type: holdType, color, x: coord.x, y: coord.y, z: coord.z },
      });
      const ph = data.placeHold;
      setHolds(prev => [
        { id: ph.id, coordinate: ph.coordinate, type: ph.type, color: ph.color },
        ...prev,
      ].slice(0, 50));
    } catch {
      // API unavailable — persist hold locally until reconnected.
      setHolds(prev => [
        { id: crypto.randomUUID(), coordinate: coord, type: holdType, color },
        ...prev,
      ].slice(0, 50));
    }
  }

  function handleClearRoute() {
    setActiveRoute(null);
    setHolds([]);
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    setUser(null);
    setMode('view');
    setActiveRoute(null);
    setHolds([]);
  }

  const interactive = mode === 'set' && activeRoute !== null;

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh' }}>
      <WallViewer
        meshUrl={meshUrl}
        holds={holds}
        onHoldPlaced={interactive ? handleHoldPlaced : undefined}
      />
      <SetterPanel
        mode={mode}
        onModeChange={setMode}
        holdType={holdType}
        onHoldTypeChange={setHoldType}
        activeRoute={activeRoute}
        onCreateRoute={handleCreateRoute}
        onClearRoute={handleClearRoute}
        creating={creating}
        user={user}
        onLogout={handleLogout}
      />
      <StatusPanel holds={holds} />
    </div>
  );
}
