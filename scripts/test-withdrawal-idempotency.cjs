// Simulate retries and rollbacks without connecting to the real wallet or sending payouts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const source = fs.readFileSync(path.join(__dirname, '../backend/src/server.js'), 'utf8');
const start = source.indexOf("app.post('/v1/coach-portal/withdraw'");
const end = source.indexOf('// Shop Catalog', start);
assert.ok(start >= 0 && end > start);

function createHarness({ balance = 100000, failWithdrawalInsert = false } = {}) {
  const state = { balance, requests: new Map(), withdrawals: [] };
  let handler;
  const pool = {
    async execute() { return [{ affectedRows: 1 }]; },
    async getConnection() {
      let snapshot;
      return {
        async beginTransaction() {
          snapshot = { balance: state.balance, requests: new Map([...state.requests].map(([k, v]) => [k, { ...v }])), withdrawals: [...state.withdrawals] };
        },
        async execute(sql, args) {
          if (sql.startsWith('INSERT INTO ios_withdrawal_idempotency')) {
            if (state.requests.has(args[0])) { const error = new Error('duplicate'); error.code = 'ER_DUP_ENTRY'; throw error; }
            state.requests.set(args[0], { amount_paise: args[2], withdrawal_id: null, status: 'PENDING', coach_id: args[1] });
            return [{ affectedRows: 1 }];
          }
          if (sql.startsWith('SELECT amount_paise, withdrawal_id')) {
            const row = state.requests.get(args[0]);
            return [row && row.coach_id === args[1] ? [{ ...row }] : []];
          }
          if (sql.startsWith('UPDATE payment_wallets')) {
            if (state.balance < args[0]) return [{ affectedRows: 0 }];
            state.balance -= args[0];
            return [{ affectedRows: 1 }];
          }
          if (sql.includes('INSERT INTO payment_withdrawals')) {
            if (failWithdrawalInsert) throw new Error('simulated write failure');
            state.withdrawals.push({ id: args[0], amount_paise: args[2] });
            return [{ affectedRows: 1 }];
          }
          if (sql.startsWith('UPDATE ios_withdrawal_idempotency')) {
            const row = state.requests.get(args[1]);
            if (!row || row.coach_id !== args[2]) return [{ affectedRows: 0 }];
            row.withdrawal_id = args[0]; row.status = 'REQUESTED';
            return [{ affectedRows: 1 }];
          }
          throw new Error('Unexpected SQL in isolated test');
        },
        async commit() {},
        async rollback() {
          if (snapshot) {
            state.balance = snapshot.balance;
            state.requests = snapshot.requests;
            state.withdrawals = snapshot.withdrawals;
          }
        },
        release() {},
      };
    },
  };
  vm.runInNewContext(source.slice(start, end), {
    app: { post(_route, _auth, fn) { handler = fn; } }, requireFirebaseAuth() {},
    resolveOrCreateUser: async () => ({ uid: 'test-coach' }),
    ensureWithdrawalIdempotencyTable: async () => {}, pool, crypto, Number, String, Math,
    Date: { now: () => 12345 },
  });
  return {
    state,
    async request(amountInr, requestId) {
      const res = { code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } };
      await handler({ body: { amountInr, requestId }, firebaseUser: {} }, res);
      return res;
    },
  };
}

(async () => {
  const h = createHarness();
  const first = await h.request('100.00', 'request-12345678');
  assert.equal(first.code, 201);
  assert.equal(h.state.balance, 90000);
  assert.equal(h.state.withdrawals.length, 1);

  const retry = await h.request('100.00', 'request-12345678');
  assert.equal(retry.code, 200);
  assert.equal(retry.body.id, first.body.id);
  assert.equal(h.state.balance, 90000);
  assert.equal(h.state.withdrawals.length, 1);

  const changedAmount = await h.request('200.00', 'request-12345678');
  assert.equal(changedAmount.code, 409);
  assert.equal(h.state.balance, 90000);

  const failed = createHarness({ failWithdrawalInsert: true });
  const failure = await failed.request('100.00', 'request-87654321');
  assert.equal(failure.code, 500);
  assert.equal(failed.state.balance, 100000);
  assert.equal(failed.state.requests.size, 0);
  assert.equal(failed.state.withdrawals.length, 0);
  process.stdout.write('Withdrawal idempotency and rollback tests passed; no payout was sent.\n');
})().catch((error) => { process.stderr.write(`${error.stack}\n`); process.exitCode = 1; });
