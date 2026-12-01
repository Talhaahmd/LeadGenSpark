// Run: node --test tests/
// The .js files are ES modules without a package.json, so load them as data URLs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const load = file => import('data:text/javascript;base64,' +
  readFileSync(new URL(`../js/auth/${file}`, import.meta.url)).toString('base64'));
const v = await load('validation.js');
const { createAuthService } = await load('auth-service.js');

const creds = { name: ' Sam ', email: ' sam@company.com ', password: 'abcd1234' };
const throwing = code => async () => { throw Object.assign(new Error('raw backend detail'), { code }); };

test('email validation', () => {
  for (const ok of ['you@company.com', 'a.b+c@mail.co.uk', '  padded@company.io  ']) assert.equal(v.validateEmail(ok), '', ok);
  for (const bad of ['', 'plain', 'a@b', 'a@@b.com', 'a b@c.com', 'a@b..com', 'a@.com', 'a@b.c']) assert.notEqual(v.validateEmail(bad), '', bad);
});

test('password rules, confirmation, name and terms', () => {
  assert.notEqual(v.validateNewPassword('abc123'), '');
  assert.notEqual(v.validateNewPassword('abcdefgh'), '');
  assert.notEqual(v.validateNewPassword('12345678'), '');
  assert.equal(v.validateNewPassword('abcd1234'), '');
  assert.equal(v.validateCurrentPassword('x'), '', 'login has no minimum');
  assert.notEqual(v.validateConfirm('abcd1235', 'abcd1234'), '');
  assert.equal(v.validateConfirm('abcd1234', 'abcd1234'), '');
  assert.notEqual(v.validateName('   '), '');
  assert.notEqual(v.validateTerms(false), '');
});

test('password strength', () => {
  assert.deepEqual(['', 'abc', 'abcdefgh', 'abcd1234', 'Abcd1234!xyz'].map(p => v.passwordStrength(p).score), [0, 1, 2, 3, 4]);
});

test('with no provider, nothing ever succeeds', async () => {
  const auth = createAuthService(null);
  for (const result of [await auth.signIn(creds), await auth.signUp(creds), await auth.requestPasswordReset(creds), await auth.signInWithGoogle()]) {
    assert.equal(result.status, 'not_configured');
    assert.equal(result.session, undefined);
  }
  assert.equal((await auth.signInWithGoogle()).message, 'Google sign-in will be available soon.');
  assert.equal(await auth.getSession(), null);
});

test('provider results are passed through, input is trimmed but passwords are not', async () => {
  let seen;
  const auth = createAuthService({
    signIn: async payload => { seen = payload; return { session: { id: 1 } }; },
    signUp: async () => ({ needsEmailConfirmation: true }),
    signInWithGoogle: async () => ({ redirected: true }),
    requestPasswordReset: async () => {}
  });
  assert.equal((await auth.signIn({ email: ' a@b.com ', password: ' pw ' })).status, 'success');
  assert.deepEqual(seen, { email: 'a@b.com', password: ' pw ' });
  assert.equal((await auth.signUp(creds)).status, 'confirm_email');
  assert.equal((await auth.signInWithGoogle()).status, 'redirect');
  assert.equal((await auth.requestPasswordReset(creds)).status, 'success');
});

test('an empty provider response is not a sign-in', async () => {
  const auth = createAuthService({ signIn: async () => undefined, signUp: async () => ({}) });
  assert.equal((await auth.signIn(creds)).status, 'error');
  assert.equal((await auth.signUp(creds)).status, 'error');
});

test('errors are mapped and raw messages are hidden', async () => {
  const run = code => createAuthService({ signIn: throwing(code) }).signIn(creds);
  assert.equal((await run('INVALID_CREDENTIALS')).code, 'INVALID_CREDENTIALS');
  assert.equal((await run('SOMETHING_ELSE')).code, 'UNKNOWN');
  assert.equal((await run('toString')).code, 'UNKNOWN');
  assert.doesNotMatch((await run('SOMETHING_ELSE')).message, /raw backend/);
  const offline = createAuthService({ signIn: async () => { throw new TypeError('fetch failed'); } });
  assert.equal((await offline.signIn(creds)).code, 'NETWORK');
});

test('account existence is not revealed', async () => {
  const auth = createAuthService({ requestPasswordReset: throwing('USER_NOT_FOUND'), signIn: throwing('USER_NOT_FOUND') });
  assert.deepEqual(await auth.requestPasswordReset(creds), { status: 'success' });
  assert.equal((await auth.signIn(creds)).code, 'INVALID_CREDENTIALS');
});
