'use client';
import { useState } from 'react';
import type { Hold } from '@betadraft3d/types';
import type { AuthUser } from '../hooks/useAuth';
import type { WallOption } from './DevHUD';

const HOLD_TYPES: { type: Hold['type']; label: string; color: string }[] = [
  { type: 'start',  label: 'Start',  color: '#22c55e' },
  { type: 'hand',   label: 'Hand',   color: '#3b82f6' },
  { type: 'foot',   label: 'Foot',   color: '#eab308' },
  { type: 'finish', label: 'Finish', color: '#ef4444' },
];

interface ActiveRoute { id: string; name: string; grade: string }

interface Props {
  mode: 'view' | 'set';
  onModeChange: (m: 'view' | 'set') => void;
  holdType: Hold['type'];
  onHoldTypeChange: (t: Hold['type']) => void;
  activeRoute: ActiveRoute | null;
  onCreateRoute: (name: string, grade: string) => Promise<void>;
  onClearRoute: () => void;
  creating: boolean;
  user: AuthUser | null;
  onLogout: () => Promise<void>;
  walls: WallOption[];
  selectedWallId: string;
  onWallChange: (wallId: string) => void;
}

export default function SetterPanel({
  mode, onModeChange, holdType, onHoldTypeChange,
  activeRoute, onCreateRoute, onClearRoute, creating,
  user, onLogout, walls, selectedWallId, onWallChange,
}: Props) {
  const [name, setName]   = useState('');
  const [grade, setGrade] = useState('');

  async function handleCreate() {
    const n = name.trim();
    const g = grade.trim();
    if (!n || !g) return;
    await onCreateRoute(n, g);
    setName('');
    setGrade('');
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === 'Enter') handleCreate();
  }

  const canCreate = !creating && name.trim().length > 0 && grade.trim().length > 0;

  return (
    <div style={panelStyle}>
      {/* Mode toggle */}
      <div style={{ display: 'flex', gap: 5, marginBottom: mode === 'set' ? 12 : 0 }}>
        {(['view', 'set'] as const).map(m => (
          <button key={m} onClick={() => onModeChange(m)} style={modeBtn(m === mode)}>
            {m.toUpperCase()}
          </button>
        ))}
      </div>

      {mode === 'set' && (
        !user ? (
          /* ── Not signed in ── */
          <div style={{ marginTop: 2 }}>
            <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 10 }}>
              Sign in to set routes.
            </div>
            <a href="/login" style={signInLink}>Sign in →</a>
          </div>
        ) : activeRoute ? (
          /* ── Active route: hold type selector ── */
          <>
            <div style={labelStyle}>Active Route</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#f3f4f6', marginBottom: 2 }}>
              {activeRoute.name}
            </div>
            <div style={{ fontSize: 11, color: '#6b7280', marginBottom: 10 }}>
              {activeRoute.grade}
            </div>

            <div style={labelStyle}>Hold Type</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, marginBottom: 10 }}>
              {HOLD_TYPES.map(({ type, label, color }) => (
                <button
                  key={type}
                  onClick={() => onHoldTypeChange(type)}
                  style={typeBtn(type === holdType, color)}
                >
                  {label}
                </button>
              ))}
            </div>

            <button onClick={onClearRoute} style={clearBtn}>Finish Route</button>
          </>
        ) : (
          /* ── Signed in, no active route: creation form ── */
          <>
            <div style={labelStyle}>Wall</div>
            <select
              value={selectedWallId}
              onChange={e => onWallChange(e.target.value)}
              style={{ ...inputStyle, marginBottom: 10 }}
            >
              {walls.length === 0 && <option value="">No walls loaded</option>}
              {walls.map(w => (
                <option key={w.id} value={w.id}>{w.gymName} · {w.name}</option>
              ))}
            </select>

            <div style={labelStyle}>New Route</div>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={handleKey}
              placeholder="Route name"
              style={inputStyle}
            />
            <input
              value={grade}
              onChange={e => setGrade(e.target.value)}
              onKeyDown={handleKey}
              placeholder="Grade (e.g. V4)"
              style={{ ...inputStyle, marginTop: 6 }}
            />
            <button onClick={handleCreate} disabled={!canCreate} style={createBtn(!canCreate)}>
              {creating ? 'Creating…' : 'Create Route'}
            </button>

            {/* User row */}
            <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 10, color: '#4b5563', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 110 }}>
                {user.email}
              </span>
              <button onClick={onLogout} style={logoutBtn}>Sign out</button>
            </div>
          </>
        )
      )}
    </div>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────

const panelStyle: React.CSSProperties = {
  position: 'absolute',
  top: 16,
  left: 16,
  width: 192,
  background: 'rgba(13, 13, 20, 0.90)',
  border: '1px solid rgba(255,255,255,0.07)',
  borderRadius: 10,
  padding: '14px 14px',
  backdropFilter: 'blur(10px)',
  fontFamily: "'Menlo', 'Consolas', monospace",
  fontSize: 12,
  color: '#e5e7eb',
  userSelect: 'none',
};

const labelStyle: React.CSSProperties = {
  fontSize: 10,
  color: '#4b5563',
  textTransform: 'uppercase',
  letterSpacing: '0.12em',
  marginBottom: 6,
};

function modeBtn(active: boolean): React.CSSProperties {
  return {
    flex: 1,
    padding: '5px 0',
    borderRadius: 6,
    border: 'none',
    cursor: 'pointer',
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '0.06em',
    fontFamily: 'inherit',
    background: active ? '#f97316' : 'rgba(255,255,255,0.06)',
    color: active ? '#fff' : '#6b7280',
    transition: 'background 0.15s, color 0.15s',
  };
}

function typeBtn(active: boolean, color: string): React.CSSProperties {
  return {
    padding: '7px 0',
    borderRadius: 6,
    border: `1px solid ${active ? color : 'rgba(255,255,255,0.08)'}`,
    cursor: 'pointer',
    fontSize: 11,
    fontWeight: active ? 700 : 400,
    fontFamily: 'inherit',
    background: active ? `${color}22` : 'rgba(255,255,255,0.03)',
    color: active ? color : '#6b7280',
    transition: 'all 0.15s',
  };
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '6px 8px',
  borderRadius: 6,
  border: '1px solid rgba(255,255,255,0.10)',
  background: 'rgba(255,255,255,0.04)',
  color: '#e5e7eb',
  fontSize: 12,
  fontFamily: "'Menlo', 'Consolas', monospace",
  outline: 'none',
  boxSizing: 'border-box',
};

function createBtn(disabled: boolean): React.CSSProperties {
  return {
    width: '100%',
    marginTop: 10,
    padding: '7px 0',
    borderRadius: 6,
    border: 'none',
    cursor: disabled ? 'not-allowed' : 'pointer',
    fontSize: 12,
    fontWeight: 700,
    fontFamily: 'inherit',
    background: disabled ? 'rgba(255,255,255,0.06)' : '#f97316',
    color: disabled ? '#4b5563' : '#fff',
    transition: 'background 0.15s',
  };
}

const clearBtn: React.CSSProperties = {
  width: '100%',
  padding: '6px 0',
  borderRadius: 6,
  border: '1px solid rgba(255,255,255,0.10)',
  cursor: 'pointer',
  fontSize: 11,
  fontFamily: 'inherit',
  background: 'rgba(255,255,255,0.04)',
  color: '#6b7280',
  transition: 'background 0.15s',
};

const signInLink: React.CSSProperties = {
  display: 'inline-block',
  padding: '6px 14px',
  borderRadius: 6,
  background: '#f97316',
  color: '#fff',
  fontSize: 11,
  fontWeight: 700,
  fontFamily: "'Menlo', 'Consolas', monospace",
  textDecoration: 'none',
};

const logoutBtn: React.CSSProperties = {
  padding: '3px 8px',
  borderRadius: 4,
  border: '1px solid rgba(255,255,255,0.08)',
  background: 'transparent',
  color: '#4b5563',
  fontSize: 10,
  fontFamily: 'inherit',
  cursor: 'pointer',
};
