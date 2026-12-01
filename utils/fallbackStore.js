const fs = require('fs');
const path = require('path');

const databaseDirectory = path.join(__dirname, '..', 'database');
const USERS_FILE = path.join(databaseDirectory, 'users.json');
const BOOKS_FILE = path.join(databaseDirectory, 'books_fallback.json');

function readJson(filePath, label) {
    let data;
    try {
        data = fs.readFileSync(filePath, 'utf8');
    } catch (error) {
        throw new Error(`Não foi possível ler ${label}: ${error.message}`, { cause: error });
    }

    try {
        return JSON.parse(data);
    } catch (error) {
        throw new Error(`${label} contém JSON inválido: ${error.message}`, { cause: error });
    }
}

function readArray(filePath, label) {
    const parsed = readJson(filePath, label);
    if (!Array.isArray(parsed)) {
        throw new TypeError(`${label} deve conter uma lista JSON.`);
    }
    return parsed;
}

function readBooksFile(filePath) {
    const parsed = readJson(filePath, 'books_fallback.json');
    if (Array.isArray(parsed)) return parsed;
    if (parsed && Array.isArray(parsed.results)) return parsed.results;
    if (parsed && Array.isArray(parsed.books)) return parsed.books;
    throw new TypeError('books_fallback.json deve conter uma lista ou uma propriedade results/books com uma lista.');
}

function writeArray(filePath, values, label) {
    const temporaryPath = `${filePath}.${process.pid}.tmp`;
    try {
        fs.writeFileSync(temporaryPath, `${JSON.stringify(values, null, 2)}\n`, 'utf8');
        fs.renameSync(temporaryPath, filePath);
    } catch (error) {
        if (fs.existsSync(temporaryPath)) {
            fs.unlinkSync(temporaryPath);
        }
        throw new Error(`Não foi possível salvar ${label}: ${error.message}`, { cause: error });
    }
}

function createFallbackStore(files = {}) {
    const usersFile = files.usersFile || USERS_FILE;
    const booksFile = files.booksFile || BOOKS_FILE;

    return {
        readUsers: () => readArray(usersFile, 'users.json'),
        readBooks: () => readBooksFile(booksFile),
        writeUsers: (users) => writeArray(usersFile, users, 'users.json')
    };
}

module.exports = { ...createFallbackStore(), createFallbackStore };
