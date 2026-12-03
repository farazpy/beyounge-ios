// Exercise username resolution with fake accounts and a stubbed Firebase response.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../backend/src/server.js'), 'utf8');
const start = source.indexOf("app.post('/v1/auth/resolve-username'");
const end = source.indexOf('// Get authenticated user profile', start);
assert.ok(start >= 0 && end > start);
async function run({ rows = [{ email: 'test@example.invalid' }], valid = false, missingKey = false } = {}) {
  let handler; let calls = 0;
  const pool = { async execute(_sql, args) { assert.deepEqual(Array.from(args), ['testuser', '']); return [rows]; } };
  vm.runInNewContext(source.slice(start, end), {
    app: { post(_route, _limit, fn) { handler = fn; } }, usernameSignInLimit() {}, pool,
    process: { env: { FIREBASE_WEB_API_KEY: missingKey ? '' : 'test-key' } }, String, AbortSignal,
    fetch: async (_url, options) => { calls++; assert.equal(JSON.parse(options.body).password, 'test-password'); return { ok: valid, status: valid ? 200 : 400, json: async () => ({ error: { message: 'INVALID_LOGIN_CREDENTIALS' } }) }; },
  });
  const res = { code: 200, set() { return this; }, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
  await handler({ body: { username: ' TestUser ', password: 'test-password' } }, res);
  return { code: res.code, email: res.body.email, calls };
}
(async () => {
  assert.deepEqual(await run({ rows: [] }), { code: 401, email: undefined, calls: 0 });
  assert.deepEqual(await run(), { code: 401, email: undefined, calls: 1 });
  assert.deepEqual(await run({ valid: true }), { code: 200, email: 'test@example.invalid', calls: 1 });
  assert.deepEqual(await run({ missingKey: true }), { code: 503, email: undefined, calls: 0 });
  process.stdout.write('Username sign-in verification checks passed.\n');
})().catch((error) => { process.stderr.write(`${error.stack}\n`); process.exitCode = 1; });
