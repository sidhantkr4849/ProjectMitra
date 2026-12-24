import test from 'node:test';
import assert from 'node:assert/strict';
import { developmentAccounts, hasDevelopmentCredentials, isDevelopmentRole, resolveDevelopmentAuthConfig } from '../devAuth.ts';

test('development auto-login only enables outside production when explicitly requested', () => {
  assert.equal(resolveDevelopmentAuthConfig('development', 'true', undefined).enabled, true);
  assert.equal(resolveDevelopmentAuthConfig(undefined, 'true', undefined).enabled, false);
  assert.equal(resolveDevelopmentAuthConfig('test', 'true', undefined).enabled, false);
  assert.equal(resolveDevelopmentAuthConfig('production', 'true', undefined).enabled, false);
  assert.equal(resolveDevelopmentAuthConfig('development', 'false', undefined).enabled, false);
});

test('development role config accepts only the four safe demo identities', () => {
  assert.equal(resolveDevelopmentAuthConfig('development', 'true', 'GOVERNMENT_EMPLOYEE').defaultRole, 'GOVERNMENT_EMPLOYEE');
  assert.equal(resolveDevelopmentAuthConfig('development', 'true', 'GOVERNMENT_OFFICER').defaultRole, 'GOVERNMENT_ADMIN');
  assert.equal(isDevelopmentRole('GOVERNMENT_ADMIN'), true);
  assert.equal(isDevelopmentRole('GOVERNMENT_EMPLOYEE'), true);
  assert.equal(isDevelopmentRole('CONTRACTOR'), true);
  assert.equal(isDevelopmentRole('CITIZEN'), true);
  assert.equal(isDevelopmentRole('GOVERNMENT_OFFICER'), false);
  assert.deepEqual(Object.values(developmentAccounts).map(account => [account.name, account.email, account.role]), [
    ['Demo Government Admin', 'admin@projectmitra.local', 'GOVERNMENT_ADMIN'],
    ['Demo Government Employee', 'employee@projectmitra.local', 'GOVERNMENT_EMPLOYEE'],
    ['Demo Contractor', 'contractor@projectmitra.local', 'CONTRACTOR'],
    ['Demo Citizen', 'citizen@projectmitra.local', 'CITIZEN']
  ]);
});

test('development demo login accepts arbitrary non-empty text but rejects blank credentials', () => {
  assert.equal(hasDevelopmentCredentials('not-an-email', 'anything'), true);
  assert.equal(hasDevelopmentCredentials('', 'anything'), false);
  assert.equal(hasDevelopmentCredentials('someone@example.test', ''), false);
});
