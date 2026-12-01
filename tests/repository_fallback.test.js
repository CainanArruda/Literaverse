const test = require('node:test');
const assert = require('node:assert/strict');

const dbModulePath = require.resolve('../utils/db');
const previousDbModule = require.cache[dbModulePath];
require.cache[dbModulePath] = {
    id: dbModulePath,
    filename: dbModulePath,
    loaded: true,
    exports: {
        sql: {
            Int: 'Int',
            VarChar: () => 'VarChar',
            Date: 'Date',
            DateTime: 'DateTime',
            MAX: 'MAX'
        },
        getPool: async () => {
            const error = new Error('test database unavailable');
            error.code = 'ESOCKET';
            throw error;
        }
    }
};

const bookRepository = require('../repositories/bookRepository');
const authorRepository = require('../repositories/authorRepository');
const userRepository = require('../repositories/userRepository');
const fallbackStore = require('../utils/fallbackStore');

test.after(() => {
    delete require.cache[require.resolve('../repositories/bookRepository')];
    delete require.cache[require.resolve('../repositories/authorRepository')];
    delete require.cache[require.resolve('../repositories/userRepository')];
    if (previousDbModule) {
        require.cache[dbModulePath] = previousDbModule;
    } else {
        delete require.cache[dbModulePath];
    }
});

test('book and author lists use their JSON fallback when SQL connection fails', async () => {
    const books = await bookRepository.findPage(0, 2);
    const authors = await authorRepository.findPage(0, 2);

    assert.equal(books.source, 'fallback');
    assert.equal(books.total, fallbackStore.readBooks().length);
    assert.equal(books.items.length, 2);
    assert.equal(authors.source, 'fallback');
    assert.ok(authors.total > 0);
});

test('public user list and identifier lookup use users.json without exposing passwords publicly', async () => {
    const users = await userRepository.findAllPublic(0, 2);
    const fallbackUser = fallbackStore.readUsers()[0];
    const found = await userRepository.findByIdentifier(fallbackUser.email);

    assert.equal(users.source, 'fallback');
    assert.equal(users.items.length, 2);
    assert.equal(Object.prototype.hasOwnProperty.call(users.items[0], 'senha'), false);
    assert.equal(found.id, fallbackUser.id);
    assert.equal(found._fallback, true);
});
