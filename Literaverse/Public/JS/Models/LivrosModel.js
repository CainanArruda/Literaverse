function obterBaseApiLivros() {
    const usarUrlAbsoluta = window.location.protocol === 'file:' || window.location.port === '5500';
    return usarUrlAbsoluta ? 'http://localhost:3000' : '';
}

async function requisitarApiLivros(path) {
    const response = await fetch(`${obterBaseApiLivros()}/api/books${path}`);
    const data = await response.json();

    if (!response.ok) {
        throw new Error(data.message || 'Não foi possível carregar as obras.');
    }

    return data;
}

async function obterLivros() {
    const livros = [];
    const limit = 100;
    let offset = 0;
    let temProximaPagina = true;

    while (temProximaPagina) {
        const query = new URLSearchParams({ offset: String(offset), limit: String(limit) });
        const data = await requisitarApiLivros(`?${query}`);
        const pagina = Array.isArray(data) ? data : data.results;

        if (!Array.isArray(pagina)) {
            throw new Error('A resposta de obras possui um formato inválido.');
        }

        livros.push(...pagina);
        temProximaPagina = Boolean(data.pagination && data.pagination.hasNext);
        offset += limit;
    }

    return livros;
}

async function obterLivro(id) {
    return requisitarApiLivros(`/${encodeURIComponent(id)}`);
}
