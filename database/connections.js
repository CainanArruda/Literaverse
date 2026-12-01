const path = require('path');
const sql = require('mssql');

require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
 
function readBoolean(env, name, defaultValue) {
    const value = env[name];
    if (value === undefined || value.trim() === '') return defaultValue;

    if (value.trim().toLowerCase() === 'true') return true;
    if (value.trim().toLowerCase() === 'false') return false;
    throw new Error(`${name} deve ser definido como "true" ou "false".`);
}

function createSQLServerConfig(env = process.env) {
    if (!env.DB_USER || !env.DB_USER.trim()) {
        throw new Error('DB_USER não está definido no arquivo .env.');
    }
    if (!env.DB_PASSWORD || !env.DB_PASSWORD.trim()) {
        throw new Error('DB_PASSWORD não está definido no arquivo .env.');
    }

    let server = (env.DB_SERVER || 'localhost').trim();
    const configuredInstance = env.DB_INSTANCE && env.DB_INSTANCE.trim();
    const portValue = env.DB_PORT && env.DB_PORT.trim();
    let instanceFromServer = '';

    if (server.includes('\\')) {
        const match = server.match(/^([^\\]+)\\([^\\]+)$/);
        if (!match) {
            throw new Error('DB_SERVER inválido. Use apenas host ou host\\instância.');
        }
        server = match[1];
        instanceFromServer = match[2];
    }

    if (!server) {
        throw new Error('DB_SERVER não pode ser vazio.');
    }

    const options = {
        trustServerCertificate: readBoolean(env, 'DB_TRUST_SERVER_CERTIFICATE', true),
        trustedConnection: false,
        enableArithAbort: true,
        encrypt: readBoolean(env, 'DB_ENCRYPT', false)
    };
    const config = {
        user: env.DB_USER.trim(),
        password: env.DB_PASSWORD,
        server,
        database: (env.DB_DATABASE || 'Literaverse').trim(),
        options,
        pool: {
            max: 10,
            min: 0,
            idleTimeoutMillis: 30000
        }
    };

    if (portValue) {
        if (!/^\d+$/.test(portValue)) {
            throw new Error('DB_PORT deve ser um número inteiro entre 1 e 65535.');
        }

        const port = Number(portValue);
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
            throw new Error('DB_PORT deve ser um número inteiro entre 1 e 65535.');
        }

        if (configuredInstance || instanceFromServer) {
            console.warn('[SQL Server] DB_PORT foi escolhido; DB_INSTANCE e o sufixo de instância em DB_SERVER serão ignorados. Use DB_SERVER somente com o host.');
        }
        config.port = port;
    } else {
        if (configuredInstance && instanceFromServer &&
            configuredInstance.toLowerCase() !== instanceFromServer.toLowerCase()) {
            throw new Error('DB_INSTANCE não corresponde à instância informada em DB_SERVER.');
        }

        const instanceName = configuredInstance || instanceFromServer;
        if (instanceName) {
            options.instanceName = instanceName;
        } else {
            config.port = 1433;
        }
    }

    return config;
}

const configSQLServer = createSQLServerConfig();

let pool = null;

async function getPool() {
    if (!pool) {
        pool = await sql.connect(configSQLServer);
    }
    return pool;
}

async function connectDatabase() {
    return getPool();
}

module.exports = { sql, getPool, connectDatabase, createSQLServerConfig };

