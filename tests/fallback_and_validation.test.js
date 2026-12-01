const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const fallbackStore = require('../utils/fallbackStore');
const { validateBookPayload, validateAuthorPayload, validateId } = require('../middleware/catalogValidation');
const catalogAdminMiddleware = require('../middleware/catalogAdmin');
const { canSafelyFallbackWrite } = require('../utils/databaseErrors');

function runMiddleware(middleware, body, params = {}, user) {
    const req = { body, params, user };
    const res = {
        statusCode: 200,
        response: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(value) {
            this.response = value;
            return this;
        }
    };
    let continued = false;
    middleware(req, res, () => { continued = true; });
    return { req, res, continued };
}

test('fallback user store atomically writes and reads only its configured file', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'literaverse-fallback-'));
    const usersFile = path.join(directory, 'users.json');
    const store = fallbackStore.createFallbackStore({ usersFile });

    try {
        store.writeUsers([{ id: 'reader-1', nome: 'Leitor' }]);
        assert.deepEqual(store.readUsers(), [{ id: 'reader-1', nome: 'Leitor' }]);
        assert.equal(fs.existsSync(`${usersFile}.${process.pid}.tmp`), false);
    } finally {
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

test('book validation accepts valid create payload and rejects invalid author IDs', () => {
    const valid = runMiddleware(validateBookPayload(false), {
        id: 501,
        titulo: '  Livro  ',
        authorIds: [1, 2]
    });
    assert.equal(valid.continued, true);
    assert.equal(valid.req.body.titulo, 'Livro');

    const invalid = runMiddleware(validateBookPayload(false), {
        id: 501,
        titulo: 'Livro',
        authorIds: ['not-an-id']
    });
    assert.equal(invalid.res.statusCode, 400);
});

test('author validation rejects birth year later than death year and invalid IDs', () => {
    const invalidAuthor = runMiddleware(validateAuthorPayload(false), {
        nome: 'Autora',
        anoNascimento: 2000,
        anoFalecimento: 1990
    });
    assert.equal(invalidAuthor.res.statusCode, 400);

    const invalidId = runMiddleware(validateId, undefined, { id: '0' });
    assert.equal(invalidId.res.statusCode, 400);
});

test('catalog writes require a configured administrator ID', () => {
    const previousIds = process.env.CATALOG_ADMIN_IDS;
    process.env.CATALOG_ADMIN_IDS = 'admin-1, admin-2';

    try {
        const allowed = runMiddleware(catalogAdminMiddleware, undefined, {}, { id: 'admin-2' });
        assert.equal(allowed.continued, true);

        const denied = runMiddleware(catalogAdminMiddleware, undefined, {}, { id: 'reader-1' });
        assert.equal(denied.continued, false);
        assert.equal(denied.res.statusCode, 403);
    } finally {
        if (previousIds === undefined) delete process.env.CATALOG_ADMIN_IDS;
        else process.env.CATALOG_ADMIN_IDS = previousIds;
    }
});

test('write fallback is limited to known-unavailable SQL transactions with rollback certainty', () => {
    assert.equal(canSafelyFallbackWrite({ code: 'ESOCKET', transactionPhase: 'connect' }), true);
    assert.equal(canSafelyFallbackWrite({
        code: 'ECONNRESET',
        transactionPhase: 'work',
        rollbackSucceeded: true
    }), true);
    assert.equal(canSafelyFallbackWrite({
        code: 'ETIMEDOUT',
        transactionPhase: 'commit',
        rollbackSucceeded: true
    }), false);
    assert.equal(canSafelyFallbackWrite({ code: 'EREQUEST', transactionPhase: 'work' }), false);
});
