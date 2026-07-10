'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth, invalidateAuth } from '../hooks/useAuth';
import { NAV_H, COLORS, FONT } from '../theme';

// Pages that render their own full-screen layout with no nav.
const NO_NAV = new Set(['/login', '/register']);

export default function AppNav() {
  const pathname = usePathname();
  const router   = useRouter();
  const user     = useAuth();

  if (NO_NAV.has(pathname)) return null;

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    invalidateAuth();
    router.push('/');
  }

  return (
    <nav style={{
      height:          NAV_H,
      display:         'flex',
      alignItems:      'center',
      padding:         '0 24px',
      background:      'rgba(13,13,20,0.92)',
      borderBottom:    `1px solid ${COLORS.border}`,
      backdropFilter:  'blur(12px)',
      fontFamily:      FONT,
      flexShrink:      0,
      position:        'sticky',
      top:             0,
      zIndex:          100,
    }}>
      {/* Logo */}
      <Link
        href="/"
        style={{ fontSize: 15, fontWeight: 700, color: COLORS.orange, textDecoration: 'none', letterSpacing: '-0.01em' }}
      >
        BetaDraft3D
      </Link>

      {/* Nav links */}
      <div style={{ display: 'flex', gap: 24, marginLeft: 32, flex: 1 }}>
        <Link
          href="/routes"
          style={{
            fontSize: 12, textDecoration: 'none',
            color:      pathname.startsWith('/routes') ? COLORS.text : COLORS.muted,
            fontWeight: pathname.startsWith('/routes') ? 600 : 400,
          }}
        >
          Routes
        </Link>
      </div>

      {/* Auth pill */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        {user ? (
          <>
            <span style={{ fontSize: 11, color: COLORS.muted }}>{user.email}</span>
            <button
              onClick={handleLogout}
              style={{
                padding:    '4px 12px',
                borderRadius: 6,
                border:     `1px solid ${COLORS.border}`,
                background: 'transparent',
                color:      COLORS.dim,
                fontSize:   11,
                fontFamily: FONT,
                cursor:     'pointer',
              }}
            >
              Sign out
            </button>
          </>
        ) : (
          <Link
            href="/login"
            style={{
              padding:        '4px 12px',
              borderRadius:   6,
              border:         '1px solid rgba(249,115,22,0.4)',
              background:     'rgba(249,115,22,0.1)',
              color:          COLORS.orange,
              fontSize:       11,
              fontFamily:     FONT,
              textDecoration: 'none',
              fontWeight:     700,
            }}
          >
            Sign In
          </Link>
        )}
      </div>
    </nav>
  );
}
