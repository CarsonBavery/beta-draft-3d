'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiClient, gql } from '@betadraft3d/api-client';
import type { Hold, InventoryItem, Vector3D } from '@betadraft3d/types';
import SetterPanel, { type RouteSummary } from './SetterPanel';
import HoldLibrary from './HoldLibrary';
import { useAuth, invalidateAuth } from '../hooks/useAuth';
import { HOLD_FIELDS, INVENTORY_FIELDS } from '../lib/queries';
import { NAV_H, COLORS, FONT } from '../theme';

const WallViewer = dynamic(() => import('./WallViewer'), { ssr: false });

// ── GraphQL ──────────────────────────────────────────────────────────────────

const GYMS_QUERY = gql`
  query SetterGyms { gyms { id name walls { id name meshUrl } } }
`;

const WALL_QUERY = gql`
  query SetterWall($wallId: ID!, $gymId: ID!) {
    routes(wallId: $wallId) { id name grade setterId holds { ${HOLD_FIELDS} } }
    holdInventory(gymId: $gymId) { ${INVENTORY_FIELDS} }
  }
`;

const CREATE_ROUTE = gql`
  mutation CreateRoute($input: CreateRouteInput!) { createRoute(input: $input) { id name grade setterId } }
`;

const PLACE_HOLD = gql`
  mutation PlaceHold($input: PlaceHoldInput!) { placeHold(input: $input) { ${HOLD_FIELDS} } }
`;

const REMOVE_HOLD = gql`
  mutation RemoveHold($id: ID!) { removeHold(id: $id) }
`;

// ── Types ────────────────────────────────────────────────────────────────────

export interface WallOption {
  id: string;
  name: string;
  meshUrl: string;
  gymId: string;
  gymName: string;
}

interface WallRoute extends RouteSummary { setterId: string; holds: Hold[] }

/** The API's error message from a graphql-request failure, if there is one. */
function apiError(e: unknown, fallback: string): string {
  const msg = (e as { response?: { errors?: { message: string }[] } })?.response?.errors?.[0]?.message;
  return msg ?? fallback;
}

const ROTATE_STEP = 15;
const wrapDeg = (d: number) => ((d + 180) % 360 + 360) % 360 - 180;

// ── Component ────────────────────────────────────────────────────────────────

export default function DevHUD() {
  const user = useAuth();

  const [walls, setWalls]                   = useState<WallOption[]>([]);
  const [selectedWallId, setSelectedWallId] = useState('');
  const [wallRoutes, setWallRoutes]         = useState<WallRoute[]>([]);
  const [inventory, setInventory]           = useState<InventoryItem[]>([]);

  const [mode, setMode]               = useState<'view' | 'set'>('view');
  const [activeRoute, setActiveRoute] = useState<RouteSummary | null>(null);
  const [activeHolds, setActiveHolds] = useState<Hold[]>([]);
  const [creating, setCreating]       = useState(false);

  const [brushId, setBrushId]               = useState<string | null>(null);
  const [rotationDeg, setRotationDeg]       = useState(0);
  const [selectedHoldId, setSelectedHoldId] = useState<string | null>(null);
  const [notice, setNotice]                 = useState<string | null>(null);

  const selectedWall = walls.find(w => w.id === selectedWallId);

  // ── Loading ────────────────────────────────────────────────────────────────

  useEffect(() => {
    apiClient
      .request<{ gyms: { id: string; name: string; walls: { id: string; name: string; meshUrl: string }[] }[] }>(GYMS_QUERY)
      .then(data => {
        const all = data.gyms.flatMap(g => g.walls.map(w => ({ ...w, gymId: g.id, gymName: g.name })));
        setWalls(all);
        if (all.length > 0) setSelectedWallId(all[0].id);
      })
      .catch(() => setNotice('Could not load walls. Is the API running on :8080?'));
  }, []);

  const loadWall = useCallback(async () => {
    if (!selectedWall) return;
    try {
      const data = await apiClient.request<{ routes: WallRoute[]; holdInventory: InventoryItem[] }>(
        WALL_QUERY, { wallId: selectedWall.id, gymId: selectedWall.gymId },
      );
      setWallRoutes(data.routes);
      setInventory(data.holdInventory);
    } catch {
      setNotice('Could not load this wall.');
    }
  }, [selectedWall]);

  useEffect(() => { loadWall(); }, [loadWall]);

  // ── Derived ────────────────────────────────────────────────────────────────

  const brush = inventory.find(it => it.id === brushId && it.available > 0) ?? null;
  const selectedHold = activeHolds.find(h => h.id === selectedHoldId) ?? null;
  const myRoutes = user ? wallRoutes.filter(r => r.setterId === user.userId) : [];

  const setting = mode === 'set' && activeRoute !== null;
  const { focusHolds, contextHolds } = useMemo(() => {
    if (!activeRoute) return { focusHolds: wallRoutes.flatMap(r => r.holds), contextHolds: [] };
    return {
      focusHolds: activeHolds,
      contextHolds: wallRoutes.filter(r => r.id !== activeRoute.id).flatMap(r => r.holds),
    };
  }, [activeRoute, activeHolds, wallRoutes]);

  /** Keep library counts in step with a hold going on (+1) or off (-1) the wall. */
  function adjustInventory(itemId: string, delta: 1 | -1) {
    setInventory(inv => inv.map(it => it.id === itemId
      ? { ...it, onWall: it.onWall + delta, available: it.available - delta }
      : it));
  }

  // ── Actions ────────────────────────────────────────────────────────────────

  function startRoute(route: RouteSummary, holds: Hold[]) {
    setActiveRoute(route);
    setActiveHolds(holds);
    setSelectedHoldId(null);
    setNotice(null);
  }

  async function handleCreateRoute(name: string, grade: string) {
    if (!selectedWall) return;
    setCreating(true);
    try {
      const { createRoute } = await apiClient.request<{ createRoute: RouteSummary }>(
        CREATE_ROUTE, { input: { wallId: selectedWall.id, name, grade } },
      );
      startRoute(createRoute, []);
    } catch (e) {
      setNotice(apiError(e, 'Could not create the route.'));
    } finally {
      setCreating(false);
    }
  }

  function handleResumeRoute(routeId: string) {
    const r = wallRoutes.find(x => x.id === routeId);
    if (r) startRoute(r, r.holds);
  }

  async function handlePlace(position: Vector3D, normal: Vector3D) {
    if (!activeRoute || !brush) return;
    setNotice(null);
    try {
      const { placeHold } = await apiClient.request<{ placeHold: Hold }>(PLACE_HOLD, {
        input: {
          routeId: activeRoute.id,
          inventoryItemId: brush.id,
          position, normal,
          rotation: (rotationDeg * Math.PI) / 180,
        },
      });
      setActiveHolds(hs => [...hs, placeHold]);
      adjustInventory(brush.id, 1);
    } catch (e) {
      setNotice(apiError(e, 'Could not place that hold.'));
    }
  }

  const handleRemove = useCallback(async () => {
    if (!selectedHold) return;
    setNotice(null);
    try {
      await apiClient.request(REMOVE_HOLD, { id: selectedHold.id });
      setActiveHolds(hs => hs.filter(h => h.id !== selectedHold.id));
      adjustInventory(selectedHold.inventoryItemId, -1);
      setSelectedHoldId(null);
    } catch (e) {
      setNotice(apiError(e, 'Could not remove that hold.'));
    }
  }, [selectedHold]);

  function handleDoneSetting() {
    setActiveRoute(null);
    setActiveHolds([]);
    setSelectedHoldId(null);
    setBrushId(null);
    loadWall(); // pick up the holds just placed
  }

  function handleWallChange(wallId: string) {
    setSelectedWallId(wallId);
    handleDoneSetting();
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    invalidateAuth();
    setMode('view');
    handleDoneSetting();
  }

  // ── Keyboard: R rotate · Esc clear · Del remove ────────────────────────────

  useEffect(() => {
    if (!setting) return;
    function onKey(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'r' || e.key === 'R') {
        setRotationDeg(d => wrapDeg(d + (e.shiftKey ? -ROTATE_STEP : ROTATE_STEP)));
      } else if (e.key === 'Escape') {
        setBrushId(null);
        setSelectedHoldId(null);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        handleRemove();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setting, handleRemove]);

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', width: '100%', height: `calc(100vh - ${NAV_H}px)` }}>
      <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
        <WallViewer
          meshUrl={selectedWall?.meshUrl}
          holds={focusHolds}
          contextHolds={contextHolds}
          readOnly={!setting}
          brush={setting && brush ? { modelUrl: brush.design.modelUrl, color: brush.color, rotation: (rotationDeg * Math.PI) / 180 } : null}
          onPlace={handlePlace}
          selectedHoldId={selectedHoldId}
          onHoldClick={h => setSelectedHoldId(id => (id === h.id ? null : h.id))}
        />
        <SetterPanel
          mode={mode}
          onModeChange={setMode}
          user={user}
          onLogout={handleLogout}
          walls={walls}
          selectedWallId={selectedWallId}
          onWallChange={handleWallChange}
          myRoutes={myRoutes}
          onResumeRoute={handleResumeRoute}
          activeRoute={activeRoute}
          onCreateRoute={handleCreateRoute}
          onClearRoute={handleDoneSetting}
          creating={creating}
          holdCount={activeHolds.length}
          brush={brush}
          rotationDeg={rotationDeg}
          onRotationChange={setRotationDeg}
          selectedHold={selectedHold}
          onRemoveHold={handleRemove}
          notice={notice}
        />
      </div>

      {setting && (
        <aside style={libraryPanelStyle}>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>Hold library</div>
          <div style={{ flex: 1, minHeight: 0 }}>
            <HoldLibrary
              items={inventory}
              variant="panel"
              selectedId={brushId}
              onSelect={it => { setBrushId(it.id); setSelectedHoldId(null); }}
            />
          </div>
        </aside>
      )}
    </div>
  );
}

const libraryPanelStyle: React.CSSProperties = {
  width: 320, flexShrink: 0, padding: 16, display: 'flex', flexDirection: 'column',
  background: 'rgba(13,13,20,0.98)', borderLeft: `1px solid ${COLORS.border}`,
  fontFamily: FONT, color: COLORS.text, minHeight: 0,
};
