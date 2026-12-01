const { sql, getPool } = require('../utils/db');
const fallbackStore = require('../utils/fallbackStore');
const { isDatabaseUnavailable } = require('../utils/databaseErrors');

function requireTransaction(transaction) {
    if (!transaction) throw new TypeError('As operações de escrita exigem uma transação SQL.');
}

function getFallbackAuthors() {
    const authors = new Map();
    for (const book of fallbackStore.readBooks()) {
        for (const author of book.authors || []) {
            const name = author.name || author.nome;
            if (!name) continue;

            if (!authors.has(name)) {
                authors.set(name, {
                    id: null,
                    nome: name,
                    anoNascimento: author.birth_year || author.anoNascimento || null,
                    anoFalecimento: author.death_year || author.anoFalecimento || null,
                    quantidadeObras: 0
                });
            }
            authors.get(name).quantidadeObras += 1;
        }
    }

    return Array.from(authors.values()).sort((a, b) => a.nome.localeCompare(b.nome));
}

async function findPage(offset, limit) {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .query(`
                SELECT a.id_autor AS id,
                       a.nome_autor AS nome,
                       a.ano_nascimento AS anoNascimento,
                       a.ano_falecimento AS anoFalecimento,
                       COUNT(e.id_obra) AS quantidadeObras
                FROM Autor a
                LEFT JOIN Escrever e ON e.id_autor = a.id_autor
                GROUP BY a.id_autor, a.nome_autor, a.ano_nascimento, a.ano_falecimento
                ORDER BY a.nome_autor, a.id_autor;
                SELECT DISTINCT id_obra AS id FROM Obra;
            `);

        const authorsByName = new Map(
            result.recordsets[0].map((author) => [author.nome.trim().toLocaleLowerCase(), author])
        );
        const sqlBookIds = new Set(result.recordsets[1].map((book) => Number(book.id)));
        let fallbackAdded = false;

        for (const book of fallbackStore.readBooks()) {
            if (sqlBookIds.has(Number(book.id))) continue;
            for (const fallbackAuthor of book.authors || []) {
                const name = fallbackAuthor.name || fallbackAuthor.nome;
                if (!name) continue;

                fallbackAdded = true;
                const key = name.trim().toLocaleLowerCase();
                if (authorsByName.has(key)) {
                    authorsByName.get(key).quantidadeObras += 1;
                } else {
                    authorsByName.set(key, {
                        id: null,
                        nome: name,
                        anoNascimento: fallbackAuthor.birth_year || fallbackAuthor.anoNascimento || null,
                        anoFalecimento: fallbackAuthor.death_year || fallbackAuthor.anoFalecimento || null,
                        quantidadeObras: 1
                    });
                }
            }
        }

        const authors = Array.from(authorsByName.values())
            .sort((a, b) => a.nome.localeCompare(b.nome) || (a.id || 0) - (b.id || 0));
        return {
            items: authors.slice(offset, offset + limit),
            total: authors.length,
            ...(fallbackAdded || result.recordsets[0].length === 0
                ? { source: fallbackAdded ? 'combined' : 'fallback' }
                : {})
        };
    } catch (error) {
        if (!isDatabaseUnavailable(error)) throw error;
        console.warn('[Fallback] Falha ao consultar autores no SQL Server; usando autores de books_fallback.json.', error.message);
        const authors = getFallbackAuthors();
        return { items: authors.slice(offset, offset + limit), total: authors.length, source: 'fallback' };
    }
}

async function create(author, transaction) {
    requireTransaction(transaction);
    const result = await transaction.request()
        .input('name', sql.VarChar(100), author.nome)
        .input('email', sql.VarChar(100), author.email || null)
        .input('birthYear', sql.Int, author.anoNascimento || null)
        .input('deathYear', sql.Int, author.anoFalecimento || null)
        .query(`
            INSERT INTO Autor (nome_autor, email_autor, ano_nascimento, ano_falecimento)
            OUTPUT INSERTED.id_autor AS id, INSERTED.nome_autor AS nome,
                   INSERTED.email_autor AS email, INSERTED.ano_nascimento AS anoNascimento,
                   INSERTED.ano_falecimento AS anoFalecimento
            VALUES (@name, @email, @birthYear, @deathYear);
        `);
    return result.recordset[0];
}

async function update(id, fields, transaction) {
    requireTransaction(transaction);
    const columns = [
        ['nome', 'nome_autor', 'name', sql.VarChar(100)],
        ['email', 'email_autor', 'email', sql.VarChar(100)],
        ['anoNascimento', 'ano_nascimento', 'birthYear', sql.Int],
        ['anoFalecimento', 'ano_falecimento', 'deathYear', sql.Int]
    ];
    const updates = [];
    const request = transaction.request().input('id', sql.Int, id);

    for (const [field, column, parameter, type] of columns) {
        if (Object.prototype.hasOwnProperty.call(fields, field)) {
            request.input(parameter, type, fields[field] === '' ? null : fields[field]);
            updates.push(`${column} = @${parameter}`);
        }
    }

    const updateSql = updates.length ? `UPDATE Autor SET ${updates.join(', ')} WHERE id_autor = @id;` : '';
    const result = await request.query(`
        ${updateSql}
        SELECT id_autor AS id, nome_autor AS nome, email_autor AS email,
               ano_nascimento AS anoNascimento, ano_falecimento AS anoFalecimento
        FROM Autor WHERE id_autor = @id;
    `);
    return result.recordset[0] || null;
}

async function remove(id, transaction) {
    requireTransaction(transaction);
    const draftResult = await transaction.request().input('id', sql.Int, id)
        .query('SELECT TOP 1 1 AS existsFlag FROM Rascunho WHERE id_autor = @id');
    if (draftResult.recordset.length) {
        const error = new Error('Não é possível excluir um autor vinculado a rascunhos.');
        error.status = 409;
        throw error;
    }

    const result = await transaction.request().input('id', sql.Int, id).query(`
        DELETE FROM Escrever WHERE id_autor = @id;
        DELETE FROM Autor
        OUTPUT DELETED.id_autor AS id
        WHERE id_autor = @id;
    `);
    return result.recordset[0] || null;
}

module.exports = { findPage, create, update, remove };
