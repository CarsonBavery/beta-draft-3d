'use client';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiClient, gql } from '@betadraft3d/api-client';
import type { Hold } from '@betadraft3d/types';
import { NAV_H, COLORS, FONT } from '../../../../theme';
import { HOLD_FIELDS } from '../../../../lib/queries';

const WallViewer = dynamic(() => import('../../../../components/WallViewer'), { ssr: false });

const WALL_PAGE_QUERY = gql`
  query WallPage($gymId: ID!, $wallId: ID!) {
    gym(id: $gymId) { id name city }
    wall(id: $wallId) { id name meshUrl }
    routes(wallId: $wallId) {
      id name grade status createdAt setterId
      holds { ${HOLD_FIELDS} }
    }
  }
`;

interface RouteItem {
  id: string;
  name: string;
  grade: string;
  status: string;
  createdAt: string;
  setterId: string;
  holds: Hold[];
}

interface PageData {
  gym: { id: string; name: string; city: string };
  wall: { id: string; name: string; meshUrl: string };
  routes: RouteItem[];
}

function gradeColor(grade: string): string {
  const n = parseInt(grade.replace(/\D/g, ''), 10);
  if (isNaN(n)) return '#6b7280';
  if (n <= 2)   return '#22c55e';
  if (n <= 5)   return '#eab308';
  if (n <= 8)   return '#f97316';
  return '#ef4444';
}

export default function WallViewPage({ params }: { params: { gymId: string; wallId: string } }) {
  const { gymId, wallId } = params;
  const [data, setData]               = useState<PageData | null>(null);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState('');
  const [selectedRouteId, setSelected] = useState<string | null>(null);

  useEffect(() => {
    apiClient.request<PageData>(WALL_PAGE_QUERY, { gymId, wallId })
      .then(d => setData(d))
      .catch(() => setError('Could not load wall data — is the API running on :8080?'))
      .finally(() => setLoading(false));
  }, [gymId, wallId]);

  const selectedRoute = data?.routes.find(r => r.id === selectedRouteId) ?? null;
  // Whole wall by default; picking a route brings its holds forward and fades the rest.
  const allHolds      = data?.routes.flatMap(r => r.holds) ?? [];
  const holdsToShow   = selectedRoute ? selectedRoute.holds : allHolds;
  const otherHolds    = selectedRoute
    ? (data?.routes.filter(r => r.id !== selectedRoute.id).flatMap(r => r.holds) ?? [])
    : [];

  if (loading) return <div style={centerStyle}>Loading…</div>;
  if (error || !data) return (
    <div style={centerStyle}>
      <div style={{ color: COLORS.red, marginBottom: 10 }}>{error || 'Wall not found.'}</div>
      <Link href={`/gyms/${gymId}`} style={dimLink}>← Back to gym</Link>
    </div>
  );

  return (
    <div style={{ display: 'flex', width: '100%', height: `calc(100vh - ${NAV_H}px)` }}>
      {/* 3D viewer */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <WallViewer meshUrl={data.wall.meshUrl} holds={holdsToShow} contextHolds={otherHolds} readOnly />
      </div>

      {/* Right panel */}
      <div style={panelStyle}>
        {/* Breadcrumb + header */}
        <div style={{ marginBottom: 14 }}>
          <Link href={`/gyms/${gymId}`} style={dimLink}>← {data.gym.name}</Link>
          <div style={{ fontSize: 15, fontWeight: 700, color: COLORS.text, marginTop: 6 }}>
            {data.wall.name}
          </div>
          <div style={{ fontSize: 11, color: COLORS.muted }}>{data.gym.city}</div>
        </div>

        {/* Route list */}
        <div style={sectionLabelStyle}>
          {data.routes.length} active route{data.routes.length !== 1 ? 's' : ''}
        </div>

        {data.routes.length === 0 ? (
          <div style={{ fontSize: 12, color: COLORS.dim }}>No routes set on this wall yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {data.routes.map(route => {
              const selected = route.id === selectedRouteId;
              const color = gradeColor(route.grade);
              return (
                <button
                  key={route.id}
                  onClick={() => setSelected(selected ? null : route.id)}
                  style={routeCardStyle(selected, color)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={gradeBadgeStyle(color)}>{route.grade}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: selected ? COLORS.text : '#9ca3af', flex: 1, textAlign: 'left' }}>
                      {route.name}
                    </span>
                  </div>
                  <div style={{ fontSize: 10, color: COLORS.dim, marginTop: 4 }}>
                    {route.holds.length} hold{route.holds.length !== 1 ? 's' : ''}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        {/* Selected route actions */}
        {selectedRoute && (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: `1px solid ${COLORS.border}` }}>
            <Link
              href={`/gyms/${gymId}/walls/${wallId}/routes/${selectedRoute.id}`}
              style={{ fontSize: 11, color: COLORS.orange, textDecoration: 'none', fontWeight: 700 }}
            >
              View full details →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────

const centerStyle: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
  height: `calc(100vh - ${NAV_H}px)`, background: COLORS.bg,
  fontFamily: FONT, color: COLORS.muted, fontSize: 13,
};

const panelStyle: React.CSSProperties = {
  width: 262, flexShrink: 0,
  background: 'rgba(13,13,20,0.96)',
  borderLeft: `1px solid ${COLORS.border}`,
  padding: '16px 14px',
  fontFamily: FONT, overflowY: 'auto',
  display: 'flex', flexDirection: 'column',
};

const sectionLabelStyle: React.CSSProperties = {
  fontSize: 10, color: COLORS.dim, textTransform: 'uppercase',
  letterSpacing: '0.12em', marginBottom: 8,
};

const dimLink: React.CSSProperties = {
  fontSize: 11, color: COLORS.dim, textDecoration: 'none',
};

function routeCardStyle(selected: boolean, color: string): React.CSSProperties {
  return {
    padding: '8px 10px',
    background: selected ? `${color}18` : COLORS.surface,
    border: `1px solid ${selected ? `${color}44` : COLORS.border}`,
    borderRadius: 8, cursor: 'pointer', fontFamily: FONT,
    width: '100%', textAlign: 'left',
  };
}

function gradeBadgeStyle(color: string): React.CSSProperties {
  return {
    display: 'inline-block', padding: '2px 6px', borderRadius: 4,
    fontSize: 10, fontWeight: 700,
    background: `${color}22`, color, border: `1px solid ${color}44`, flexShrink: 0,
  };
}
