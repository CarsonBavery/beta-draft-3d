'use client';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiClient, gql } from '@betadraft3d/api-client';
import type { Hold } from '@betadraft3d/types';
import { useAuth } from '../../../../../../hooks/useAuth';
import { NAV_H, COLORS, FONT } from '../../../../../../theme';

const WallViewer = dynamic(() => import('../../../../../../components/WallViewer'), { ssr: false });

// ── GraphQL ──────────────────────────────────────────────────────────────────

const PAGE_QUERY = gql`
  query WallRoutePage($gymId: ID!, $wallId: ID!, $routeId: ID!) {
    gym(id: $gymId) { id name }
    wall(id: $wallId) { id name meshUrl }
    route(id: $routeId) {
      id setterId name grade status createdAt
      holds { id type color coordinate { x y z } }
    }
  }
`;

const LOG_TICK_MUTATION = gql`
  mutation LogTick($input: LogTickInput!) {
    logTick(input: $input) { id attempts completedAt }
  }
`;

const UPDATE_ROUTE_MUTATION = gql`
  mutation UpdateRoute($input: UpdateRouteInput!) {
    updateRoute(input: $input) { id name grade status }
  }
`;

const ARCHIVE_ROUTE_MUTATION = gql`
  mutation ArchiveRoute($id: ID!) {
    archiveRoute(id: $id) { id status }
  }
`;

// ── Types ────────────────────────────────────────────────────────────────────

interface RouteData {
  id: string;
  setterId: string;
  name: string;
  grade: string;
  status: string;
  createdAt: string;
  holds: Hold[];
}

interface PageData {
  gym: { id: string; name: string };
  wall: { id: string; name: string; meshUrl: string };
  route: RouteData;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function gradeColor(grade: string): string {
  const n = parseInt(grade.replace(/\D/g, ''), 10);
  if (isNaN(n)) return '#6b7280';
  if (n <= 2) return '#22c55e';
  if (n <= 5) return '#eab308';
  if (n <= 8) return '#f97316';
  return '#ef4444';
}

const TYPE_LABEL: Record<Hold['type'], string> = {
  start: 'Start', hand: 'Hand', foot: 'Foot', finish: 'Finish',
};

// ── Page ─────────────────────────────────────────────────────────────────────

export default function WallRouteDetailPage({
  params,
}: {
  params: { gymId: string; wallId: string; routeId: string };
}) {
  const { gymId, wallId, routeId } = params;
  const router = useRouter();
  const user   = useAuth();

  const [data, setData]       = useState<PageData | null>(null);
  const [route, setRoute]     = useState<RouteData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  const [tickOpen, setTickOpen]   = useState(false);
  const [attempts, setAttempts]   = useState(1);
  const [tickState, setTickState] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');

  const [editOpen, setEditOpen]   = useState(false);
  const [editName, setEditName]   = useState('');
  const [editGrade, setEditGrade] = useState('');
  const [editState, setEditState] = useState<'idle' | 'saving' | 'error'>('idle');

  const [archiveConfirm, setArchiveConfirm] = useState(false);
  const [archiveState, setArchiveState]     = useState<'idle' | 'saving' | 'error'>('idle');

  useEffect(() => {
    apiClient.request<PageData>(PAGE_QUERY, { gymId, wallId, routeId })
      .then(d => {
        setData(d);
        setRoute(d.route);
        setEditName(d.route.name);
        setEditGrade(d.route.grade);
      })
      .catch(() => setError('Could not load route — is the API running on :8080?'))
      .finally(() => setLoading(false));
  }, [gymId, wallId, routeId]);

  const isOwner = !!(user && route && user.userId === route.setterId);

  async function handleLogTick() {
    if (!user || !route) return;
    setTickState('saving');
    try {
      await apiClient.request(LOG_TICK_MUTATION, {
        input: { userId: user.userId, routeId: route.id, attempts },
      });
      setTickState('done');
    } catch { setTickState('error'); }
  }

  async function handleUpdateRoute() {
    if (!route) return;
    setEditState('saving');
    try {
      const { updateRoute } = await apiClient.request<{ updateRoute: RouteData }>(
        UPDATE_ROUTE_MUTATION,
        { input: { id: route.id, name: editName, grade: editGrade } },
      );
      setRoute(r => r ? { ...r, name: updateRoute.name, grade: updateRoute.grade } : r);
      setEditOpen(false);
      setEditState('idle');
    } catch { setEditState('error'); }
  }

  async function handleArchive() {
    if (!route) return;
    setArchiveState('saving');
    try {
      await apiClient.request(ARCHIVE_ROUTE_MUTATION, { id: route.id });
      router.push(`/gyms/${gymId}/walls/${wallId}`);
    } catch { setArchiveState('error'); }
  }

  const holdCounts = route?.holds.reduce<Partial<Record<Hold['type'], number>>>((acc, h) => {
    acc[h.type] = (acc[h.type] ?? 0) + 1;
    return acc;
  }, {}) ?? {};

  if (loading) return <div style={centerStyle}>Loading…</div>;
  if (error || !data || !route) return (
    <div style={centerStyle}>
      <div style={{ color: COLORS.red, marginBottom: 12 }}>{error || 'Route not found.'}</div>
      <Link href={`/gyms/${gymId}/walls/${wallId}`} style={backLink}>← Back to wall</Link>
    </div>
  );

  const color = gradeColor(route.grade);

  return (
    <div style={{ position: 'relative', width: '100%', height: `calc(100vh - ${NAV_H}px)` }}>
      <WallViewer meshUrl={data.wall.meshUrl} holds={route.holds} readOnly />

      <div style={panelStyle}>
        <Link href={`/gyms/${gymId}/walls/${wallId}`} style={backLink}>← {data.wall.name}</Link>

        {/* Route header */}
        <div style={{ marginTop: 10, marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={gradeBadge(color)}>{route.grade}</span>
            {route.status === 'archived' && <span style={archivedBadge}>Archived</span>}
            <span style={{ fontSize: 14, fontWeight: 700, color: COLORS.text }}>{route.name}</span>
          </div>
          <div style={{ fontSize: 11, color: COLORS.muted }}>
            {data.wall.name} · {new Date(route.createdAt).toLocaleDateString()}
          </div>
        </div>

        {/* Hold breakdown */}
        {route.holds.length > 0 && (
          <div style={sectionStyle}>
            <div style={labelStyle}>Holds ({route.holds.length})</div>
            {(Object.entries(holdCounts) as [Hold['type'], number][]).map(([type, count]) => (
              <div key={type} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                <span style={{ color: '#9ca3af' }}>{TYPE_LABEL[type]}</span>
                <span style={{ color: COLORS.dim }}>{count}</span>
              </div>
            ))}
          </div>
        )}

        {/* Setter controls */}
        {isOwner && route.status !== 'archived' && (
          <div style={sectionStyle}>
            <div style={labelStyle}>Setter Controls</div>
            {editOpen ? (
              <div>
                <input value={editName} onChange={e => setEditName(e.target.value)} placeholder="Route name" style={inputStyle} />
                <input value={editGrade} onChange={e => setEditGrade(e.target.value)} placeholder="Grade" style={{ ...inputStyle, marginTop: 6 }} />
                {editState === 'error' && <div style={{ fontSize: 10, color: COLORS.red, marginTop: 4 }}>Save failed.</div>}
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <button onClick={() => { setEditOpen(false); setEditState('idle'); }} style={ghostBtn}>Cancel</button>
                  <button onClick={handleUpdateRoute} disabled={editState === 'saving'} style={{ ...primaryBtn, flex: 1 }}>
                    {editState === 'saving' ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </div>
            ) : archiveConfirm ? (
              <div>
                <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 8 }}>Remove from public list?</div>
                {archiveState === 'error' && <div style={{ fontSize: 10, color: COLORS.red, marginBottom: 6 }}>Archive failed.</div>}
                <div style={{ display: 'flex', gap: 6 }}>
                  <button onClick={() => setArchiveConfirm(false)} style={ghostBtn}>Cancel</button>
                  <button onClick={handleArchive} disabled={archiveState === 'saving'} style={{ ...dangerBtn, flex: 1 }}>
                    {archiveState === 'saving' ? 'Archiving…' : 'Confirm'}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => setEditOpen(true)} style={{ ...ghostBtn, flex: 1 }}>Edit</button>
                <button onClick={() => setArchiveConfirm(true)} style={{ ...dangerBtn, flex: 1 }}>Archive</button>
              </div>
            )}
          </div>
        )}

        {/* Tick section */}
        <div style={sectionStyle}>
          {!user ? (
            <div style={{ fontSize: 11, color: COLORS.dim }}>
              <Link href="/login" style={{ color: COLORS.orange, textDecoration: 'none' }}>Sign in</Link>
              {' '}to log a tick.
            </div>
          ) : route.status === 'archived' ? (
            <div style={{ fontSize: 11, color: COLORS.dim }}>Archived — ticks disabled.</div>
          ) : tickState === 'done' ? (
            <div style={{ fontSize: 12, color: COLORS.green }}>
              ✓ Tick logged! ({attempts} attempt{attempts !== 1 ? 's' : ''})
              <button onClick={() => { setTickState('idle'); setTickOpen(false); setAttempts(1); }} style={resetBtn}>
                Log another
              </button>
            </div>
          ) : (
            <>
              <button onClick={() => setTickOpen(o => !o)} style={tickBtn}>
                {tickOpen ? 'Cancel' : 'Log Tick'}
              </button>
              {tickOpen && (
                <div style={{ marginTop: 10 }}>
                  <div style={labelStyle}>Attempts</div>
                  <div style={{ display: 'flex', gap: 5, marginBottom: 10 }}>
                    {[1, 2, 3, 4, 5].map(n => (
                      <button key={n} onClick={() => setAttempts(n)} style={attemptBtn(n === attempts)}>
                        {n === 5 ? '5+' : n}
                      </button>
                    ))}
                  </div>
                  <button onClick={handleLogTick} disabled={tickState === 'saving'} style={confirmBtn(tickState === 'saving')}>
                    {tickState === 'saving' ? 'Saving…' : 'Confirm'}
                  </button>
                  {tickState === 'error' && <div style={{ fontSize: 11, color: COLORS.red, marginTop: 6 }}>Failed — try again.</div>}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const centerStyle: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', alignItems: 'center',
  justifyContent: 'center', height: `calc(100vh - ${NAV_H}px)`, background: COLORS.bg,
  fontFamily: FONT, color: COLORS.muted,
};

const panelStyle: React.CSSProperties = {
  position: 'absolute', top: 16, right: 16, width: 220,
  background: 'rgba(13,13,20,0.90)', border: `1px solid ${COLORS.border}`,
  borderRadius: 10, padding: '14px 14px', backdropFilter: 'blur(10px)',
  fontFamily: FONT, fontSize: 12, color: COLORS.text, userSelect: 'none',
};

const backLink: React.CSSProperties = { fontSize: 11, color: COLORS.dim, textDecoration: 'none' };

const sectionStyle: React.CSSProperties = {
  borderTop: `1px solid ${COLORS.border}`, paddingTop: 10, marginTop: 10,
};

const labelStyle: React.CSSProperties = {
  fontSize: 10, color: COLORS.dim, textTransform: 'uppercase',
  letterSpacing: '0.12em', marginBottom: 6,
};

function gradeBadge(color: string): React.CSSProperties {
  return {
    display: 'inline-block', padding: '2px 7px', borderRadius: 4,
    fontSize: 11, fontWeight: 700,
    background: `${color}22`, color, border: `1px solid ${color}44`,
  };
}

const archivedBadge: React.CSSProperties = {
  display: 'inline-block', padding: '2px 6px', borderRadius: 4,
  fontSize: 10, fontWeight: 700, letterSpacing: '0.06em',
  background: 'rgba(107,114,128,0.15)', color: COLORS.muted,
  border: '1px solid rgba(107,114,128,0.3)',
};

const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '6px 8px',
  background: 'rgba(255,255,255,0.05)', border: `1px solid ${COLORS.border}`,
  borderRadius: 5, color: '#f3f4f6', fontFamily: 'inherit', fontSize: 12, outline: 'none',
};

const baseBtn: React.CSSProperties = {
  padding: '6px 0', borderRadius: 5, border: 'none', cursor: 'pointer',
  fontSize: 11, fontWeight: 700, fontFamily: 'inherit',
};

const ghostBtn: React.CSSProperties = { ...baseBtn, background: 'rgba(255,255,255,0.06)', color: '#9ca3af' };
const primaryBtn: React.CSSProperties = { ...baseBtn, background: COLORS.orange, color: '#fff' };
const dangerBtn: React.CSSProperties = {
  ...baseBtn, background: 'rgba(239,68,68,0.15)', color: COLORS.red,
  border: '1px solid rgba(239,68,68,0.3)',
};

const tickBtn: React.CSSProperties = {
  width: '100%', padding: '7px 0', borderRadius: 6, border: 'none',
  cursor: 'pointer', fontSize: 12, fontWeight: 700, fontFamily: 'inherit',
  background: COLORS.orange, color: '#fff',
};

function attemptBtn(active: boolean): React.CSSProperties {
  return {
    flex: 1, padding: '5px 0', borderRadius: 5,
    border: `1px solid ${active ? COLORS.orange : COLORS.border}`,
    background: active ? `${COLORS.orange}22` : COLORS.surface,
    color: active ? COLORS.orange : COLORS.dim,
    fontWeight: active ? 700 : 400, fontFamily: 'inherit', fontSize: 11, cursor: 'pointer',
  };
}

function confirmBtn(disabled: boolean): React.CSSProperties {
  return {
    width: '100%', padding: '7px 0', borderRadius: 6, border: 'none',
    cursor: disabled ? 'not-allowed' : 'pointer',
    fontSize: 12, fontWeight: 700, fontFamily: 'inherit',
    background: disabled ? 'rgba(255,255,255,0.06)' : COLORS.green,
    color: disabled ? COLORS.dim : '#fff',
  };
}

const resetBtn: React.CSSProperties = {
  display: 'block', marginTop: 8, background: 'none', border: 'none',
  color: COLORS.dim, fontSize: 11, fontFamily: 'inherit',
  cursor: 'pointer', padding: 0, textDecoration: 'underline',
};
