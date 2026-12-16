import { NextRequest, NextResponse } from 'next/server';
import { isPreview } from '@/lib/preview';

export function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const isAdmin = path === '/admin' || path.startsWith('/admin/');
  // A Netlify permalink can run with live credentials before a deploy is
  // published. Keep the pages inspectable without accepting forms, redeeming
  // private Garage links or exposing the desk on that host.
  const reviewHost = process.env.NEXT_PUBLIC_SITE_MODE === 'production' &&
    process.env.NEXT_PUBLIC_SITE_URL === 'https://driveexotiq.com' &&
    !['driveexotiq.com', 'www.driveexotiq.com'].includes(request.nextUrl.hostname);
  const restricted = isAdmin || path.startsWith('/api/admin/') ||
    (path.startsWith('/api/') && !['GET', 'HEAD', 'OPTIONS'].includes(request.method));
  const response = (isPreview && isAdmin) || (reviewHost && restricted)
    ? new NextResponse('Not found', { status: 404, headers: { 'Cache-Control': 'private, no-store' } })
    : NextResponse.next();

  if (isPreview || reviewHost) response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

// Apply to documents, APIs, metadata, and assets in the isolated preview.
export const config = { matcher: '/:path*' };
