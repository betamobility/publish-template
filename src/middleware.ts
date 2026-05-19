import { defineMiddleware } from 'astro:middleware';
import { createHmac, timingSafeEqual } from 'node:crypto';

const PUBLIC_PATHS = ['/login', '/api/'];
const STATIC_EXTENSIONS = ['.css', '.js', '.woff', '.woff2', '.ttf', '.png', '.jpg', '.svg', '.ico'];

const COOKIE_NAME = 'publish_auth';
const SECRET = import.meta.env.COOKIE_SIGNING_SECRET || 'dev-secret-change-me';

interface AuthPayload {
  name: string;
  role: 'client' | 'partner';
}

function sign(payload: AuthPayload): string {
  const data = JSON.stringify(payload);
  const encoded = Buffer.from(data).toString('base64url');
  const sig = createHmac('sha256', SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verify(token: string): AuthPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  const expectedSig = createHmac('sha256', SECRET).update(encoded).digest('base64url');

  try {
    if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
      return null;
    }
  } catch {
    return null;
  }

  try {
    const data = JSON.parse(Buffer.from(encoded, 'base64url').toString());
    if (!data.name || !data.role) return null;
    return data as AuthPayload;
  } catch {
    return null;
  }
}

export { sign, verify, COOKIE_NAME };

export const onRequest = defineMiddleware(async ({ request, cookies, redirect, url }, next) => {
  const path = url.pathname;

  if (STATIC_EXTENSIONS.some(ext => path.endsWith(ext))) {
    return next();
  }

  if (PUBLIC_PATHS.some(p => path.startsWith(p))) {
    return next();
  }

  const token = cookies.get(COOKIE_NAME)?.value;
  if (!token) {
    return redirect('/login');
  }

  const payload = verify(token);
  if (!payload) {
    cookies.delete(COOKIE_NAME, { path: '/' });
    return redirect('/login');
  }

  // Attach auth info to locals for downstream use
  (request as any).__auth = payload;

  return next();
});
