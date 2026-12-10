'use client';
import { useState } from 'react';
import type { Hold, InventoryItem } from '@betadraft3d/types';
import type { AuthUser } from '../hooks/useAuth';
import type { WallOption } from './DevHUD';
import { COLORS, FONT } from '../theme';

export interface RouteSummary { id: string; name: string; grade: string }

interface Props {
  mode: 'view' | 'set';
  onModeChange: (m: 'view' | 'set') => void;
  user: AuthUser | null;
  onLogout: () => Promise<void>;

  walls: WallOption[];
  selectedWallId: string;
  onWallChange: (wallId: string) => void;

  /** The signed-in setter's routes on this wall, to continue working on. */
  myRoutes: RouteSummary[];
  onResumeRoute: (routeId: string) => void;
  activeRoute: RouteSummary | null;
  onCreateRoute: (name: string, grade: string) => Promise<void>;
  onClearRoute: () => void;
  creating: boolean;
  holdCount: number;

  brush: InventoryItem | null;
  rotationDeg: number;
  onRotationChange: (deg: number) => void;
  selectedHold: Hold | null;
  onRemoveHold: () => void;
  notice: string | null;
}

export default function SetterPanel(p: Props) {
  const [name, setName]   = useState('');
  const [grade, setGrade] = useState('');

  async function handleCreate() {
    const n = name.trim();
    const g = grade.trim();
    if (!n || !g) return;
    await p.onCreateRoute(n, g);
    setName('');
    setGrade('');
  }

  const canCreate = !p.creating && name.trim().length > 0 && grade.trim().length > 0;

  return (
    <div style={panelStyle}>
      {/* Mode toggle */}
      <div style={{ display: 'flex', gap: 5 }}>
        {(['view', 'set'] as const).map(m => (
          <button key={m} onClick={() => p.onModeChange(m)} style={modeBtn(m === p.mode)}>
            {m.toUpperCase()}
          </button>
        ))}
      </div>

      <div style={sectionStyle}>
        <div style={labelStyle}>Wall</div>
        <select value={p.selectedWallId} onChange={e => p.onWallChange(e.target.value)} style={inputStyle}>
          {p.walls.length === 0 && <option value="">No walls loaded</option>}
          {p.walls.map(w => (
            <option key={w.id} value={w.id}>{w.gymName} · {w.name}</option>
          ))}
        </select>
      </div>

      {p.mode === 'set' && (
        !p.user ? (
          <div style={sectionStyle}>
            <div style={{ fontSize: 11, color: COLORS.muted, marginBottom: 10 }}>Sign in to set routes.</div>
            <a href="/login" style={primaryLink}>Sign in →</a>
          </div>
        ) : p.activeRoute ? (
          <>
            <div style={sectionStyle}>
              <div style={labelStyle}>Setting</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: COLORS.text }}>{p.activeRoute.name}</div>
              <div style={{ fontSize: 11, color: COLORS.muted }}>
                {p.activeRoute.grade} · {p.holdCount} hold{p.holdCount !== 1 ? 's' : ''}
              </div>
            </div>

            <div style={sectionStyle}>
              <div style={labelStyle}>Placing</div>
              {p.brush ? (
                <>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 12 }}>
                    <span style={{ width: 10, height: 10, borderRadius: '50%', background: p.brush.color, flexShrink: 0 }} />
                    <span>{p.brush.colorName} {p.brush.design.name}</span>
                  </div>
                  <div style={{ fontSize: 10, color: COLORS.dim, margin: '4px 0 8px' }}>
                    {p.brush.available} free · click the wall to mount
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: COLORS.dim }}>
                    <span>Rotation</span><span>{p.rotationDeg}°</span>
                  </div>
                  <input
                    type="range" min={-180} max={180} step={15}
                    value={p.rotationDeg}
                    onChange={e => p.onRotationChange(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                  <div style={{ fontSize: 10, color: COLORS.dim }}>R rotates 15° · Esc clears</div>
                </>
              ) : (
                <div style={{ fontSize: 11, color: COLORS.muted }}>Pick a hold from the library →</div>
              )}
            </div>

            {p.selectedHold && (
              <div style={sectionStyle}>
                <div style={labelStyle}>Selected hold</div>
                <div style={{ fontSize: 12, marginBottom: 8 }}>
                  {p.selectedHold.colorName} {p.selectedHold.design.name}
                </div>
                <button onClick={p.onRemoveHold} style={dangerBtn}>Remove from wall (Del)</button>
              </div>
            )}

            {p.notice && <div style={noticeStyle}>{p.notice}</div>}

            <div style={sectionStyle}>
              <button onClick={p.onClearRoute} style={ghostBtn}>Done setting</button>
            </div>
          </>
        ) : (
          <>
            {p.myRoutes.length > 0 && (
              <div style={sectionStyle}>
                <div style={labelStyle}>Continue a route</div>
                <select value="" onChange={e => e.target.value && p.onResumeRoute(e.target.value)} style={inputStyle}>
                  <option value="">Choose…</option>
                  {p.myRoutes.map(r => <option key={r.id} value={r.id}>{r.grade} · {r.name}</option>)}
                </select>
              </div>
            )}

            <div style={sectionStyle}>
              <div style={labelStyle}>New route</div>
              <input
                value={name} onChange={e => setName(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleCreate()}
                placeholder="Route name" style={inputStyle}
              />
              <input
                value={grade} onChange={e => setGrade(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleCreate()}
                placeholder="Grade (e.g. V4)" style={{ ...inputStyle, marginTop: 6 }}
              />
              <button onClick={handleCreate} disabled={!canCreate} style={createBtn(!canCreate)}>
                {p.creating ? 'Creating…' : 'Create route'}
              </button>
            </div>

            {p.notice && <div style={noticeStyle}>{p.notice}</div>}

            <div style={{ ...sectionStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 10, color: COLORS.dim, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 130 }}>
                {p.user.email}
              </span>
              <button onClick={p.onLogout} style={logoutBtn}>Sign out</button>
            </div>
          </>
        )
      )}
    </div>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const panelStyle: React.CSSProperties = {
  position: 'absolute', top: 16, left: 16, width: 220,
  background: 'rgba(13,13,20,0.92)', border: `1px solid ${COLORS.border}`,
  borderRadius: 10, padding: 14, backdropFilter: 'blur(10px)',
  fontFamily: FONT, fontSize: 12, color: COLORS.text, userSelect: 'none',
  maxHeight: 'calc(100% - 32px)', overflowY: 'auto',
};

const sectionStyle: React.CSSProperties = {
  borderTop: `1px solid ${COLORS.border}`, marginTop: 12, paddingTop: 12,
};

const labelStyle: React.CSSProperties = {
  fontSize: 10, color: COLORS.dim, textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 6,
};

function modeBtn(active: boolean): React.CSSProperties {
  return {
    flex: 1, padding: '5px 0', borderRadius: 6, border: 'none', cursor: 'pointer',
    fontSize: 11, fontWeight: 700, letterSpacing: '0.06em', fontFamily: 'inherit',
    background: active ? COLORS.orange : 'rgba(255,255,255,0.06)',
    color: active ? '#fff' : COLORS.muted,
  };
}

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '6px 8px', borderRadius: 6,
  border: '1px solid rgba(255,255,255,0.10)', background: 'rgba(255,255,255,0.04)',
  color: COLORS.text, fontSize: 12, fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box',
};

function createBtn(disabled: boolean): React.CSSProperties {
  return {
    width: '100%', marginTop: 10, padding: '7px 0', borderRadius: 6, border: 'none',
    cursor: disabled ? 'not-allowed' : 'pointer', fontSize: 12, fontWeight: 700, fontFamily: 'inherit',
    background: disabled ? 'rgba(255,255,255,0.06)' : COLORS.orange,
    color: disabled ? COLORS.dim : '#fff',
  };
}

const ghostBtn: React.CSSProperties = {
  width: '100%', padding: '6px 0', borderRadius: 6, border: '1px solid rgba(255,255,255,0.10)',
  cursor: 'pointer', fontSize: 11, fontFamily: 'inherit', background: 'rgba(255,255,255,0.04)', color: COLORS.muted,
};

const dangerBtn: React.CSSProperties = {
  ...ghostBtn, background: 'rgba(239,68,68,0.12)', color: COLORS.red, border: '1px solid rgba(239,68,68,0.3)',
};

const noticeStyle: React.CSSProperties = {
  marginTop: 10, padding: '6px 8px', borderRadius: 6, fontSize: 11,
  background: 'rgba(239,68,68,0.1)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.25)',
};

const primaryLink: React.CSSProperties = {
  display: 'inline-block', padding: '6px 14px', borderRadius: 6, background: COLORS.orange,
  color: '#fff', fontSize: 11, fontWeight: 700, fontFamily: 'inherit', textDecoration: 'none',
};

const logoutBtn: React.CSSProperties = {
  padding: '3px 8px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.08)',
  background: 'transparent', color: COLORS.dim, fontSize: 10, fontFamily: 'inherit', cursor: 'pointer',
};
