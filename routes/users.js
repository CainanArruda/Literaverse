const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const userRepository = require('../repositories/userRepository');
const authMiddleware = require('../middleware/auth');
const transactionMiddleware = require('../middleware/transaction');
const { parsePagination, paginatedResponse } = require('../utils/pagination');

function hashPassword(password) {
    return crypto.createHash('sha256').update(password).digest('hex');
}

router.get('/', async (req, res) => {
    const page = parsePagination(req.query);
    if (page.error) return res.status(400).json({ message: page.error });

    try {
        const result = await userRepository.findAllPublic(page.offset, page.limit);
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

        const usuarioAtualizado = await req.withTransaction((transaction) =>
            userRepository.update(req.user.id, fields, transaction)
        );
        if (!usuarioAtualizado) {
            return res.status(404).json({ message: 'Usuário não encontrado.' });
        }

        res.status(200).json({
            message: 'Perfil atualizado com sucesso.',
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
        const removed = await req.withTransaction((transaction) =>
            userRepository.remove(req.user.id, transaction)
        );
        if (!removed) {
            return res.status(404).json({ message: 'Usuário não encontrado.' });
        }

        res.status(200).json({ message: 'Conta excluída com sucesso.' });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: 'Erro ao excluir conta.' });
    }
});

module.exports = router;
