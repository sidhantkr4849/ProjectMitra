import type { Express, CookieOptions } from 'express';
import { rateLimit, type Options as RateLimitOptions } from 'express-rate-limit';
import type { AppRole } from './models.ts';

export const governmentProjectWriteRoles: AppRole[] = ['GOVERNMENT_ADMIN', 'GOVERNMENT_OFFICER'];

export function normalizeOrigin(value: string) {
  const url = new URL(value.trim());
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Origin must be an HTTP(S) origin without credentials, a path, a query, or a fragment.');
  }
  return url.origin;
}

export function canCreateOrEditProjects(role: AppRole) {
  return governmentProjectWriteRoles.includes(role);
}

export function canLoginAccount(user: { isActive: boolean; demonstration?: boolean }, nodeEnv: string | undefined, productionDemoLoginEnabled = false) {
  return user.isActive && !(nodeEnv === 'production' && user.demonstration === true && !productionDemoLoginEnabled);
}

export function isReadOnlyDemoRequest(demonstration: boolean | undefined, method: string, nodeEnv: string | undefined, path?: string) {
  const upperMethod = method.toUpperCase();
  const safeSessionRefresh = upperMethod === 'POST' && path === '/auth/refresh';
  return nodeEnv === 'production' && demonstration === true && !['GET', 'HEAD', 'OPTIONS'].includes(upperMethod) && !safeSessionRefresh;
}

export function canReadPublicMedia(input: { projectIsPublic: boolean; mediaIsPublicApproved: boolean; verificationStatus: string }) {
  return input.projectIsPublic && input.mediaIsPublicApproved && input.verificationStatus === 'VERIFIED';
}

export function canReadMedia(input: {
  projectIsPublic: boolean;
  mediaIsPublicApproved: boolean;
  verificationStatus: string;
  userCanAccessProject: boolean;
}) {
  return input.userCanAccessProject || canReadPublicMedia(input);
}

export function sessionCookieOptions(env: NodeJS.ProcessEnv = process.env): CookieOptions {
  const domain = env.COOKIE_DOMAIN?.trim();
  if (domain && (!/^\.?[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(domain) || domain.includes('..') || domain.replace(/^\./, '').split('.').length < 2)) {
    throw new Error('COOKIE_DOMAIN must be a hostname, optionally starting with a dot.');
  }
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    ...(domain ? { domain } : {})
  };
}

export function cookieDomainCoversOrigin(cookieDomain: string | undefined, originValue: string | undefined) {
  const domain = cookieDomain?.trim().replace(/^\./, '').toLowerCase();
  originValue = originValue?.trim();
  if (!domain || !originValue) return true;
  const hostname = new URL(originValue).hostname.toLowerCase();
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function cookieDomainCoversFrontend(env: NodeJS.ProcessEnv = process.env) {
  return cookieDomainCoversOrigin(env.COOKIE_DOMAIN, env.WEB_ORIGIN);
}

export function allowsUnsafeRequestOrigin(method: string, requestOrigin: string | undefined, allowedOrigin: string) {
  const unsafe = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase());
  return !unsafe || !requestOrigin || requestOrigin === allowedOrigin;
}

export function resolveTrustedProxyHops(env: NodeJS.ProcessEnv = process.env): number | false {
  if (env.NODE_ENV !== 'production') return false;
  const raw = env.TRUST_PROXY_HOPS ?? '1';
  const hops = Number(raw);
  if (!Number.isInteger(hops) || hops < 1 || hops > 5) {
    throw new Error('TRUST_PROXY_HOPS must be an integer from 1 to 5 in production.');
  }
  return hops;
}

export function configureProxyTrust(app: Express, env: NodeJS.ProcessEnv = process.env) {
  app.set('trust proxy', resolveTrustedProxyHops(env));
}

type LimiterOptions = Pick<RateLimitOptions, 'windowMs' | 'limit'>;
function limiter(options: LimiterOptions) {
  return rateLimit({
    ...options,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler(_req, res) {
      res.status(429).json({ data: null, error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again later.' } });
    }
  });
}

export function createGlobalApiRateLimiter(options: LimiterOptions = { windowMs: 15 * 60 * 1000, limit: 300 }) {
  return limiter(options);
}

export function createLoginRateLimiter(options: LimiterOptions = { windowMs: 15 * 60 * 1000, limit: 10 }) {
  return limiter(options);
}

export function databaseHealth(readyState: number) {
  const connected = readyState === 1;
  return {
    statusCode: connected ? 200 : 503,
    body: {
      data: { status: connected ? 'ok' : 'unavailable', database: connected ? 'connected' : 'disconnected', time: new Date().toISOString() },
      error: connected ? null : { code: 'DATABASE_UNAVAILABLE', message: 'Database connection is unavailable.' }
    }
  };
}
