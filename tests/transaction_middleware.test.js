const test = require('node:test');
const assert = require('node:assert/strict');
const { createTransactionMiddleware } = require('../middleware/transaction');

function createHarness() {
    const calls = [];
    const sql = {
        ISOLATION_LEVEL: { SERIALIZABLE: 'serializable' },
        Transaction: class {
            constructor(pool) {
                calls.push(['create', pool]);
            }

            async begin(isolationLevel) {
                calls.push(['begin', isolationLevel]);
            }

            async commit() {
                calls.push(['commit']);
            }

            async rollback() {
                calls.push(['rollback']);
            }
        }
    };
    const middleware = createTransactionMiddleware({
        sql,
        getPool: async () => 'pool'
    });
    const req = {};
    middleware(req, {}, () => calls.push(['next']));

    return { calls, req };
}

test('middleware commits successful work at serializable isolation', async () => {
    const { calls, req } = createHarness();
    const result = await req.withTransaction(async (transaction) => {
        assert.ok(transaction);
        return 'done';
    });

    assert.equal(result, 'done');
    assert.deepEqual(calls.map(([name]) => name), ['next', 'create', 'begin', 'commit']);
    assert.equal(calls[2][1], 'serializable');
});

test('middleware rolls back failed work and preserves its error', async () => {
    const { calls, req } = createHarness();
    const failure = new Error('transaction failed');

    await assert.rejects(req.withTransaction(async () => {
        throw failure;
    }), failure);

    assert.deepEqual(calls.map(([name]) => name), ['next', 'create', 'begin', 'rollback']);
    assert.equal(failure.transactionPhase, 'work');
    assert.equal(failure.rollbackSucceeded, true);
});

test('middleware rejects work that is not a function', async () => {
    const { calls, req } = createHarness();

    await assert.rejects(req.withTransaction(null), TypeError);
    assert.deepEqual(calls.map(([name]) => name), ['next']);
});
