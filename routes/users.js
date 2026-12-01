const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const userRepository = require('../repositories/userRepository');
const authMiddleware = require('../middleware/auth');
const transactionMiddleware = require('../middleware/transaction');
const { parsePagination, paginatedResponse } = require('../utils/pagination');
const { canSafelyFallbackWrite } = require('../utils/databaseErrors');

function hashPassword(password) {
    return crypto.createHash('sha256').update(password).digest('hex');
}

router.get('/', async (req, res) => {
    const page = parsePagination(req.query);
    if (page.error) return res.status(400).json({ message: page.error });

    try {
        const result = await userRepository.findAllPublic(page.offset, page.limit);
        if (result.source === 'fallback') res.set('X-Data-Source', 'local-fallback');
        if (result.source === 'combined') res.set('X-Data-Source', 'sql+fallback');
        return res.status(200).json(paginatedResponse(result, page.offset, page.limit));
    } catch (err) {
        console.error('[API Users] Erro ao consultar leitores no SQL Server:', err);
        return res.status(500).json({ message: 'Erro ao obter usuários do banco de dados.' });
    }
});

// Obter Perfil do Usuário Autenticado
router.get('/profile', authMiddleware, async (req, res) => {
    try {
        const user = await userRepository.findById(req.user.id);

        if (!user) {
            return res.status(404).json({ message: 'Usuário não encontrado.' });
        }

        if (user._fallback) res.set('X-Data-Source', 'local-fallback');
        const { senha, ...userSemSenha } = user;
        res.status(200).json(userSemSenha);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Erro ao obter dados de perfil.' });
    }
});

// Atualizar Perfil do Usuário Autenticado
router.put('/profile', authMiddleware, transactionMiddleware, async (req, res) => {
    try {
        const { nome, nascimento, senha } = req.body;
        const fields = {};
        if (typeof nome === 'string' && nome.trim()) fields.nome = nome.trim();
        if (nascimento) fields.nascimento = nascimento;
        if (typeof senha === 'string' && senha.trim()) fields.senha = hashPassword(senha);

        let usuarioAtualizado;
        let usingFallback = false;
        try {
            usuarioAtualizado = await req.withTransaction((transaction) =>
                userRepository.update(req.user.id, fields, transaction)
            );
        } catch (error) {
            if (!canSafelyFallbackWrite(error)) throw error;

            console.warn('[Fallback] SQL Server indisponível ao atualizar perfil; usando users.json.');
            usuarioAtualizado = userRepository.updateFallback(req.user.id, fields);
            usingFallback = Boolean(usuarioAtualizado);
        }
        if (!usuarioAtualizado) {
            return res.status(404).json({ message: 'Usuário não encontrado.' });
        }

        if (usingFallback) res.set('X-Data-Source', 'local-fallback');
        res.status(200).json({
            message: 'Perfil atualizado com sucesso.',
            ...(usingFallback ? {
                storage: 'local-fallback',
                warning: 'SQL Server indisponível; alteração salva somente em users.json.'
            } : {}),
            user: {
                id: usuarioAtualizado.id,
                nome: usuarioAtualizado.nome,
                email: usuarioAtualizado.email,
                usuario: usuarioAtualizado.usuario
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Erro ao atualizar dados de perfil.' });
    }
});

// Excluir Conta do Usuário Autenticado
router.delete('/profile', authMiddleware, transactionMiddleware, async (req, res) => {
    try {
        let removed;
        let usingFallback = false;
        try {
            removed = await req.withTransaction((transaction) =>
                userRepository.remove(req.user.id, transaction)
            );
        } catch (error) {
            if (!canSafelyFallbackWrite(error)) throw error;

            console.warn('[Fallback] SQL Server indisponível ao excluir perfil; usando users.json.');
            removed = userRepository.removeFallback(req.user.id);
            usingFallback = removed;
        }
        if (!removed) {
            return res.status(404).json({ message: 'Usuário não encontrado.' });
        }

        if (usingFallback) res.set('X-Data-Source', 'local-fallback');
        res.status(200).json({
            message: 'Conta excluída com sucesso.',
            ...(usingFallback ? {
                storage: 'local-fallback',
                warning: 'SQL Server indisponível; conta excluída somente de users.json.'
            } : {})
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Erro ao excluir conta.' });
    }
});


