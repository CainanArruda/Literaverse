const express = require('express');
const router = express.Router();
const bookRepository = require('../repositories/bookRepository');
const authMiddleware = require('../middleware/auth');
const catalogAdminMiddleware = require('../middleware/catalogAdmin');
const transactionMiddleware = require('../middleware/transaction');
const { validateBookPayload, validateId } = require('../middleware/catalogValidation');
const { isDatabaseUnavailable } = require('../utils/databaseErrors');
const { parsePagination, paginatedResponse } = require('../utils/pagination');

// Rota RESTful para obter as obras cadastradas no SQL Server.
router.get('/', async (req, res) => {
    const page = parsePagination(req.query);
    if (page.error) return res.status(400).json({ message: page.error });

    try {
        const result = await bookRepository.findPage(page.offset, page.limit);
        if (result.source === 'fallback') res.set('X-Data-Source', 'local-fallback');
        if (result.source === 'combined') res.set('X-Data-Source', 'sql+fallback');
        return res.json(paginatedResponse(result, page.offset, page.limit));
    } catch (err) {
        console.error('[API Books] Erro ao consultar obras no SQL Server:', err);
        return res.status(500).json({ message: 'Erro ao obter obras do banco de dados.' });
    }
});

router.get('/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
        return res.status(400).json({ message: 'O identificador da obra é inválido.' });
    }

    try {
        const book = await bookRepository.findById(id);
        if (!book) {
            return res.status(404).json({ message: 'Obra não encontrada.' });
        }
        if (book._fallback) res.set('X-Data-Source', 'local-fallback');
        return res.json(book);
    } catch (err) {
        console.error('[API Books] Erro ao consultar obra no SQL Server:', err);
        return res.status(500).json({ message: 'Erro ao obter a obra do banco de dados.' });
    }
});

router.post('/', authMiddleware, catalogAdminMiddleware, transactionMiddleware, validateBookPayload(false), async (req, res) => {
    try {
        const book = await req.withTransaction((transaction) =>
            bookRepository.create(req.body, transaction)
        );
        return res.status(201).json(book);
    } catch (error) {
        if (isDatabaseUnavailable(error)) {
            return res.status(503).json({ message: 'SQL Server indisponível; obras não podem ser gravadas no fallback somente de leitura.' });
        }
        console.error('[API Books] Erro ao criar obra:', error);
        return res.status(error.status || 500).json({ message: error.message || 'Erro ao criar obra.' });
    }
});

router.put('/:id', authMiddleware, catalogAdminMiddleware, transactionMiddleware, validateId, validateBookPayload(true), async (req, res) => {
    try {
        const book = await req.withTransaction((transaction) =>
            bookRepository.update(Number(req.params.id), req.body, transaction)
        );
        if (!book) return res.status(404).json({ message: 'Obra não encontrada.' });
        return res.json(book);
    } catch (error) {
        if (isDatabaseUnavailable(error)) {
            return res.status(503).json({ message: 'SQL Server indisponível; obras não podem ser alteradas no fallback somente de leitura.' });
        }
        console.error('[API Books] Erro ao atualizar obra:', error);
        return res.status(error.status || 500).json({ message: error.message || 'Erro ao atualizar obra.' });
    }
});

router.delete('/:id', authMiddleware, catalogAdminMiddleware, transactionMiddleware, validateId, async (req, res) => {
    try {
        const removed = await req.withTransaction((transaction) =>
            bookRepository.remove(Number(req.params.id), transaction)
        );
        if (!removed) return res.status(404).json({ message: 'Obra não encontrada.' });
        return res.json({ message: 'Obra excluída com sucesso.' });
    } catch (error) {
        if (isDatabaseUnavailable(error)) {
            return res.status(503).json({ message: 'SQL Server indisponível; obras não podem ser excluídas do fallback somente de leitura.' });
        }
        console.error('[API Books] Erro ao excluir obra:', error);
        return res.status(error.status || 500).json({ message: error.message || 'Erro ao excluir obra.' });
    }
});
