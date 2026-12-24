import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

test('HTTP health endpoint reports connected and disconnected database states', async () => {
  const previousEnv = process.env.NODE_ENV;
  const previousState = mongoose.connection.readyState;
  process.env.NODE_ENV = 'test';
  const { app } = await import('../server.ts');
  const server = app.listen(0);
  await new Promise<void>(resolve => server.once('listening', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const url = `http://127.0.0.1:${address.port}/api/v1/health`;
  try {
    mongoose.connection.readyState = 0;
    const unavailable = await fetch(url);
    assert.equal(unavailable.status, 503);
    assert.equal((await unavailable.json()).data.database, 'disconnected');

    mongoose.connection.readyState = 1;
    const healthy = await fetch(url);
    assert.equal(healthy.status, 200);
    assert.equal((await healthy.json()).data.database, 'connected');
  } finally {
    mongoose.connection.readyState = previousState;
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    if (previousEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previousEnv;
  }
});
