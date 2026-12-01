const express = require('express');
const router = express.Router();
const authorRepository = require('../repositories/authorRepository');
const authMiddleware = require('../middleware/auth');
const catalogAdminMiddleware = require('../middleware/catalogAdmin');
const transactionMiddleware = require('../middleware/transaction');
const { validateAuthorPayload, validateId } = require('../middleware/catalogValidation');
const { parsePagination, paginatedResponse } = require('../utils/pagination');

router.get('/', async (req, res) => {
    const page = parsePagination(req.query);
    if (page.error) return res.status(400).json({ message: page.error });

    try {
        const result = await authorRepository.findPage(page.offset, page.limit);
        if (result.source === 'fallback') res.set('X-Data-Source', 'local-fallback');
        if (result.source === 'combined') res.set('X-Data-Source', 'sql+fallback');
        return res.json(paginatedResponse(result, page.offset, page.limit));
    } catch (err) {
        console.error('[API Authors] Erro ao consultar autores no SQL Server:', err);
        return res.status(500).json({ message: 'Erro ao obter autores do banco de dados.' });
    }
});

router.post('/', authMiddleware, catalogAdminMiddleware, transactionMiddleware, validateAuthorPayload(false), async (req, res) => {
    try {
        const author = await req.withTransaction((transaction) =>
            authorRepository.create(req.body, transaction)
        );
        return res.status(201).json(author);
    } catch (error) {
        if (isDatabaseUnavailable(error)) {
            return res.status(503).json({ message: 'SQL Server indisponível; autores não podem ser gravados no fallback somente de leitura.' });
        }
        console.error('[API Authors] Erro ao criar autor:', error);
        return res.status(error.status || 500).json({ message: error.message || 'Erro ao criar autor.' });
    }
});

router.put('/:id', authMiddleware, catalogAdminMiddleware, transactionMiddleware, validateId, validateAuthorPayload(true), async (req, res) => {
    try {
        const author = await req.withTransaction((transaction) =>
            authorRepository.update(Number(req.params.id), req.body, transaction)
        );
        if (!author) return res.status(404).json({ message: 'Autor não encontrado.' });
        return res.json(author);
    } catch (error) {
        if (isDatabaseUnavailable(error)) {
            return res.status(503).json({ message: 'SQL Server indisponível; autores não podem ser alterados no fallback somente de leitura.' });
        }
        console.error('[API Authors] Erro ao atualizar autor:', error);
        return res.status(error.status || 500).json({ message: error.message || 'Erro ao atualizar autor.' });
    }
});

router.delete('/:id', authMiddleware, catalogAdminMiddleware, transactionMiddleware, validateId, async (req, res) => {
    try {
        const removed = await req.withTransaction((transaction) =>
            authorRepository.remove(Number(req.params.id), transaction)
        );
        if (!removed) return res.status(404).json({ message: 'Autor não encontrado.' });
        return res.json({ message: 'Autor excluído com sucesso.' });
    } catch (error) {
        if (isDatabaseUnavailable(error)) {
            return res.status(503).json({ message: 'SQL Server indisponível; autores não podem ser excluídos do fallback somente de leitura.' });
        }
        console.error('[API Authors] Erro ao excluir autor:', error);
        return res.status(error.status || 500).json({ message: error.message || 'Erro ao excluir autor.' });
    }
});
