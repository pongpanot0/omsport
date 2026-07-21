import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

const publicPaths = ['/login', '/register'];
const protectedPrefixes = [
  '/dashboard',
  '/customers',
  '/products',
  '/categories',
  '/inventory',
  '/branches',
  '/orders',
  '/approvals',
  '/notifications',
  '/audit-log',
  '/assistant',
  '/settings',
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasRefresh = request.cookies.has('refresh_token');
  const isPublic = publicPaths.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
  const isProtected = protectedPrefixes.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  if (!hasRefresh && isProtected) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (hasRefresh && isPublic) {
    return NextResponse.redirect(new URL('/dashboard', request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/dashboard/:path*',
    '/customers/:path*',
    '/products/:path*',
    '/categories/:path*',
    '/inventory/:path*',
    '/branches/:path*',
    '/orders/:path*',
    '/approvals/:path*',
    '/notifications/:path*',
    '/audit-log/:path*',
    '/assistant/:path*',
    '/settings/:path*',
    '/login',
    '/register',
  ],
};
