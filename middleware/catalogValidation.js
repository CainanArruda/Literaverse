function reject(res, message) {
    return res.status(400).json({ message });
}

function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateId(req, res, next) {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
        return reject(res, 'O identificador deve ser um inteiro positivo.');
    }
    next();
}

function validateBookPayload(partial) {
    const allowed = new Set(['id', 'titulo', 'descricao', 'sinopse', 'faixaEtaria', 'imagem', 'authorIds']);
    return function bookPayloadValidation(req, res, next) {
        const body = req.body;
        if (!isPlainObject(body)) return reject(res, 'O corpo da requisição deve ser um objeto JSON.');

        const unknown = Object.keys(body).find((key) => !allowed.has(key));
        if (unknown) return reject(res, `Campo não permitido: ${unknown}.`);
        if (!partial && (!Number.isInteger(body.id) || body.id < 1 || body.id > 2147483647)) {
            return reject(res, 'id deve ser um inteiro positivo.');
        }
        if ((!partial || Object.prototype.hasOwnProperty.call(body, 'titulo')) &&
            (typeof body.titulo !== 'string' || !body.titulo.trim() || body.titulo.trim().length > 255)) {
            return reject(res, 'titulo é obrigatório e deve ter até 255 caracteres.');
        }
        if (partial && Object.keys(body).length === 0) {
            return reject(res, 'Informe ao menos um campo para atualizar.');
        }

        for (const field of ['descricao', 'sinopse']) {
            if (Object.prototype.hasOwnProperty.call(body, field) &&
                body[field] !== null && typeof body[field] !== 'string') {
                return reject(res, `${field} deve ser texto ou null.`);
            }
        }
        if (Object.prototype.hasOwnProperty.call(body, 'faixaEtaria') &&
            (!Number.isInteger(body.faixaEtaria) || body.faixaEtaria < 0 || body.faixaEtaria > 120)) {
            return reject(res, 'faixaEtaria deve ser um inteiro entre 0 e 120.');
        }
        if (Object.prototype.hasOwnProperty.call(body, 'imagem') &&
            body.imagem !== null && (typeof body.imagem !== 'string' || body.imagem.length > 500)) {
            return reject(res, 'imagem deve ter até 500 caracteres ou ser null.');
        }
        if (Object.prototype.hasOwnProperty.call(body, 'authorIds') &&
            (!Array.isArray(body.authorIds) || body.authorIds.length > 50 ||
                body.authorIds.some((id) => !Number.isInteger(id) || id < 1 || id > 2147483647))) {
            return reject(res, 'authorIds deve ser uma lista com até 50 identificadores inteiros positivos.');
        }

        if (typeof body.titulo === 'string') body.titulo = body.titulo.trim();
        next();
    };
}

function validateAuthorPayload(partial) {
    const allowed = new Set(['nome', 'email', 'anoNascimento', 'anoFalecimento']);
    return function authorPayloadValidation(req, res, next) {
        const body = req.body;
        if (!isPlainObject(body)) return reject(res, 'O corpo da requisição deve ser um objeto JSON.');

        const unknown = Object.keys(body).find((key) => !allowed.has(key));
        if (unknown) return reject(res, `Campo não permitido: ${unknown}.`);
        if ((!partial || Object.prototype.hasOwnProperty.call(body, 'nome')) &&
            (typeof body.nome !== 'string' || !body.nome.trim() || body.nome.trim().length > 100)) {
            return reject(res, 'nome é obrigatório e deve ter até 100 caracteres.');
        }
        if (partial && Object.keys(body).length === 0) {
            return reject(res, 'Informe ao menos um campo para atualizar.');
        }
        if (Object.prototype.hasOwnProperty.call(body, 'email') &&
            body.email !== null && (typeof body.email !== 'string' || body.email.length > 100)) {
            return reject(res, 'email deve ter até 100 caracteres ou ser null.');
        }

        for (const field of ['anoNascimento', 'anoFalecimento']) {
            if (Object.prototype.hasOwnProperty.call(body, field) &&
                body[field] !== null &&
                (!Number.isInteger(body[field]) || body[field] < 0 || body[field] > 3000)) {
                return reject(res, `${field} deve ser um inteiro entre 0 e 3000 ou null.`);
            }
        }
        const birthYear = body.anoNascimento;
        const deathYear = body.anoFalecimento;
        if (Number.isInteger(birthYear) && Number.isInteger(deathYear) && birthYear > deathYear) {
            return reject(res, 'anoNascimento não pode ser posterior a anoFalecimento.');
        }

        if (typeof body.nome === 'string') body.nome = body.nome.trim();
        next();
    };
}

module.exports = { validateId, validateBookPayload, validateAuthorPayload };
