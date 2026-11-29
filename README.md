Literaverse

Projeto acadêmico destinado à visibilidade de autores emergentes na área da literatura.

## Banco de dados local

O backend usa SQL Server e espera que a base `Literaverse` e suas tabelas já existam.

1. Abra `database/BDLiteraverse.sql` no SQL Server Management Studio e execute-o uma vez para criar a base e as tabelas.
2. Execute `database/CONSULTAS.sql` uma vez para inserir os dados iniciais. Esse script contém `INSERT`s e não deve ser executado novamente sobre os mesmos dados.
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
