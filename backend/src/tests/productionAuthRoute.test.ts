import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import bcrypt from 'bcryptjs';
import { UserModel } from '../models.ts';

test('production login rejects demo users and issues/clears the same secure cookie for real staff', async () => {
  const saved = { NODE_ENV: process.env.NODE_ENV, JWT_SECRET: process.env.JWT_SECRET, WEB_ORIGIN: process.env.WEB_ORIGIN, COOKIE_DOMAIN: process.env.COOKIE_DOMAIN };
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'production-auth-test-secret-long-enough-for-hmac';
  process.env.WEB_ORIGIN = 'https://app.example.test';
  process.env.COOKIE_DOMAIN = '.example.test';

  const realHash = await bcrypt.hash('staff-test-passphrase', 4);
  const demo = { _id: '507f1f77bcf86cd799439021', name: 'Demo Officer', email: 'demo@example.test', organization: 'Demo', role: 'GOVERNMENT_OFFICER', isActive: true, demonstration: true, passwordHash: realHash };
  const staff = { _id: '507f1f77bcf86cd799439022', name: 'Verified Officer', email: 'officer@example.test', organization: 'Department', role: 'GOVERNMENT_OFFICER', isActive: true, demonstration: false, passwordHash: realHash };
  const originalFindOne = UserModel.findOne;
  const originalFindById = UserModel.findById;
  const queries: any[] = [];
  (UserModel as any).findOne = (query: any) => {
    queries.push(query);
    return { select: async () => {
      const account = query.email === demo.email ? demo : query.email === staff.email ? staff : null;
      if (account?.demonstration && query.demonstration?.$ne === true) return null;
      return account || null;
    } };
  };
  (UserModel as any).findById = (id: string) => Promise.resolve(id === staff._id ? staff : null);

  try {
    const { app } = await import('../server.ts');
    const server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, resolve));
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = `http://127.0.0.1:${address.port}`;
    const config = await fetch(`${base}/api/v1/auth/config`);
    assert.equal(config.status, 200);
    assert.deepEqual((await config.json()).data, { demoLoginEnabled: false, productionReadOnlyDemo: false });
    process.env.NODE_ENV = 'production';
    try {
      const denied = await fetch(`${base}/api/v1/auth/login`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: demo.email, password: 'staff-test-passphrase' })
      });
      assert.equal(denied.status, 401);
      assert.equal(queries[0].demonstration.$ne, true);

      const login = await fetch(`${base}/api/v1/auth/login`, {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: staff.email, password: 'staff-test-passphrase' })
      });
      assert.equal(login.status, 200);
      const cookie = login.headers.get('set-cookie') || '';
      assert.match(cookie, /projectmitra_session=/);
      assert.match(cookie, /Domain=\.example\.test/i);
      assert.match(cookie, /HttpOnly/i);
      assert.match(cookie, /Secure/i);
      assert.match(cookie, /SameSite=Lax/i);

      const profile = await fetch(`${base}/api/v1/auth/me`, { headers: { cookie: cookie.split(';')[0]! } });
      assert.equal(profile.status, 200);
      assert.equal((await profile.json()).data.email, staff.email);

      const logout = await fetch(`${base}/api/v1/auth/logout`, { method: 'POST', headers: { cookie: cookie.split(';')[0]! } });
      assert.equal(logout.status, 200);
      const cleared = logout.headers.get('set-cookie') || '';
      assert.match(cleared, /Domain=\.example\.test/i);
      assert.match(cleared, /HttpOnly/i);
      assert.match(cleared, /Secure/i);
      assert.match(cleared, /SameSite=Lax/i);
      assert.match(cleared, /Max-Age=0|Expires=/i);
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  } finally {
    (UserModel as any).findOne = originalFindOne;
    (UserModel as any).findById = originalFindById;
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  }
});
