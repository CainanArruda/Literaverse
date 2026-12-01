const test = require('node:test');
const assert = require('node:assert/strict');
const { createSQLServerConfig } = require('../database/connections');

const baseEnv = {
    DB_USER: 'test_user',
    DB_PASSWORD: 'test_password',
    DB_DATABASE: 'Literaverse'
};

test('TCP port mode strips an instance suffix and does not pass instanceName', () => {
    const config = createSQLServerConfig({
        ...baseEnv,
        DB_SERVER: 'DESKTOP-TEST\\SQLEXPRESS',
        DB_PORT: '1544',
        DB_INSTANCE: 'SQLEXPRESS'
    });

    assert.equal(config.server, 'DESKTOP-TEST');
    assert.equal(config.port, 1544);
    assert.equal(config.options.instanceName, undefined);
});

test('named instance mode omits the TCP port', () => {
    const config = createSQLServerConfig({
        ...baseEnv,
        DB_SERVER: 'DESKTOP-TEST',
        DB_INSTANCE: 'SQLEXPRESS'
    });

    assert.equal(config.server, 'DESKTOP-TEST');
    assert.equal(config.port, undefined);
    assert.equal(config.options.instanceName, 'SQLEXPRESS');
});

test('invalid SQL Server port is rejected before connecting', () => {
    assert.throws(() => createSQLServerConfig({
        ...baseEnv,
        DB_SERVER: 'localhost',
        DB_PORT: '1433abc'
    }), /DB_PORT/);
});

test('conflicting server and instance names are rejected', () => {
    assert.throws(() => createSQLServerConfig({
        ...baseEnv,
        DB_SERVER: 'DESKTOP-TEST\\SQLEXPRESS',
        DB_INSTANCE: 'MSSQLSERVER'
    }), /não corresponde/);
});

