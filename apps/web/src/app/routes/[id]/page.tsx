'use client';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiClient, gql } from '@betadraft3d/api-client';
import type { Hold } from '@betadraft3d/types';

const WallViewer = dynamic(() => import('../../components/WallViewer'), { ssr: false });

// ── GraphQL ──────────────────────────────────────────────────────────────────

const ROUTE_QUERY = gql`
  query Route($id: ID!) {
    route(id: $id) {
      id setterId name grade status createdAt
      holds { id type color coordinate { x y z } }
    }
  }
`;

const MESH_QUERY = gql`{ gyms { walls { meshUrl } } }`;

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

interface AuthUser { userId: string; email: string }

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

export default function RouteDetailPage({ params }: { params: { id: string } }) {
  const { id } = params;
  const router = useRouter();

  const [route, setRoute]     = useState<RouteData | null>(null);
  const [meshUrl, setMeshUrl] = useState<string | undefined>(undefined);
  const [user, setUser]       = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  // Tick form
  const [tickOpen, setTickOpen]   = useState(false);
  const [attempts, setAttempts]   = useState(1);
  const [tickState, setTickState] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');

  // Edit form
  const [editOpen, setEditOpen]   = useState(false);
  const [editName, setEditName]   = useState('');
  const [editGrade, setEditGrade] = useState('');
  const [editState, setEditState] = useState<'idle' | 'saving' | 'error'>('idle');

  // Archive
  const [archiveConfirm, setArchiveConfirm] = useState(false);
  const [archiveState, setArchiveState]     = useState<'idle' | 'saving' | 'error'>('idle');

  useEffect(() => {
    fetch('/api/auth/me', { credentials: 'include' })
      .then(r => r.ok ? r.json() : null)
      .then((data: AuthUser | null) => { if (data) setUser(data); })
      .catch(() => {});

    Promise.all([
      apiClient.request<{ route: RouteData }>(ROUTE_QUERY, { id }),
      apiClient.request<{ gyms: { walls: { meshUrl: string }[] }[] }>(MESH_QUERY),
    ])
      .then(([routeData, gymData]) => {
        setRoute(routeData.route);
        setEditName(routeData.route.name);
        setEditGrade(routeData.route.grade);
        const url = gymData.gyms[0]?.walls[0]?.meshUrl;
        if (url) setMeshUrl(url);
      })
      .catch(() => setError('Could not load route — is the API running on :8080?'))
      .finally(() => setLoading(false));
  }, [id]);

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
      router.push('/routes');
    } catch { setArchiveState('error'); }
  }

  const holdCounts = route?.holds.reduce<Partial<Record<Hold['type'], number>>>((acc, h) => {
    acc[h.type] = (acc[h.type] ?? 0) + 1;
    return acc;
  }, {}) ?? {};

  // ── Render ────────────────────────────────────────────────────────────────

  if (loading) return <div style={{ ...centerStyle, color: '#6b7280' }}>Loading…</div>;

  if (error || !route) return (
    <div style={centerStyle}>
      <div style={{ color: '#ef4444', marginBottom: 12 }}>{error || 'Route not found.'}</div>
      <Link href="/routes" style={backLink}>← Back to routes</Link>
    </div>
  );

  return (
    <div style={{ position: 'relative', width: '100vw', height: '100vh' }}>
      <WallViewer meshUrl={meshUrl} holds={route.holds} />

      <div style={panelStyle}>
        <Link href="/routes" style={backLink}>← Routes</Link>

        {/* Route header */}
        <div style={{ marginTop: 10, marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={gradeBadge(route.grade)}>{route.grade}</span>
            {route.status === 'archived' && (
              <span style={archivedBadge}>Archived</span>
            )}
            <span style={{ fontSize: 14, fontWeight: 700, color: '#f3f4f6' }}>{route.name}</span>
          </div>
          <div style={{ fontSize: 11, color: '#6b7280' }}>
            {new Date(route.createdAt).toLocaleDateString()}
          </div>
        </div>

        {/* Hold breakdown */}
        {route.holds.length > 0 && (
          <div style={sectionStyle}>
            <div style={labelStyle}>Holds ({route.holds.length})</div>
            {(Object.entries(holdCounts) as [Hold['type'], number][]).map(([type, count]) => (
              <div key={type} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                <span style={{ color: '#9ca3af' }}>{TYPE_LABEL[type]}</span>
                <span style={{ color: '#6b7280' }}>{count}</span>
              </div>
            ))}
          </div>
        )}

        {/* Setter controls — only shown to owning setter on non-archived routes */}
        {isOwner && route.status !== 'archived' && (
          <div style={sectionStyle}>
            <div style={labelStyle}>Setter Controls</div>

            {/* Edit form */}
            {editOpen ? (
              <div>
                <input
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  placeholder="Route name"
                  style={inputStyle}
                />
                <input
                  value={editGrade}
                  onChange={e => setEditGrade(e.target.value)}
                  placeholder="Grade (e.g. V4)"
                  style={{ ...inputStyle, marginTop: 6 }}
                />
                {editState === 'error' && (
                  <div style={{ fontSize: 10, color: '#ef4444', marginTop: 4 }}>Save failed.</div>
                )}
                <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                  <button onClick={() => { setEditOpen(false); setEditState('idle'); }} style={ghostBtn}>
                    Cancel
                  </button>
                  <button
                    onClick={handleUpdateRoute}
                    disabled={editState === 'saving'}
                    style={{ ...primaryBtn, flex: 1 }}
                  >
                    {editState === 'saving' ? 'Saving…' : 'Save'}
                  </button>
                </div>
              </div>
            ) : archiveConfirm ? (
              <div>
                <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 8 }}>
                  Remove from public list?
                </div>
                {archiveState === 'error' && (
                  <div style={{ fontSize: 10, color: '#ef4444', marginBottom: 6 }}>Archive failed.</div>
                )}
                <div style={{ display: 'flex', gap: 6 }}>
                  <button onClick={() => setArchiveConfirm(false)} style={ghostBtn}>
                    Cancel
                  </button>
                  <button
                    onClick={handleArchive}
                    disabled={archiveState === 'saving'}
                    style={{ ...dangerBtn, flex: 1 }}
                  >
                    {archiveState === 'saving' ? 'Archiving…' : 'Confirm'}
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => setEditOpen(true)} style={{ ...ghostBtn, flex: 1 }}>
                  Edit
                </button>
                <button onClick={() => setArchiveConfirm(true)} style={{ ...dangerBtn, flex: 1 }}>
                  Archive
                </button>
              </div>
            )}
          </div>
        )}

        {/* Tick section */}
        <div style={sectionStyle}>
          {!user ? (
            <div style={{ fontSize: 11, color: '#4b5563' }}>
              <Link href="/login" style={{ color: '#f97316', textDecoration: 'none' }}>Sign in</Link>
              {' '}to log a tick.
            </div>
          ) : route.status === 'archived' ? (
            <div style={{ fontSize: 11, color: '#4b5563' }}>Archived — ticks disabled.</div>
          ) : tickState === 'done' ? (
            <div style={{ fontSize: 12, color: '#22c55e' }}>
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
                  <button
                    onClick={handleLogTick}
                    disabled={tickState === 'saving'}
                    style={confirmBtn(tickState === 'saving')}
                  >
                    {tickState === 'saving' ? 'Saving…' : 'Confirm'}
                  </button>
                  {tickState === 'error' && (
                    <div style={{ fontSize: 11, color: '#ef4444', marginTop: 6 }}>Failed — try again.</div>
                  )}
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
  justifyContent: 'center', height: '100vh', background: '#0d0d14',
  fontFamily: "'Menlo', 'Consolas', monospace", color: '#e5e7eb',
};

const panelStyle: React.CSSProperties = {
  position: 'absolute', top: 16, right: 16, width: 220,
  background: 'rgba(13,13,20,0.90)', border: '1px solid rgba(255,255,255,0.07)',
  borderRadius: 10, padding: '14px 14px', backdropFilter: 'blur(10px)',
  fontFamily: "'Menlo', 'Consolas', monospace", fontSize: 12,
  color: '#e5e7eb', userSelect: 'none',
};

const backLink: React.CSSProperties = { fontSize: 11, color: '#4b5563', textDecoration: 'none' };

const sectionStyle: React.CSSProperties = {
  borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 10, marginTop: 10,
};

const labelStyle: React.CSSProperties = {
  fontSize: 10, color: '#4b5563', textTransform: 'uppercase',
  letterSpacing: '0.12em', marginBottom: 6,
};

function gradeBadge(grade: string): React.CSSProperties {
  const color = gradeColor(grade);
  return {
    display: 'inline-block', padding: '2px 7px', borderRadius: 4,
    fontSize: 11, fontWeight: 700,
    background: `${color}22`, color, border: `1px solid ${color}44`,
  };
}

const archivedBadge: React.CSSProperties = {
  display: 'inline-block', padding: '2px 6px', borderRadius: 4,
  fontSize: 10, fontWeight: 700, letterSpacing: '0.06em',
  background: 'rgba(107,114,128,0.15)', color: '#6b7280',
  border: '1px solid rgba(107,114,128,0.3)',
};

const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', padding: '6px 8px',
  background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.10)',
  borderRadius: 5, color: '#f3f4f6', fontFamily: 'inherit', fontSize: 12,
  outline: 'none',
};

const baseBtn: React.CSSProperties = {
  padding: '6px 0', borderRadius: 5, border: 'none', cursor: 'pointer',
  fontSize: 11, fontWeight: 700, fontFamily: 'inherit',
};

const ghostBtn: React.CSSProperties = {
  ...baseBtn, background: 'rgba(255,255,255,0.06)', color: '#9ca3af',
};

const primaryBtn: React.CSSProperties = {
  ...baseBtn, background: '#f97316', color: '#fff',
};

const dangerBtn: React.CSSProperties = {
  ...baseBtn, background: 'rgba(239,68,68,0.15)', color: '#ef4444',
  border: '1px solid rgba(239,68,68,0.3)',
};

const tickBtn: React.CSSProperties = {
  width: '100%', padding: '7px 0', borderRadius: 6, border: 'none',
  cursor: 'pointer', fontSize: 12, fontWeight: 700, fontFamily: 'inherit',
  background: '#f97316', color: '#fff',
};

function attemptBtn(active: boolean): React.CSSProperties {
  return {
    flex: 1, padding: '5px 0', borderRadius: 5,
    border: `1px solid ${active ? '#f97316' : 'rgba(255,255,255,0.08)'}`,
    background: active ? '#f9731622' : 'rgba(255,255,255,0.03)',
    color: active ? '#f97316' : '#6b7280',
    fontWeight: active ? 700 : 400, fontFamily: 'inherit', fontSize: 11, cursor: 'pointer',
  };
}

function confirmBtn(disabled: boolean): React.CSSProperties {
  return {
    width: '100%', padding: '7px 0', borderRadius: 6, border: 'none',
    cursor: disabled ? 'not-allowed' : 'pointer',
    fontSize: 12, fontWeight: 700, fontFamily: 'inherit',
    background: disabled ? 'rgba(255,255,255,0.06)' : '#22c55e',
    color: disabled ? '#4b5563' : '#fff',
  };
}

const resetBtn: React.CSSProperties = {
  display: 'block', marginTop: 8, background: 'none', border: 'none',
  color: '#6b7280', fontSize: 11, fontFamily: 'inherit',
  cursor: 'pointer', padding: 0, textDecoration: 'underline',
};
