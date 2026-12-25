import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {
  allowsUnsafeRequestOrigin, canCreateOrEditProjects, canLoginAccount, canReadMedia, canReadPublicMedia,
  configureProxyTrust, cookieDomainCoversFrontend, cookieDomainCoversOrigin, createLoginRateLimiter, databaseHealth, resolveTrustedProxyHops,
  sessionCookieOptions, normalizeOrigin, isReadOnlyDemoRequest
} from '../productionSecurity.ts';

test('origin settings normalize a trailing slash and reject paths', () => {
  assert.equal(normalizeOrigin('https://project-mitra-beige.vercel.app/'), 'https://project-mitra-beige.vercel.app');
  assert.throws(() => normalizeOrigin('https://example.com/app'), /without credentials/);
});

test('production demo accounts require the explicit flag and remain read-only', () => {
  const demo = { isActive: true, demonstration: true };
  assert.equal(canLoginAccount(demo, 'production'), false);
  assert.equal(canLoginAccount(demo, 'production', true), true);
  assert.equal(canLoginAccount(demo, 'development'), true);
  assert.equal(isReadOnlyDemoRequest(true, 'GET', 'production'), false);
  assert.equal(isReadOnlyDemoRequest(true, 'POST', 'production'), true);
  assert.equal(isReadOnlyDemoRequest(true, 'POST', 'production', '/auth/refresh'), false);
  assert.equal(isReadOnlyDemoRequest(true, 'PATCH', 'production'), true);
  assert.equal(isReadOnlyDemoRequest(true, 'POST', 'development'), false);
  assert.equal(isReadOnlyDemoRequest(false, 'POST', 'production'), false);
});

test('production demo users are rejected while development demos remain available', () => {
  assert.equal(canLoginAccount({ isActive: true, demonstration: true }, 'production'), false);
  assert.equal(canLoginAccount({ isActive: true, demonstration: false }, 'production'), true);
  assert.equal(canLoginAccount({ isActive: true, demonstration: true }, 'development'), true);
  assert.equal(canLoginAccount({ isActive: false, demonstration: false }, 'development'), false);
});

test('project mutations remain limited to government administrators and officers', () => {
  assert.equal(canCreateOrEditProjects('GOVERNMENT_ADMIN'), true);
  assert.equal(canCreateOrEditProjects('GOVERNMENT_OFFICER'), true);
  assert.equal(canCreateOrEditProjects('GOVERNMENT_EMPLOYEE'), false);
  assert.equal(canCreateOrEditProjects('FIELD_ENGINEER'), false);
  assert.equal(canCreateOrEditProjects('CONTRACTOR'), false);
  assert.equal(canCreateOrEditProjects('CITIZEN'), false);
});

test('public evidence requires a public project, approval, and verification', () => {
  assert.equal(canReadPublicMedia({ projectIsPublic: true, mediaIsPublicApproved: true, verificationStatus: 'VERIFIED' }), true);
  assert.equal(canReadPublicMedia({ projectIsPublic: true, mediaIsPublicApproved: true, verificationStatus: 'PENDING_REVIEW' }), false);
  assert.equal(canReadPublicMedia({ projectIsPublic: false, mediaIsPublicApproved: true, verificationStatus: 'VERIFIED' }), false);
  assert.equal(canReadMedia({ projectIsPublic: true, mediaIsPublicApproved: false, verificationStatus: 'UNVERIFIED', userCanAccessProject: false }), false);
  assert.equal(canReadMedia({ projectIsPublic: false, mediaIsPublicApproved: false, verificationStatus: 'UNVERIFIED', userCanAccessProject: true }), true);
});

test('health reports 200 only for an established MongoDB connection', () => {
  assert.equal(databaseHealth(1).statusCode, 200);
  assert.equal(databaseHealth(1).body.data.database, 'connected');
  for (const readyState of [0, 2, 3]) {
    assert.equal(databaseHealth(readyState).statusCode, 503);
    assert.equal(databaseHealth(readyState).body.data.database, 'disconnected');
  }
});

test('session cookie options are shared, secure in production, and support a parent domain', () => {
  assert.deepEqual(sessionCookieOptions({ NODE_ENV: 'production' }), { httpOnly: true, secure: true, sameSite: 'lax', path: '/' });
  const production = sessionCookieOptions({ NODE_ENV: 'production', COOKIE_DOMAIN: '.example.com' });
  assert.deepEqual(production, { httpOnly: true, secure: true, sameSite: 'lax', path: '/', domain: '.example.com' });
  assert.equal(sessionCookieOptions({ NODE_ENV: 'development' }).secure, false);
  assert.throws(() => sessionCookieOptions({ NODE_ENV: 'production', COOKIE_DOMAIN: 'https://example.com/path' }), /COOKIE_DOMAIN/);
  assert.throws(() => sessionCookieOptions({ NODE_ENV: 'production', COOKIE_DOMAIN: '.com' }), /COOKIE_DOMAIN/);
});

test('cookie parent domain must cover the frontend and unsafe requests must match the configured origin', () => {
  assert.equal(cookieDomainCoversFrontend({ COOKIE_DOMAIN: '.example.com', WEB_ORIGIN: 'https://app.example.com' }), true);
  assert.equal(cookieDomainCoversFrontend({ COOKIE_DOMAIN: '.other.example', WEB_ORIGIN: 'https://app.example.com' }), false);
  assert.equal(cookieDomainCoversOrigin('.example.com', 'https://api.example.com'), true);
  assert.equal(cookieDomainCoversOrigin('.app.example.com', 'https://api.example.com'), false);
  assert.equal(allowsUnsafeRequestOrigin('POST', 'https://app.example.com', 'https://app.example.com'), true);
  assert.equal(allowsUnsafeRequestOrigin('POST', 'https://evil.example.com', 'https://app.example.com'), false);
  assert.equal(allowsUnsafeRequestOrigin('GET', 'https://evil.example.com', 'https://app.example.com'), true);
  assert.equal(allowsUnsafeRequestOrigin('POST', undefined, 'https://app.example.com'), true);
});

test('Render proxy trust is limited to configured hops and disabled outside production', () => {
  assert.equal(resolveTrustedProxyHops({ NODE_ENV: 'production' }), 1);
  assert.equal(resolveTrustedProxyHops({ NODE_ENV: 'production', TRUST_PROXY_HOPS: '2' }), 2);
  assert.equal(resolveTrustedProxyHops({ NODE_ENV: 'test', TRUST_PROXY_HOPS: '2' }), false);
  assert.throws(() => resolveTrustedProxyHops({ NODE_ENV: 'production', TRUST_PROXY_HOPS: 'true' }), /TRUST_PROXY_HOPS/);
});

test('login rate limiting uses the client IP forwarded through one trusted proxy', async () => {
  const app = express();
  configureProxyTrust(app, { NODE_ENV: 'production', TRUST_PROXY_HOPS: '1' });
  app.post('/login', createLoginRateLimiter({ windowMs: 60_000, limit: 2 }), (_req, res) => res.sendStatus(204));
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}/login`;
  try {
    const request = (ip: string) => fetch(url, { method: 'POST', headers: { 'x-forwarded-for': ip } });
    assert.equal((await request('198.51.100.10')).status, 204);
    assert.equal((await request('198.51.100.10')).status, 204);
    assert.equal((await request('198.51.100.10')).status, 429);
    assert.equal((await request('198.51.100.11')).status, 204);
  } finally {
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  }
});
