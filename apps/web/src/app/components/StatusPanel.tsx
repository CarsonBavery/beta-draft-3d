import type { Hold } from '@betadraft3d/types';

const STATUS_ITEMS: { label: string; done: boolean }[] = [
  // Phase 1–3: Monorepo + Web scaffold
  { label: 'Root package.json / turbo.json', done: true },
  { label: 'apps/web (Next.js + R3F)', done: true },
  { label: 'apps/mobile (Expo skeleton)', done: true },
  { label: 'packages/types', done: true },
  { label: 'packages/ui-core', done: true },
  { label: 'packages/api-client', done: true },
  // Phase 4: GraphQL API
  { label: 'GraphQL schema + gqlgen', done: true },
  { label: 'core-api resolvers (all queries + mutations)', done: true },
  // Phase 5: PostgreSQL
  { label: 'pgx/v5 connection pool', done: true },
  { label: 'DB schema + seed applied', done: true },
  { label: 'Resolvers hit real Postgres', done: true },
  // Phase 6: Hold rendering
  { label: 'HoldMarker (R3F sphere)', done: true },
  { label: 'WallViewer renders holds[]', done: true },
  // Phase 7: Mesh loading
  { label: 'useGLTF + test-wall.glb', done: true },
  // Phase 8: Setter workflow
  { label: 'Mode toggle (view/set)', done: true },
  { label: 'Route create + placeHold mutations', done: true },
  // Phase 9: Auth
  { label: 'JWT login + /auth/me + middleware', done: true },
  // Phase 10: Tick logging
  { label: '/routes list + /routes/[id] detail', done: true },
  { label: 'logTick mutation + attempts selector', done: true },
  // Phase 11: mesh-processor S3
  { label: 'mesh-processor .ply support + S3 upload', done: true },
  { label: 'updateWallMesh mutation + resolver', done: true },
  // Phase 12: Route lifecycle
  { label: 'status column + migration SQL', done: true },
  { label: 'updateRoute / archiveRoute mutations', done: true },
  { label: 'Setter Edit + Archive controls on detail', done: true },
  // Phase 13: App Shell + Global Navigation
  { label: 'AppNav — logo, links, auth pill', done: true },
  { label: 'useAuth() hook — module-level cache', done: true },
  { label: 'theme.ts — shared colour + spacing tokens', done: true },
  // Phase 14: Hold Visualization Enhancement
  { label: 'HoldMarker sequence numbers (<Text>)', done: true },
  { label: 'Route path <Line> connecting holds', done: true },
  { label: 'Hold info card overlay (readOnly mode)', done: true },
  { label: 'WallViewer readOnly prop', done: true },
  // Phase 15: Gym Finder + Wall-Scoped Routes
  { label: '/gyms list + /gyms/[id] wall cards', done: true },
  { label: 'Wall viewer with route-list panel', done: true },
  { label: 'Wall-scoped route detail page', done: true },
  { label: 'routes(wallId) + Route.wallId resolver', done: true },
  { label: 'Wall.routeCount + Gym.city schema', done: true },
  { label: 'SetterPanel wall selector', done: true },
  // Upcoming
  { label: 'Phase 16: Mobile App Scaffold', done: false },
];

const TYPE_LABEL: Record<Hold['type'], string> = {
  start: 'S',
  hand: 'H',
  foot: 'F',
  finish: 'X',
};

interface Props {
  holds: Hold[];
}

const panelStyle: React.CSSProperties = {
  position: 'absolute',
  top: 16,
  right: 16,
  width: 272,
  background: 'rgba(13, 13, 20, 0.90)',
  border: '1px solid rgba(255,255,255,0.07)',
  borderRadius: 10,
  padding: '14px 16px',
  backdropFilter: 'blur(10px)',
  fontFamily: "'Menlo', 'Consolas', monospace",
  fontSize: 12,
  color: '#e5e7eb',
  maxHeight: 'calc(100vh - 32px)',
  overflowY: 'auto',
  userSelect: 'none',
};

const sectionLabelStyle: React.CSSProperties = {
  color: '#4b5563',
  fontSize: 10,
  letterSpacing: '0.12em',
  textTransform: 'uppercase',
  marginBottom: 7,
};

const dividerStyle: React.CSSProperties = {
  borderTop: '1px solid rgba(255,255,255,0.06)',
  marginTop: 12,
  paddingTop: 12,
};

export default function StatusPanel({ holds }: Props) {
  const done = STATUS_ITEMS.filter(i => i.done).length;
  const total = STATUS_ITEMS.length;

  return (
    <div style={panelStyle}>
      {/* Header */}
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 14, fontWeight: 700, color: '#f97316', letterSpacing: '-0.01em' }}>
          BetaDraft3D
        </div>
        <div style={{ color: '#6b7280', fontSize: 11, marginTop: 3 }}>
          Phase 15 &nbsp;·&nbsp; 2026-07-23
        </div>
        <div style={{ marginTop: 8, height: 4, background: 'rgba(255,255,255,0.06)', borderRadius: 2 }}>
          <div
            style={{
              height: '100%',
              width: `${(done / total) * 100}%`,
              background: '#22c55e',
              borderRadius: 2,
              transition: 'width 0.4s ease',
            }}
          />
        </div>
        <div style={{ color: '#6b7280', fontSize: 10, marginTop: 4 }}>
          {done}/{total} milestones complete
        </div>
      </div>

      {/* Build Status */}
      <div style={dividerStyle}>
        <div style={sectionLabelStyle}>Build Status</div>
        {STATUS_ITEMS.map(item => (
          <div
            key={item.label}
            style={{ display: 'flex', alignItems: 'flex-start', gap: 7, marginBottom: 4 }}
          >
            <span style={{ color: item.done ? '#22c55e' : '#374151', flexShrink: 0, lineHeight: '16px' }}>
              {item.done ? '✓' : '○'}
            </span>
            <span style={{ color: item.done ? '#9ca3af' : '#4b5563', lineHeight: '16px', wordBreak: 'break-all' }}>
              {item.label}
            </span>
          </div>
        ))}
      </div>

      {/* Hold Log */}
      {holds.length > 0 && (
        <div style={dividerStyle}>
          <div style={sectionLabelStyle}>Hold Log ({holds.length})</div>
          {holds.map(h => (
            <div key={h.id} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3, fontSize: 11 }}>
              <span style={{
                display: 'inline-block',
                width: 16,
                height: 16,
                borderRadius: '50%',
                background: h.color,
                flexShrink: 0,
                lineHeight: '16px',
                textAlign: 'center',
                fontSize: 9,
                fontWeight: 700,
                color: '#fff',
              }}>
                {TYPE_LABEL[h.type]}
              </span>
              <span style={{ color: '#6b7280' }}>
                {`${h.coordinate.x.toFixed(2)}, ${h.coordinate.y.toFixed(2)}, ${h.coordinate.z.toFixed(2)}`}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Footer hint */}
      <div style={{ ...dividerStyle, color: '#374151', fontSize: 10 }}>
        SET mode: create route → click wall · Drag to orbit
      </div>
    </div>
  );
}
