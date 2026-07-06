'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiClient, gql } from '@betadraft3d/api-client';

const DEV_GYM_ID = '00000000-0000-0000-0000-000000000010';

const ROUTES_QUERY = gql`
  query Routes($gymId: ID!) {
    routes(gymId: $gymId) {
      id
      name
      grade
      createdAt
      holds { id }
    }
  }
`;

interface RouteItem {
  id: string;
  name: string;
  grade: string;
  createdAt: string;
  holds: { id: string }[];
}

function gradeColor(grade: string): string {
  const n = parseInt(grade.replace(/\D/g, ''), 10);
  if (isNaN(n)) return '#6b7280';
  if (n <= 2) return '#22c55e';
  if (n <= 5) return '#eab308';
  if (n <= 8) return '#f97316';
  return '#ef4444';
}

export default function RoutesPage() {
  const [routes, setRoutes] = useState<RouteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState('');

  useEffect(() => {
    apiClient
      .request<{ routes: RouteItem[] }>(ROUTES_QUERY, { gymId: DEV_GYM_ID })
      .then(data => setRoutes(data.routes))
      .catch(() => setError('Could not load routes — is the API running on :8080?'))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div style={pageStyle}>
      {/* Header */}
      <div style={headerStyle}>
        <Link href="/" style={backLink}>← Setter View</Link>
        <h1 style={titleStyle}>Routes</h1>
        <span style={{ color: '#4b5563', fontSize: 12 }}>
          {!loading && !error && `${routes.length} active`}
        </span>
      </div>

      {loading && <div style={msgStyle}>Loading…</div>}
      {error   && <div style={{ ...msgStyle, color: '#ef4444' }}>{error}</div>}

      <div style={listStyle}>
        {routes.map(route => (
          <Link key={route.id} href={`/routes/${route.id}`} style={cardStyle}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={gradeBadgeStyle(route.grade)}>{route.grade}</span>
              <span style={{ fontWeight: 700, fontSize: 14, color: '#f3f4f6' }}>
                {route.name}
              </span>
            </div>
            <div style={{ color: '#6b7280', fontSize: 11, marginTop: 6 }}>
              {route.holds.length} hold{route.holds.length !== 1 ? 's' : ''}
              &nbsp;·&nbsp;
              {new Date(route.createdAt).toLocaleDateString()}
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────

const pageStyle: React.CSSProperties = {
  minHeight: '100vh',
  background: '#0d0d14',
  fontFamily: "'Menlo', 'Consolas', monospace",
  color: '#e5e7eb',
  padding: '32px 24px',
  maxWidth: 640,
  margin: '0 auto',
};

const headerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'baseline',
  gap: 16,
  marginBottom: 28,
};

const backLink: React.CSSProperties = {
  fontSize: 12,
  color: '#4b5563',
  textDecoration: 'none',
  whiteSpace: 'nowrap',
};

const titleStyle: React.CSSProperties = {
  fontSize: 20,
  fontWeight: 700,
  color: '#f97316',
  margin: 0,
  flex: 1,
};

const msgStyle: React.CSSProperties = {
  color: '#6b7280',
  fontSize: 13,
  padding: '16px 0',
};

const listStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 10,
};

const cardStyle: React.CSSProperties = {
  display: 'block',
  background: 'rgba(255,255,255,0.03)',
  border: '1px solid rgba(255,255,255,0.07)',
  borderRadius: 10,
  padding: '14px 16px',
  textDecoration: 'none',
  transition: 'border-color 0.15s',
  cursor: 'pointer',
};

function gradeBadgeStyle(grade: string): React.CSSProperties {
  const color = gradeColor(grade);
  return {
    display: 'inline-block',
    padding: '2px 8px',
    borderRadius: 4,
    fontSize: 11,
    fontWeight: 700,
    background: `${color}22`,
    color,
    border: `1px solid ${color}44`,
    letterSpacing: '0.04em',
  };
}
