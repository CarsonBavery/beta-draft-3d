'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiClient, gql } from '@betadraft3d/api-client';
import { COLORS, FONT, NAV_H } from '../theme';

const GYMS_QUERY = gql`
  query Gyms {
    gyms {
      id name city
      walls { id routeCount }
    }
  }
`;

interface GymItem {
  id: string;
  name: string;
  city: string;
  walls: { id: string; routeCount: number }[];
}

export default function GymsPage() {
  const [gyms, setGyms]       = useState<GymItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  useEffect(() => {
    apiClient.request<{ gyms: GymItem[] }>(GYMS_QUERY)
      .then(data => setGyms(data.gyms))
      .catch(() => setError('Could not load gyms. Is the API running on :8080?'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={centerStyle}>Loading…</div>;
  if (error) return <div style={{ ...centerStyle, color: COLORS.red }}>{error}</div>;

  return (
    <div style={pageStyle}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={h1Style}>Find a Gym</h1>
        <div style={{ fontSize: 12, color: COLORS.muted, marginTop: 4 }}>
          Browse walls and routes in 3D.
        </div>
      </div>

      <div style={gridStyle}>
        {gyms.map(gym => {
          const routeTotal = gym.walls.reduce((sum, w) => sum + w.routeCount, 0);
          return (
            <Link key={gym.id} href={`/gyms/${gym.id}`} style={cardStyle}>
              <div style={nameStyle}>{gym.name}</div>
              <div style={metaStyle}>{gym.city}</div>
              <div style={metaStyle}>
                {gym.walls.length} wall{gym.walls.length !== 1 ? 's' : ''}
                {' · '}
                {routeTotal} active route{routeTotal !== 1 ? 's' : ''}
              </div>
              <div style={viewLinkStyle}>View gym →</div>
            </Link>
          );
        })}
        {gyms.length === 0 && (
          <div style={{ fontSize: 12, color: COLORS.dim }}>No gyms yet.</div>
        )}
      </div>
    </div>
  );
}

const centerStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  height: `calc(100vh - ${NAV_H}px)`, background: COLORS.bg,
  fontFamily: FONT, color: COLORS.muted, fontSize: 13,
};

const pageStyle: React.CSSProperties = {
  minHeight: '100vh', background: COLORS.bg, fontFamily: FONT,
  padding: '32px 32px', color: COLORS.text,
};

const h1Style: React.CSSProperties = {
  fontSize: 22, fontWeight: 700, color: COLORS.text, margin: 0, letterSpacing: '-0.02em',
};

const gridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
  gap: 12, maxWidth: 720,
};

const cardStyle: React.CSSProperties = {
  display: 'block', padding: '16px 18px',
  background: COLORS.surface, border: `1px solid ${COLORS.border}`,
  borderRadius: 10, textDecoration: 'none', color: COLORS.text,
};

const nameStyle: React.CSSProperties = {
  fontSize: 14, fontWeight: 700, color: COLORS.text, marginBottom: 4,
};

const metaStyle: React.CSSProperties = {
  fontSize: 11, color: COLORS.muted, marginBottom: 4,
};

const viewLinkStyle: React.CSSProperties = {
  fontSize: 11, color: COLORS.orange, fontWeight: 700, marginTop: 8,
};
