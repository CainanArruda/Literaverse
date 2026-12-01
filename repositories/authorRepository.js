const { sql, getPool } = require('../utils/db');
const fallbackStore = require('../utils/fallbackStore');

const BOOK_SELECT = `
    SELECT o.id_obra AS id,
           o.nome_obra AS titulo,
           o.descricao_obra AS descricao,
           o.sinopse AS sinopse,
           o.faixa_etaria AS faixaEtaria,
           o.capa_url AS imagem,
           a.nome_autor AS nomeAutor,
           a.ano_nascimento AS anoNascimento,
           a.ano_falecimento AS anoFalecimento
    FROM Obra o
    LEFT JOIN Escrever e ON e.id_obra = o.id_obra
    LEFT JOIN Autor a ON a.id_autor = e.id_autor`;

function mapBooks(rows) {
    const booksById = new Map();

    for (const row of rows) {
        if (!booksById.has(row.id)) {
            booksById.set(row.id, {
                id: row.id,
                titulo: row.titulo,
                title: row.titulo,
                descricao: row.descricao,
                sinopse: row.sinopse,
                faixaEtaria: row.faixaEtaria,
                imagem: row.imagem,
                formats: row.imagem ? { 'image/jpeg': row.imagem } : {},
                authors: []
            });
        }

        if (row.nomeAutor) {
            booksById.get(row.id).authors.push({
                name: row.nomeAutor,
                birth_year: row.anoNascimento,
                death_year: row.anoFalecimento
            });
        }
    }

    const books = Array.from(booksById.values());
    for (const book of books) {
        book.autor = book.authors.map((author) => author.name).join(', ') || 'Autor desconhecido';
    }

    return books;
}

function mapFallbackBook(book) {
    const image = book.formats && book.formats['image/jpeg'];
    const authors = Array.isArray(book.authors) ? book.authors : [];
    const mapped = {
        id: book.id,
        titulo: book.title || book.titulo,
        title: book.title || book.titulo,
        descricao: book.description || book.descricao || null,
        sinopse: book.sinopse || null,
        faixaEtaria: book.faixaEtaria || null,
        imagem: image || book.imagem || null,
        formats: image || book.imagem ? { 'image/jpeg': image || book.imagem } : {},
        authors,
        autor: authors.map((author) => author.name).join(', ') || 'Autor desconhecido'
    };
    Object.defineProperty(mapped, '_fallback', { value: true });
    return mapped;
}

function requireTransaction(transaction) {
    if (!transaction) throw new TypeError('As operações de escrita exigem uma transação SQL.');
}

function addAuthors(request, authorIds) {
    return authorIds.reduce((current, id, index) => {
        current.input(`author${index}`, sql.Int, id);
        return current;
    }, request);
}

async function validateAuthors(transaction, authorIds) {
    const uniqueIds = Array.from(new Set(authorIds));
    if (uniqueIds.length !== authorIds.length) {
        const error = new Error('A lista de autores contém identificadores repetidos.');
        error.status = 400;
        throw error;
    }

    if (!uniqueIds.length) return;
    const params = uniqueIds.map((_, index) => `@author${index}`);
    const request = addAuthors(transaction.request(), uniqueIds);
    const result = await request.query(`
        SELECT COUNT(DISTINCT id_autor) AS total
        FROM Autor
        WHERE id_autor IN (${params.join(', ')})
    `);
    if (result.recordset[0].total !== uniqueIds.length) {
        const error = new Error('Um ou mais autores informados não existem.');
        error.status = 400;
        throw error;
    }
}

async function findAll() {
    try {
        const pool = await getPool();
        const result = await pool.request().query(`${BOOK_SELECT} ORDER BY o.nome_obra, a.nome_autor`);
        return mapBooks(result.recordset);
    } catch (error) {
        console.warn('[Fallback] Falha ao consultar obras no SQL Server; usando books_fallback.json.', error.message);
        return fallbackStore.readBooks().map(mapFallbackBook);
    }
}

async function findPage(offset, limit) {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('offset', sql.Int, offset)
            .input('limit', sql.Int, limit)
            .query(`
                SELECT COUNT(1) AS total FROM Obra;
                WITH PaginatedWorks AS (
                    SELECT id_obra
                    FROM Obra
                    ORDER BY nome_obra, id_obra
                    OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
                )
                SELECT o.id_obra AS id,
                       o.nome_obra AS titulo,
                       o.descricao_obra AS descricao,
                       o.sinopse AS sinopse,
                       o.faixa_etaria AS faixaEtaria,
                       o.capa_url AS imagem,
                       a.nome_autor AS nomeAutor,
                       a.ano_nascimento AS anoNascimento,
                       a.ano_falecimento AS anoFalecimento
                FROM PaginatedWorks p
                JOIN Obra o ON o.id_obra = p.id_obra
                LEFT JOIN Escrever e ON e.id_obra = o.id_obra
                LEFT JOIN Autor a ON a.id_autor = e.id_autor
                ORDER BY o.nome_obra, o.id_obra, a.nome_autor
            `);

        return {
            items: mapBooks(result.recordsets[1]),
            total: result.recordsets[0][0].total
        };
    } catch (error) {
        console.warn('[Fallback] Falha ao paginar obras no SQL Server; usando books_fallback.json.', error.message);
        const books = fallbackStore.readBooks().map(mapFallbackBook)
            .sort((a, b) => a.titulo.localeCompare(b.titulo) || Number(a.id) - Number(b.id));
        return { items: books.slice(offset, offset + limit), total: books.length, source: 'fallback' };
    }
}

async function findById(id) {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('id', sql.Int, id)
            .query(`${BOOK_SELECT} WHERE o.id_obra = @id ORDER BY a.nome_autor`);

        return mapBooks(result.recordset)[0] || null;
    } catch (error) {
        console.warn('[Fallback] Falha ao buscar obra no SQL Server; usando books_fallback.json.', error.message);
        const book = fallbackStore.readBooks().find((entry) => Number(entry.id) === id);
        return book ? mapFallbackBook(book) : null;
    }
}

async function create(book, transaction) {
    requireTransaction(transaction);
    const authorIds = book.authorIds || [];
    await validateAuthors(transaction, authorIds);

    await transaction.request()
        .input('id', sql.Int, book.id)
        .input('title', sql.VarChar(255), book.titulo)
        .input('description', sql.VarChar(sql.MAX), book.descricao || null)
        .input('synopsis', sql.VarChar(sql.MAX), book.sinopse || null)
        .input('age', sql.Int, book.faixaEtaria === undefined ? 0 : book.faixaEtaria)
        .input('image', sql.VarChar(500), book.imagem || null)
        .query(`
            INSERT INTO Obra (id_obra, nome_obra, descricao_obra, sinopse, faixa_etaria, capa_url)
            VALUES (@id, @title, @description, @synopsis, @age, @image);
        `);

    for (const authorId of authorIds) {
        await transaction.request()
            .input('bookId', sql.Int, book.id)
            .input('authorId', sql.Int, authorId)
            .query('INSERT INTO Escrever (id_obra, id_autor) VALUES (@bookId, @authorId)');
    }

    return findByIdInTransaction(book.id, transaction);
}

async function update(id, fields, transaction) {
    requireTransaction(transaction);
    const assignments = [];
    const request = transaction.request().input('id', sql.Int, id);
    const columns = [
        ['titulo', 'nome_obra', 'title', sql.VarChar(255)],
        ['descricao', 'descricao_obra', 'description', sql.VarChar(sql.MAX)],
        ['sinopse', 'sinopse', 'synopsis', sql.VarChar(sql.MAX)],
        ['faixaEtaria', 'faixa_etaria', 'age', sql.Int],
        ['imagem', 'capa_url', 'image', sql.VarChar(500)]
    ];

    for (const [field, column, parameter, type] of columns) {
        if (Object.prototype.hasOwnProperty.call(fields, field)) {
            request.input(parameter, type, fields[field] === '' ? null : fields[field]);
            assignments.push(`${column} = @${parameter}`);
        }
    }

    if (Object.prototype.hasOwnProperty.call(fields, 'authorIds')) {
        await validateAuthors(transaction, fields.authorIds);
    }

    const updateSql = assignments.length
        ? `UPDATE Obra SET ${assignments.join(', ')} WHERE id_obra = @id;`
        : '';
    const result = await request.query(`
        ${updateSql}
        SELECT id_obra AS id FROM Obra WHERE id_obra = @id;
    `);
    if (!result.recordset[0]) return null;

    if (Object.prototype.hasOwnProperty.call(fields, 'authorIds')) {
        await transaction.request().input('id', sql.Int, id)
            .query('DELETE FROM Escrever WHERE id_obra = @id');
        for (const authorId of fields.authorIds) {
            await transaction.request()
                .input('bookId', sql.Int, id)
                .input('authorId', sql.Int, authorId)
                .query('INSERT INTO Escrever (id_obra, id_autor) VALUES (@bookId, @authorId)');
        }
    }

    return findByIdInTransaction(id, transaction);
}

async function findByIdInTransaction(id, transaction) {
    const result = await transaction.request().input('id', sql.Int, id)
        .query(`${BOOK_SELECT} WHERE o.id_obra = @id ORDER BY a.nome_autor`);
    return mapBooks(result.recordset)[0] || null;
}

async function remove(id, transaction) {
    requireTransaction(transaction);
    const draftResult = await transaction.request().input('id', sql.Int, id)
        .query('SELECT TOP 1 1 AS existsFlag FROM Rascunho WHERE id_obra = @id');
    if (draftResult.recordset.length) {
        const error = new Error('Não é possível excluir uma obra vinculada a rascunhos.');
        error.status = 409;
        throw error;
    }

    const result = await transaction.request().input('id', sql.Int, id).query(`
        DELETE FROM Ler WHERE id_obra = @id;
        DELETE FROM Obra_genero WHERE id_obra = @id;
        DELETE FROM Escrever WHERE id_obra = @id;
        DELETE FROM Obra
        OUTPUT DELETED.id_obra AS id
        WHERE id_obra = @id;
    `);
    return result.recordset[0] || null;
}

async function findAuthorsPage(offset, limit) {
    try {
        const pool = await getPool();
        const result = await pool.request()
            .input('offset', sql.Int, offset)
            .input('limit', sql.Int, limit)
            .query(`
                SELECT COUNT(1) AS total FROM Autor;

                SELECT a.id_autor AS id,
                       a.nome_autor AS nome,
                       a.email_autor AS email,
                       a.ano_nascimento AS anoNascimento,
                       a.ano_falecimento AS anoFalecimento,
                       COUNT(DISTINCT e.id_obra) AS quantidadeObras
                FROM Autor a
                LEFT JOIN Escrever e ON e.id_autor = a.id_autor
                GROUP BY a.id_autor, a.nome_autor, a.email_autor,
                         a.ano_nascimento, a.ano_falecimento
                ORDER BY a.nome_autor, a.id_autor
                OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY;
            `);

        return {
            items: result.recordsets[1],
            total: result.recordsets[0][0].total
        };
    } catch (error) {
        console.warn(
            '[Fallback] Falha ao consultar autores no SQL Server; extraindo de books_fallback.json.',
            error.message
        );

        const authorsByName = new Map();

        for (const book of fallbackStore.readBooks()) {
            const authors = Array.isArray(book.authors) ? book.authors : [];

            for (const author of authors) {
                if (!author || typeof author.name !== 'string' || !author.name.trim()) continue;

                const name = author.name.trim();
                const key = name.toLocaleLowerCase('pt-BR');
                const entry = authorsByName.get(key) || {
                    id: null,
                    nome: name,
                    email: null,
                    anoNascimento: author.birth_year ?? null,
                    anoFalecimento: author.death_year ?? null,
                    quantidadeObras: 0
                };

                entry.quantidadeObras += 1;
                authorsByName.set(key, entry);
            }
        }

        const authors = Array.from(authorsByName.values())
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

        return {
            items: authors.slice(offset, offset + limit),
            total: authors.length,
            source: 'fallback'
        };
    }
}

module.exports = {
    findAll,
    findPage,
    findAuthorsPage,
    findById,
    create,
    update,
    remove
};
