import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

// Matches auth.DevJWTSecret in the Go API. Production must set a real secret
// (the API refuses to start without one), so never fall back to it there:
// with no secret, protected pages simply redirect to /login.
const DEV_JWT_SECRET = 'betadraft_dev_secret_change_in_production_now!!';
const secret = process.env.BETADRAFT_JWT_SECRET
  ?? (process.env.NODE_ENV === 'production' ? undefined : DEV_JWT_SECRET);
const JWT_SECRET = secret ? new TextEncoder().encode(secret) : undefined;

export async function middleware(request: NextRequest) {
  const token = request.cookies.get('auth_token')?.value;
  if (!token || !JWT_SECRET) {
    return NextResponse.redirect(new URL('/login', request.url));
  }
  try {
    await jwtVerify(token, JWT_SECRET, { algorithms: ['HS256'] });
    return NextResponse.next();
  } catch {
    return NextResponse.redirect(new URL('/login', request.url));
  }
}

export const config = {
  // Only protect setter routes. Root (/) and /login are public.
  matcher: ['/set/:path*'],
};
