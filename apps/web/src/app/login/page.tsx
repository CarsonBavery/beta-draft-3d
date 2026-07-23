'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { invalidateAuth } from '../hooks/useAuth';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail]       = useState('setter@verticalworld.com');
  const [password, setPassword] = useState('betadraft_dev');
  const [error, setError]       = useState('');
  const [loading, setLoading]   = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        setError('Invalid credentials.');
        return;
      }
      invalidateAuth();
      router.push('/');
    } catch {
      setError('Could not reach the API — is the Go server running on :8080?');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={containerStyle}>
      <div style={cardStyle}>
        <div style={{ fontSize: 20, fontWeight: 700, color: '#f97316', marginBottom: 4 }}>
          BetaDraft3D
        </div>
        <div style={{ color: '#6b7280', fontSize: 12, marginBottom: 24 }}>
          Route Setter Login
        </div>

        <form onSubmit={handleSubmit}>
          <label style={labelStyle}>Email</label>
          <input
            value={email}
            onChange={e => setEmail(e.target.value)}
            type="email"
            required
            style={inputStyle}
          />

          <label style={{ ...labelStyle, marginTop: 12 }}>Password</label>
          <input
            value={password}
            onChange={e => setPassword(e.target.value)}
            type="password"
            required
            style={inputStyle}
          />

          {error && (
            <div style={{ color: '#ef4444', fontSize: 12, marginTop: 8 }}>{error}</div>
          )}

          <button type="submit" disabled={loading} style={submitBtn(loading)}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div style={{ marginTop: 16, fontSize: 10, color: '#374151', textAlign: 'center' }}>
          Dev credentials pre-filled · View mode is always public
        </div>
      </div>
    </div>
  );
}

// ── Styles ──────────────────────────────────────────────────────────────────

const containerStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: '100vw',
  height: '100vh',
  background: '#0d0d14',
  fontFamily: "'Menlo', 'Consolas', monospace",
};

const cardStyle: React.CSSProperties = {
  width: 320,
  background: 'rgba(255,255,255,0.03)',
  border: '1px solid rgba(255,255,255,0.07)',
  borderRadius: 12,
  padding: 28,
  color: '#e5e7eb',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: 10,
  color: '#4b5563',
  textTransform: 'uppercase',
  letterSpacing: '0.12em',
  marginBottom: 5,
};

const inputStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  padding: '7px 10px',
  borderRadius: 6,
  border: '1px solid rgba(255,255,255,0.10)',
  background: 'rgba(255,255,255,0.04)',
  color: '#e5e7eb',
  fontSize: 12,
  fontFamily: 'inherit',
  outline: 'none',
  boxSizing: 'border-box',
};

function submitBtn(disabled: boolean): React.CSSProperties {
  return {
    display: 'block',
    width: '100%',
    marginTop: 18,
    padding: '9px 0',
    borderRadius: 6,
    border: 'none',
    cursor: disabled ? 'not-allowed' : 'pointer',
    fontSize: 13,
    fontWeight: 700,
    fontFamily: 'inherit',
    background: disabled ? 'rgba(255,255,255,0.06)' : '#f97316',
    color: disabled ? '#4b5563' : '#fff',
  };
}
