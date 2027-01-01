import { NextResponse, type NextRequest } from 'next/server';
import { jwtVerify } from 'jose';

const PUBLIC = ['/login', '/setup', '/api/health', '/manifest.webmanifest'];

function key() {
  // On Vercel there is no start script, so fall back to a secret derived from the (private) database URL.
  const s = process.env.AUTH_SECRET || (process.env.MONGODB_URI ? 'bp-derived:' + process.env.MONGODB_URI : process.env.NODE_ENV !== 'production' ? 'dev-only-secret-change-me-32-chars-min!!' : '');
  return s ? new TextEncoder().encode(s) : null;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC.some((p) => pathname === p || pathname.startsWith(p + '/'))) return NextResponse.next();

  const token = req.cookies.get('bp_session')?.value;
  const k = key();
  if (token && k) {
    try {
      const { payload } = await jwtVerify(token, k);
      // Site supervisors only get the phone attendance page.
      if (payload.role === 'supervisor' && !(pathname === '/attendance' || pathname.startsWith('/attendance/'))) {
        const u = req.nextUrl.clone();
        u.pathname = '/attendance';
        u.search = '';
        return NextResponse.redirect(u);
      }
      return NextResponse.next();
    } catch {
      /* fall through to redirect */
    }
  }
  const url = req.nextUrl.clone();
  url.pathname = '/login';
  url.search = '';
  const res = NextResponse.redirect(url);
  if (token) res.cookies.delete('bp_session');
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|svg|ico|webp)$).*)'],
};