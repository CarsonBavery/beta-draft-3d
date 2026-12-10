'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiClient, gql } from '@betadraft3d/api-client';
import { COLORS, FONT, NAV_H } from '../../theme';

const GYM_QUERY = gql`
  query Gym($id: ID!) {
    gym(id: $id) {
      id name city
      walls { id name routeCount }
    }
  }
`;

interface WallItem {
  id: string;
  name: string;
  routeCount: number;
}

interface GymData {
  id: string;
  name: string;
  city: string;
  walls: WallItem[];
}

export default function GymDetailPage({ params }: { params: { gymId: string } }) {
  const { gymId } = params;
  const [gym, setGym]         = useState<GymData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  useEffect(() => {
    apiClient.request<{ gym: GymData }>(GYM_QUERY, { id: gymId })
      .then(data => setGym(data.gym))
      .catch(() => setError('Could not load gym.'))
      .finally(() => setLoading(false));
  }, [gymId]);

  if (loading) return <div style={centerStyle}>Loading…</div>;
  if (error || !gym) return (
    <div style={centerStyle}>
      <div style={{ color: COLORS.red, marginBottom: 10 }}>{error || 'Gym not found.'}</div>
      <Link href="/gyms" style={backLinkStyle}>← Back to gyms</Link>
    </div>
  );

  return (
    <div style={pageStyle}>
      <div style={{ marginBottom: 8 }}>
        <Link href="/gyms" style={backLinkStyle}>← Gyms</Link>
      </div>

      <div style={{ marginBottom: 28 }}>
        <h1 style={h1Style}>{gym.name}</h1>
        <div style={{ fontSize: 12, color: COLORS.muted, marginTop: 4 }}>{gym.city}</div>
        <Link href={`/gyms/${gym.id}/holds`} style={{ ...viewLinkStyle, display: 'inline-block', marginTop: 12, textDecoration: 'none' }}>
          Hold library →
        </Link>
      </div>

      <div style={sectionLabelStyle}>Walls</div>
      <div style={gridStyle}>
        {gym.walls.map(wall => (
          <Link key={wall.id} href={`/gyms/${gym.id}/walls/${wall.id}`} style={cardStyle}>
            <div style={wallNameStyle}>{wall.name}</div>
            <div style={routeCountStyle}>
              {wall.routeCount} active route{wall.routeCount !== 1 ? 's' : ''}
            </div>
            <div style={viewLinkStyle}>View wall →</div>
          </Link>
        ))}
        {gym.walls.length === 0 && (
          <div style={{ fontSize: 12, color: COLORS.dim }}>No walls configured.</div>
        )}
      </div>
    </div>
  );
}

const centerStyle: React.CSSProperties = {
  display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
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

const sectionLabelStyle: React.CSSProperties = {
  fontSize: 10, color: COLORS.dim, textTransform: 'uppercase',
  letterSpacing: '0.12em', marginBottom: 12,
};

const gridStyle: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
  gap: 12, maxWidth: 720,
};

const cardStyle: React.CSSProperties = {
  display: 'block', padding: '16px 18px',
  background: COLORS.surface, border: `1px solid ${COLORS.border}`,
  borderRadius: 10, textDecoration: 'none', color: COLORS.text, cursor: 'pointer',
};

const wallNameStyle: React.CSSProperties = {
  fontSize: 14, fontWeight: 700, color: COLORS.text, marginBottom: 4,
};

const routeCountStyle: React.CSSProperties = {
  fontSize: 11, color: COLORS.muted, marginBottom: 10,
};

const viewLinkStyle: React.CSSProperties = {
  fontSize: 11, color: COLORS.orange, fontWeight: 700,
};

const backLinkStyle: React.CSSProperties = {
  fontSize: 11, color: COLORS.dim, textDecoration: 'none',
};
