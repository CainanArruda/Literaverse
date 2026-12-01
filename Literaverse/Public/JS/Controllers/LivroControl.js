document.addEventListener('DOMContentLoaded', async () => {
    const container = document.querySelector('.grid-livros');
    const isBiblioteca = window.location.pathname.toLowerCase().includes('biblioteca');

    if (!container || isBiblioteca) return;

    try {
        const books = await obterLivros();
        renderizarLivros(books.slice(0, 4), container);
    } catch (error) {
        console.error('Não foi possível carregar as obras da página inicial:', error);
        if (container.children.length === 0) {
            const status = document.createElement('p');
            status.className = 'status-livros';
            status.textContent = 'Não foi possível carregar as obras no momento.';
            container.appendChild(status);
        }
    }
});

function renderizarLivros(books, container) {
    if (typeof renderizarLivrosDaAPI === 'function') {
        renderizarLivrosDaAPI(books, container);
        return;
    }

    container.replaceChildren();
    for (const book of books) {
        const article = document.createElement('article');
        article.className = 'cartao-livro';
        const title = document.createElement('h3');
        title.className = 'titulo-livro';
        title.textContent = book.titulo || book.title || 'Sem título';
        const author = document.createElement('p');
        author.className = 'autor-livro';
        author.textContent = book.autor || 'Autor desconhecido';
        article.append(title, author);
        container.appendChild(article);
    }
}
