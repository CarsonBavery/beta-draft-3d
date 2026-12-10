'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiClient, gql } from '@betadraft3d/api-client';
import type { InventoryItem } from '@betadraft3d/types';
import HoldLibrary from '../../../components/HoldLibrary';
import { INVENTORY_FIELDS } from '../../../lib/queries';
import { COLORS, FONT, NAV_H } from '../../../theme';

const QUERY = gql`
  query GymHolds($gymId: ID!) {
    gym(id: $gymId) { id name }
    holdInventory(gymId: $gymId) { ${INVENTORY_FIELDS} }
  }
`;

export default function GymHoldsPage({ params }: { params: { gymId: string } }) {
  const { gymId } = params;
  const [gym, setGym]             = useState<{ id: string; name: string } | null>(null);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState('');

  useEffect(() => {
    apiClient.request<{ gym: { id: string; name: string }; holdInventory: InventoryItem[] }>(QUERY, { gymId })
      .then(d => { setGym(d.gym); setInventory(d.holdInventory); })
      .catch(() => setError('Could not load the hold library.'))
      .finally(() => setLoading(false));
  }, [gymId]);

  if (loading) return <div style={centerStyle}>Loading…</div>;
  if (error || !gym) return <div style={{ ...centerStyle, color: COLORS.red }}>{error || 'Gym not found.'}</div>;

  return (
    <div style={pageStyle}>
      <Link href={`/gyms/${gymId}`} style={backLink}>← {gym.name}</Link>
      <h1 style={h1Style}>Hold library</h1>
      <div style={{ fontSize: 12, color: COLORS.muted, margin: '4px 0 24px' }}>
        Every hold {gym.name} owns, and how many are on the walls right now.
      </div>
      <div style={{ maxWidth: 1100 }}>
        <HoldLibrary items={inventory} variant="page" />
      </div>
    </div>
  );
}

const centerStyle: React.CSSProperties = {
  display: 'flex', alignItems: 'center', justifyContent: 'center',
  height: `calc(100vh - ${NAV_H}px)`, background: COLORS.bg, fontFamily: FONT, color: COLORS.muted, fontSize: 13,
};

const pageStyle: React.CSSProperties = {
  minHeight: `calc(100vh - ${NAV_H}px)`, background: COLORS.bg, fontFamily: FONT, padding: 32, color: COLORS.text,
};

const h1Style: React.CSSProperties = {
  fontSize: 22, fontWeight: 700, margin: '8px 0 0', letterSpacing: '-0.02em',
};

const backLink: React.CSSProperties = { fontSize: 11, color: COLORS.dim, textDecoration: 'none' };
