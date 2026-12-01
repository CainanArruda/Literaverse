const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const userRepository = require('../repositories/userRepository');
const fallbackStore = require('../utils/fallbackStore');
const { canSafelyFallbackWrite } = require('../utils/databaseErrors');
const UserFactory = require('../utils/userFactory');
const transactionMiddleware = require('../middleware/transaction');

function hashPassword(password) {
    return crypto.createHash('sha256').update(password).digest('hex');
}

router.post('/register', transactionMiddleware, async (req, res) => {
    try {
        const { nome, usuario, email, nascimento, senha } = req.body;

        if (!nome || !usuario || !email || !nascimento || !senha) {
            return res.status(400).json({ message: 'Todos os campos são obrigatórios.' });
        }

        const normalizedEmail = email.toLowerCase().trim();
        const normalizedUsername = usuario.trim();

        const hashedPassword = hashPassword(senha);
        const novoUsuario = UserFactory.createUser(nome, normalizedUsername, normalizedEmail, nascimento, hashedPassword);
        let usingFallback = false;

        try {
            await req.withTransaction(async (transaction) => {
                const dup = await userRepository.findDuplicate(normalizedEmail, normalizedUsername, transaction);
                if (dup.emailExists) {
                    const error = new Error('Este email já está cadastrado.');
                    error.status = 400;
                    throw error;
                }
                if (dup.usernameExists) {
                    const error = new Error('Este nome de usuário já está em uso.');
                    error.status = 400;
                    throw error;
                }

                await userRepository.create(novoUsuario, transaction);
            });
        } catch (error) {
            if (error.status) {
                return res.status(error.status).json({ message: error.message });
            }
            if (!canSafelyFallbackWrite(error)) {
                console.error('[API Auth] Erro ao registrar usuário no SQL Server:', error);
                return res.status(500).json({ message: 'Erro ao registrar usuário.' });
            }

            console.warn('[Fallback] SQL Server indisponível durante o cadastro; salvando em users.json.');
            try {
                userRepository.createFallback(novoUsuario);
                usingFallback = true;
            } catch (fallbackError) {
                if (fallbackError.status) {
                    return res.status(fallbackError.status).json({ message: fallbackError.message });
                }
                console.error('[Fallback] Não foi possível salvar o cadastro em users.json:', fallbackError);
                return res.status(500).json({ message: 'Não foi possível registrar o usuário no banco SQL nem no armazenamento local.' });
            }
        }

        if (!usingFallback) {
            try {
                const users = fallbackStore.readUsers();
                if (!users.some((u) => u.id === novoUsuario.id || u.email === novoUsuario.email)) {
                    users.push(novoUsuario);
                    fallbackStore.writeUsers(users);
                }
            } catch (jsonErr) {
                console.warn('[Fallback] Usuário registrado no SQL, mas não sincronizado em users.json:', jsonErr.message);
            }
        }

        const token = jwt.sign(
            { id: novoUsuario.id, email: novoUsuario.email },
            process.env.JWT_SECRET || 'literaverse_super_secret_key_123_galaxy',
            { expiresIn: '24h' }
        );

        return res.status(201).json({
            token,
            ...(usingFallback ? {
                storage: 'local-fallback',
                warning: 'SQL Server indisponível; usuário salvo somente em users.json.'
            } : {}),
            user: {
                id: novoUsuario.id,
                nome: novoUsuario.nome,
                email: novoUsuario.email,
                usuario: novoUsuario.usuario
            }
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: 'Erro ao registrar usuário.' });
    }
});

router.post('/login', async (req, res) => {
    try {
        const { email, senha } = req.body;

        if (!email || !senha) {
            return res.status(400).json({ message: 'Email e senha são obrigatórios.' });
        }

        const normalizedIdentifier = email.toLowerCase().trim();
        const usuarioEncontrado = await userRepository.findByIdentifier(normalizedIdentifier);

        if (!usuarioEncontrado) {
            return res.status(400).json({ message: 'Usuário não encontrado.' });
        }

        const hashedPassword = hashPassword(senha);
        const senhaCadastrada = usuarioEncontrado.senha || usuarioEncontrado.senha_leitor;

        if (senhaCadastrada !== hashedPassword) {
            return res.status(400).json({ message: 'Senha incorreta.' });
        }

        const userId = usuarioEncontrado.id || usuarioEncontrado.id_leitor;
        const userEmail = usuarioEncontrado.email || usuarioEncontrado.email_leitor;
        const userNome = usuarioEncontrado.nome || usuarioEncontrado.nome_leitor;
        const userUsuario = usuarioEncontrado.usuario || usuarioEncontrado.usuario_leitor;

        const token = jwt.sign(
            { id: userId, email: userEmail },
            process.env.JWT_SECRET || 'literaverse_super_secret_key_123_galaxy',
            { expiresIn: '24h' }
        );

        return res.status(200).json({
            token,
            ...(usuarioEncontrado._fallback ? { storage: 'local-fallback' } : {}),
            user: {
                id: userId,
                nome: userNome,
                email: userEmail,
                usuario: userUsuario
            }
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({ message: 'Erro ao fazer login.' });
    }
});

module.exports = router;
