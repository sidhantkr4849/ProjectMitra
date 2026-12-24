import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import jwt from 'jsonwebtoken';
import { io as createSocketClient } from 'socket.io-client';
import { UserModel } from '../models.ts';

test('Socket.IO accepts an active account cookie and rejects missing or demo sessions in production', async () => {
  const priorNodeEnv = process.env.NODE_ENV;
  const priorJwtSecret = process.env.JWT_SECRET;
  process.env.NODE_ENV = 'test';
  process.env.JWT_SECRET = 'socket-auth-test-secret-long-enough-for-hmac';
  const { attachSocket } = await import('../server.ts');
  const model = UserModel as unknown as { findById: (id: string) => { select: (fields: string) => Promise<unknown> } };
  const originalFindById = model.findById;
  let demonstration = false;
  model.findById = id => ({ select: async () => ({ _id: id, isActive: true, demonstration }) });
  const server = createServer();
  const socketServer = attachSocket(server);
  await new Promise<void>(resolve => server.listen(0, resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}`;
  process.env.NODE_ENV = 'production';

  async function connect(cookie?: string) {
    const client = createSocketClient(url, {
      transports: ['websocket'],
      reconnection: false,
      timeout: 2_000,
      extraHeaders: { origin: 'http://localhost:5173', ...(cookie ? { cookie } : {}) }
    });
    const outcome = await new Promise<'connected' | 'rejected'>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Socket handshake timed out.')), 3_000);
      client.once('connect', () => { clearTimeout(timer); resolve('connected'); });
      client.once('connect_error', () => { clearTimeout(timer); resolve('rejected'); });
    });
    return { client, outcome };
  }

  try {
    const token = jwt.sign({ sub: 'active-user' }, process.env.JWT_SECRET, { expiresIn: '5m' });
    const authenticated = await connect(`projectmitra_session=${encodeURIComponent(token)}`);
    assert.equal(authenticated.outcome, 'connected');
    authenticated.client.disconnect();

    const anonymous = await connect();
    assert.equal(anonymous.outcome, 'rejected');
    anonymous.client.disconnect();

    demonstration = true;
    const demoToken = jwt.sign({ sub: 'demo-user' }, process.env.JWT_SECRET, { expiresIn: '5m' });
    const demo = await connect(`projectmitra_session=${encodeURIComponent(demoToken)}`);
    assert.equal(demo.outcome, 'rejected');
    demo.client.disconnect();
  } finally {
    model.findById = originalFindById;
    await new Promise<void>(resolve => socketServer.close(() => resolve()));
    if (priorNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = priorNodeEnv;
    if (priorJwtSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = priorJwtSecret;
  }
});
