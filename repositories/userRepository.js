const { sql, getPool } = require('../utils/db');
const fallbackStore = require('../utils/fallbackStore');
const { isDatabaseUnavailable } = require('../utils/databaseErrors');

function requireTransaction(transaction) {
    if (!transaction) {
        throw new TypeError('As operações de escrita exigem uma transação SQL.');
    }
}

const USER_SELECT = `
    SELECT id_leitor AS id,
           nome_leitor AS nome,
           usuario_leitor AS usuario,
           email_leitor AS email,
           senha_leitor AS senha,
           data_nascimento AS nascimento,
           data_cadastro AS dataCadastro,
           foto_perfil AS foto
    FROM Leitor`;

function markFallback(value) {
    if (value && typeof value === 'object') {
        Object.defineProperty(value, '_fallback', { value: true });
    }
    return value;
}

function findFallbackUser(identifier) {
    const normalized = String(identifier).toLowerCase();
    return fallbackStore.readUsers().find((user) =>
        user.id === identifier ||
        String(user.email).toLowerCase() === normalized ||
        String(user.usuario).toLowerCase() === normalized
    ) || null;
}

function normalizeFallbackUser(user) {
    return {
        id: user.id,
        nome: user.nome,
        usuario: user.usuario,
        email: user.email,
        senha: user.senha,
        nascimento: user.nascimento,
        dataCadastro: user.dataCadastro,
        foto: user.foto
    };
}

async function findAllPublic(offset = 0, limit = 10) {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .query(`
                SELECT id_leitor AS id,
                       nome_leitor AS nome,
                       usuario_leitor AS usuario,
                       email_leitor AS email,
                       foto_perfil AS foto
                FROM Leitor
                ORDER BY nome_leitor, usuario_leitor, id_leitor
            `);

        const usersByIdentity = new Map();
        const identityKeys = (user) => [
            user.id ? `id:${String(user.id).toLowerCase()}` : null,
            user.email ? `email:${String(user.email).toLowerCase()}` : null,
            user.usuario ? `username:${String(user.usuario).toLowerCase()}` : null
        ].filter(Boolean);

        for (const user of result.recordset) {
            for (const key of identityKeys(user)) usersByIdentity.set(key, user);
        }

        let fallbackAdded = false;
        for (const user of fallbackStore.readUsers()) {
            const keys = identityKeys(user);
            if (keys.some((key) => usersByIdentity.has(key))) continue;

            const publicUser = {
                id: user.id,
                nome: user.nome,
                usuario: user.usuario,
                foto: user.foto
            };
            for (const key of identityKeys(user)) usersByIdentity.set(key, publicUser);
            fallbackAdded = true;
        }

        const users = Array.from(new Set(usersByIdentity.values()))
            .map(({ id, nome, usuario, foto }) => ({ id, nome, usuario, foto }))
            .sort((a, b) => a.nome.localeCompare(b.nome) || a.usuario.localeCompare(b.usuario) || a.id.localeCompare(b.id));
        return {
            items: users.slice(offset, offset + limit),
            total: users.length,
            ...(fallbackAdded || result.recordset.length === 0
                ? { source: fallbackAdded ? 'combined' : 'fallback' }
                : {})
        };
    } catch (error) {
        if (!isDatabaseUnavailable(error)) throw error;
        console.warn('[Fallback] SQL Server indisponível ao listar leitores; usando users.json.', error.message);
        const users = fallbackStore.readUsers()
            .sort((a, b) => a.nome.localeCompare(b.nome) || a.usuario.localeCompare(b.usuario) || a.id.localeCompare(b.id));
        return {
            items: users.slice(offset, offset + limit).map(({ id, nome, usuario, foto }) => ({ id, nome, usuario, foto })),
            total: users.length,
            source: 'fallback'
        };
    }
}

async function findDuplicate(email, username, transaction) {
    const executor = transaction || await getPool();
    const result = await executor.request()
        .input('email', sql.VarChar(100), email)
        .input('username', sql.VarChar(50), username)
        .query(`
            SELECT
                CASE WHEN EXISTS (SELECT 1 FROM Leitor WHERE email_leitor = @email) THEN 1 ELSE 0 END AS emailExists,
                CASE WHEN EXISTS (SELECT 1 FROM Leitor WHERE usuario_leitor = @username) THEN 1 ELSE 0 END AS usernameExists
        `);

    return result.recordset[0];
}

async function findByIdentifier(identifier) {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('identifier', sql.VarChar(100), identifier)
            .query(`${USER_SELECT} WHERE email_leitor = @identifier OR usuario_leitor = @identifier`);

        if (result.recordset[0]) return result.recordset[0];
        const fallbackUser = findFallbackUser(identifier);
        return fallbackUser ? markFallback(normalizeFallbackUser(fallbackUser)) : null;
    } catch (error) {
        if (!isDatabaseUnavailable(error)) throw error;
        console.warn('[Fallback] SQL Server indisponível ao buscar leitor; usando users.json.', error.message);
        const user = findFallbackUser(identifier);
        return user ? markFallback(normalizeFallbackUser(user)) : null;
    }
}

async function findById(id) {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('id', sql.VarChar(50), id)
            .query(`${USER_SELECT} WHERE id_leitor = @id`);

        if (result.recordset[0]) return result.recordset[0];
        const fallbackUser = fallbackStore.readUsers().find((entry) => entry.id === id);
        return fallbackUser ? markFallback(normalizeFallbackUser(fallbackUser)) : null;
    } catch (error) {
        if (!isDatabaseUnavailable(error)) throw error;
        console.warn('[Fallback] SQL Server indisponível ao buscar perfil; usando users.json.', error.message);
        const user = fallbackStore.readUsers().find((entry) => entry.id === id);
        return user ? markFallback(normalizeFallbackUser(user)) : null;
    }
}

function createFallback(user) {
    const users = fallbackStore.readUsers();
    const duplicateEmail = users.some((entry) => entry.email.toLowerCase() === user.email.toLowerCase());
    const duplicateUsername = users.some((entry) => entry.usuario.toLowerCase() === user.usuario.toLowerCase());
    if (duplicateEmail || duplicateUsername) {
        const error = new Error(duplicateEmail ? 'Este email já está cadastrado.' : 'Este nome de usuário já está em uso.');
        error.status = 409;
        throw error;
    }

    users.push(user);
    fallbackStore.writeUsers(users);
    return markFallback(normalizeFallbackUser(user));
}

function updateFallback(id, fields) {
    const users = fallbackStore.readUsers();
    const user = users.find((entry) => entry.id === id);
    if (!user) return null;

    if (Object.prototype.hasOwnProperty.call(fields, 'nome')) user.nome = fields.nome;
    if (Object.prototype.hasOwnProperty.call(fields, 'nascimento')) user.nascimento = fields.nascimento;
    if (Object.prototype.hasOwnProperty.call(fields, 'senha')) user.senha = fields.senha;

    fallbackStore.writeUsers(users);
    return markFallback(normalizeFallbackUser(user));
}

function removeFallback(id) {
    const users = fallbackStore.readUsers();
    const index = users.findIndex((entry) => entry.id === id);
    if (index < 0) return false;

    users.splice(index, 1);
    fallbackStore.writeUsers(users);
    return true;
}

async function create(user, transaction) {
    requireTransaction(transaction);
    const result = await transaction.request()
        .input('id', sql.VarChar(50), user.id)
        .input('name', sql.VarChar(100), user.nome)
        .input('username', sql.VarChar(50), user.usuario)
        .input('email', sql.VarChar(100), user.email)
        .input('password', sql.VarChar(255), user.senha)
        .input('birthDate', sql.Date, user.nascimento)
        .input('createdAt', sql.DateTime, new Date(user.dataCadastro))
        .input('photo', sql.VarChar(500), user.foto)
        .query(`
            INSERT INTO Leitor (id_leitor, nome_leitor, usuario_leitor, email_leitor, senha_leitor, data_nascimento, data_cadastro, foto_perfil)
            VALUES (@id, @name, @username, @email, @password, @birthDate, @createdAt, @photo);
            ${USER_SELECT} WHERE id_leitor = @id;
        `);

    return result.recordsets[0][0];
}

async function update(id, fields, transaction) {
    requireTransaction(transaction);
    const request = transaction.request().input('id', sql.VarChar(50), id);
    const updates = [];

    if (fields.nome) {
        request.input('name', sql.VarChar(100), fields.nome);
        updates.push('nome_leitor = @name');
    }

    if (fields.nascimento) {
        request.input('birthDate', sql.Date, fields.nascimento);
        updates.push('data_nascimento = @birthDate');
    }

  
