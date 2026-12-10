'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { apiClient, gql } from '@betadraft3d/api-client';
import type { Hold, Vector3D } from '@betadraft3d/types';
import StatusPanel from './StatusPanel';
import SetterPanel from './SetterPanel';
import { useAuth, invalidateAuth } from '../hooks/useAuth';
import { NAV_H } from '../theme';

const WallViewer = dynamic(() => import('./WallViewer'), { ssr: false });

const HOLD_COLORS: Record<Hold['type'], string> = {
  start:  '#22c55e',
  hand:   '#3b82f6',
  foot:   '#eab308',
  finish: '#ef4444',
};

const GYMS_QUERY = gql`
  query DevGyms {
    gyms {
      id name
      walls { id name meshUrl }
    }
  }
`;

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

export interface WallOption {
  id: string;
  name: string;
  meshUrl: string;
  gymId: string;
  gymName: string;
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

interface ActiveRoute { id: string; name: string; grade: string }

export default function DevHUD() {
  const user = useAuth();

  const [holds, setHolds]                     = useState<Hold[]>([]);
  const [availableWalls, setAvailableWalls]   = useState<WallOption[]>([]);
  const [selectedWallId, setSelectedWallId]   = useState('');
  const [mode, setMode]                       = useState<'view' | 'set'>('view');
  const [holdType, setHoldType]               = useState<Hold['type']>('hand');
  const [activeRoute, setActiveRoute]         = useState<ActiveRoute | null>(null);
  const [creating, setCreating]               = useState(false);

  useEffect(() => {
    apiClient
      .request<{ gyms: { id: string; name: string; walls: { id: string; name: string; meshUrl: string }[] }[] }>(GYMS_QUERY)
      .then(data => {
        const walls = data.gyms.flatMap(g =>
          g.walls.map(w => ({ id: w.id, name: w.name, meshUrl: w.meshUrl, gymId: g.id, gymName: g.name }))
        );
        setAvailableWalls(walls);
        if (walls.length > 0) setSelectedWallId(walls[0].id);
      })
      .catch(() => {});
  }, []);

  const selectedWall = availableWalls.find(w => w.id === selectedWallId);
  const meshUrl = selectedWall?.meshUrl;

  async function handleCreateRoute(name: string, grade: string) {
    if (!user || !selectedWall) return;
    setCreating(true);
    try {
      const data = await apiClient.request<CreateRouteResult>(CREATE_ROUTE_MUTATION, {
        input: { gymId: selectedWall.gymId, wallId: selectedWallId, setterId: user.userId, name, grade },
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

  function handleWallChange(wallId: string) {
    setSelectedWallId(wallId);
    setActiveRoute(null);
    setHolds([]);
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    invalidateAuth();
    setMode('view');
    setActiveRoute(null);
    setHolds([]);
  }

  const interactive = mode === 'set' && activeRoute !== null;

  return (
    <div style={{ position: 'relative', width: '100%', height: `calc(100vh - ${NAV_H}px)` }}>
      <WallViewer
        meshUrl={meshUrl}
        holds={holds}
        onHoldPlaced={handleHoldPlaced}
        readOnly={!interactive}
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
        walls={availableWalls}
        selectedWallId={selectedWallId}
        onWallChange={handleWallChange}
      />
      <StatusPanel holds={holds} />
    </div>
  );
}
