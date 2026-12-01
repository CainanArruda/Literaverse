const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const { connectDatabase } = require('./utils/db');

const app = express();
const portArgument = process.argv.find((argument) => argument.startsWith('--port='));
const PORT = Number(portArgument ? portArgument.slice('--port='.length) : process.env.PORT || 3000);

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error('A porta do servidor deve ser um inteiro entre 1 e 65535.');
}

// Middlewares
app.use(cors());
app.use(express.json());

// Servir arquivos estáticos do frontend com o mapeamento de caminhos relativos
app.use('/Public', express.static(path.join(__dirname, 'Literaverse', 'Public')));
app.use('/Views', express.static(path.join(__dirname, 'Literaverse', 'Views')));

// Redireciona a raiz '/' para a index.html dentro das Views
app.get('/', (req, res) => {
    res.redirect('/Views/index.html');
});

// Importar rotas da API
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const booksRoutes = require('./routes/books');
const authorsRoutes = require('./routes/authors');

// Registrar rotas da API
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/books', booksRoutes);
app.use('/api/authors', authorsRoutes);

// Tratamento de erros genérico
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ message: 'Ocorreu um erro interno no servidor.' });
});

async function startServer() {
    try {
        await connectDatabase();
        console.log('[SQL Server] Conexão estabelecida.');
    } catch (err) {
        console.warn(
            `[SQL Server] Não foi possível conectar: ${err.message}. O servidor será iniciado usando os fallbacks disponíveis.`
        );
    }

    const server = app.listen(PORT, () => {
        console.log(`Servidor rodando em http://localhost:${PORT}`);
    });

    server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
            console.error(`A porta ${PORT} já está em uso. Encerre o servidor existente (Ctrl+C) ou rode npm run start:3001.`);
        } else {
            console.error(`Não foi possível iniciar o servidor na porta ${PORT}: ${err.message}`);
        }
        process.exitCode = 1;
    });
}

startServer();


