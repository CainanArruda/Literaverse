# Literaverse

Projeto acadêmico destinado à visibilidade de autores emergentes na área da literatura.

## Banco de dados local

O backend usa SQL Server e espera que a base `Literaverse` e suas tabelas já existam.

1. Abra `database/BDLiteraverse.sql` no SQL Server Management Studio e execute-o para criar a base e as tabelas.
2. Execute `database/CONSULTAS.sql` para criar ou atualizar as stored procedures transacionais de autores, obras e leitores e executar as consultas de exemplo. As procedures usam `CREATE OR ALTER`, não inserem dados demonstrativos e o script pode ser executado novamente.
3. Edite `.env` na raiz deste projeto e preencha `DB_SERVER`, `DB_USER` e `DB_PASSWORD` com o host e um login do SQL Server que tenha acesso à base `Literaverse`. O arquivo `.env` é carregado a partir da pasta do backend, mesmo que `npm start` seja executado a partir da pasta externa.
4. Habilite TCP/IP para a instância no SQL Server Configuration Manager. Escolha somente uma forma de conexão:
   - **Porta TCP estática (recomendada quando já definida):** configure uma porta estática para a instância, limpe a porta dinâmica e reinicie o serviço SQL Server. Defina `DB_SERVER` somente como host e use `DB_PORT` com essa porta.
   - **Instância nomeada:** use `DB_SERVER` como host, defina `DB_INSTANCE=SQLEXPRESS` e habilite o serviço SQL Browser. Não defina `DB_PORT`.

   `PORT=3000` é somente a porta web e nunca deve ser usada em `DB_PORT`. Se `DB_PORT` estiver definido, ele tem precedência e as configurações de instância nomeada serão ignoradas com um aviso.
5. Instale as dependências e inicie o servidor:

```bash
npm install
npm start
```

Quando a conexão estiver funcionando, o site ficará disponível em `http://localhost:3000`. Se a conexão falhar, o servidor exibirá o erro do SQL Server e não abrirá a porta.

Use somente um processo por porta. Se `EADDRINUSE` aparecer, o servidor já está em execução nessa porta; reutilize-o ou encerre-o com `Ctrl+C` antes de iniciar outro. Para iniciar uma instância na porta alternativa 3001, use `npm run start:3001`. A paginação está disponível no mesmo servidor em `/Views/dados.html`; não precisa iniciar um servidor separado para ela.

O login do SQL Server precisa estar habilitado e o usuário configurado precisa ter permissões para consultar e alterar as tabelas usadas pela aplicação. O projeto não cria a base automaticamente ao iniciar; ela é criada pelo script `BDLiteraverse.sql`.

### Operações transacionais e modo de contingência

As operações de escrita da API usam transações SQL com isolamento `SERIALIZABLE`. Requerem autenticação Bearer. Escritas de autores e obras também exigem que o ID autenticado esteja listado em `CATALOG_ADMIN_IDS` no `.env` (IDs separados por vírgula); sem essa configuração, o acesso ao catálogo permanece negado:

- `POST`, `PUT /:id` e `DELETE /:id` em `/api/books` e `/api/authors`.
- `PUT` e `DELETE /api/users/profile`; o cadastro é `POST /api/auth/register`.

Os corpos de criação/edição usam os campos `titulo`, `descricao`, `sinopse`, `faixaEtaria`, `imagem` e `authorIds` para obras; `nome`, `email`, `anoNascimento` e `anoFalecimento` para autores. A exclusão de obra ou autor vinculado a rascunhos é recusada para preservar os rascunhos.

Se uma consulta SQL falhar, as listagens/detalhes de obras usam `database/books_fallback.json`, leitores e autenticação usam `database/users.json`, e a listagem de autores é derivada dos autores presentes no fallback de obras. A resposta indica fallback pelo cabeçalho `X-Data-Source: local-fallback`. Cadastro/edição/exclusão de leitores também podem usar `users.json` se a conexão/inicialização da transação falhar ou se uma falha durante a execução for seguida por rollback confirmado; a resposta inclui `storage: local-fallback`. Como `books_fallback.json` é somente uma cópia de leitura e não mantém IDs de autores relacionais, escritas de catálogo não são confirmadas offline e retornam HTTP 503. Sincronize os dados locais com o SQL Server antes de voltar à operação normal.
