USE Literaverse;
GO

SET XACT_ABORT ON;
GO

CREATE OR ALTER PROCEDURE dbo.usp_Autor_Inserir
    @nome_autor VARCHAR(100),
    @email_autor VARCHAR(100) = NULL,
    @ano_nascimento INT = NULL,
    @ano_falecimento INT = NULL,
    @id_autor INT OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO Autor (nome_autor, email_autor, ano_nascimento, ano_falecimento)
        VALUES (@nome_autor, @email_autor, @ano_nascimento, @ano_falecimento);
        SET @id_autor = CONVERT(INT, SCOPE_IDENTITY());

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_Autor_Atualizar
    @id_autor INT,
    @nome_autor VARCHAR(100),
    @email_autor VARCHAR(100),
    @ano_nascimento INT,
    @ano_falecimento INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE Autor
        SET nome_autor = @nome_autor,
            email_autor = @email_autor,
            ano_nascimento = @ano_nascimento,
            ano_falecimento = @ano_falecimento
        WHERE id_autor = @id_autor;

        IF @@ROWCOUNT = 0 THROW 51001, N'Autor não encontrado.', 1;
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_Autor_Excluir
    @id_autor INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM Autor WITH (UPDLOCK, HOLDLOCK) WHERE id_autor = @id_autor)
            THROW 51002, N'Autor não encontrado.', 1;
        IF EXISTS (SELECT 1 FROM Rascunho WHERE id_autor = @id_autor)
            THROW 51003, N'Autor vinculado a rascunhos não pode ser excluído.', 1;

        DELETE FROM Escrever WHERE id_autor = @id_autor;
        DELETE FROM Autor WHERE id_autor = @id_autor;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_Obra_Inserir
    @id_obra INT,
    @nome_obra VARCHAR(255),
    @descricao_obra VARCHAR(MAX) = NULL,
    @sinopse VARCHAR(MAX) = NULL,
    @faixa_etaria INT = 0,
    @capa_url VARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO Obra (id_obra, nome_obra, descricao_obra, sinopse, faixa_etaria, capa_url)
        VALUES (@id_obra, @nome_obra, @descricao_obra, @sinopse, @faixa_etaria, @capa_url);

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_Obra_Atualizar
    @id_obra INT,
    @nome_obra VARCHAR(255),
    @descricao_obra VARCHAR(MAX),
    @sinopse VARCHAR(MAX),
    @faixa_etaria INT,
    @capa_url VARCHAR(500)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE Obra
        SET nome_obra = @nome_obra,
            descricao_obra = @descricao_obra,
            sinopse = @sinopse,
            faixa_etaria = @faixa_etaria,
            capa_url = @capa_url
        WHERE id_obra = @id_obra;

        IF @@ROWCOUNT = 0 THROW 51011, N'Obra não encontrada.', 1;
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_Obra_Excluir
    @id_obra INT
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM Obra WITH (UPDLOCK, HOLDLOCK) WHERE id_obra = @id_obra)
            THROW 51012, N'Obra não encontrada.', 1;
        IF EXISTS (SELECT 1 FROM Rascunho WHERE id_obra = @id_obra)
            THROW 51013, N'Obra vinculada a rascunhos não pode ser excluída.', 1;

        DELETE FROM Ler WHERE id_obra = @id_obra;
        DELETE FROM Obra_genero WHERE id_obra = @id_obra;
        DELETE FROM Escrever WHERE id_obra = @id_obra;
        DELETE FROM Obra WHERE id_obra = @id_obra;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_Leitor_Inserir
    @id_leitor VARCHAR(50),
    @nome_leitor VARCHAR(100),
    @usuario_leitor VARCHAR(50),
    @email_leitor VARCHAR(100),
    @senha_leitor VARCHAR(255),
    @data_nascimento DATE = NULL,
    @foto_perfil VARCHAR(500) = NULL
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        INSERT INTO Leitor (id_leitor, nome_leitor, usuario_leitor, email_leitor,
                            senha_leitor, data_nascimento, foto_perfil)
        VALUES (@id_leitor, @nome_leitor, @usuario_leitor, @email_leitor,
                @senha_leitor, @data_nascimento, @foto_perfil);

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_Leitor_Atualizar
    @id_leitor VARCHAR(50),
    @nome_leitor VARCHAR(100),
    @usuario_leitor VARCHAR(50),
    @email_leitor VARCHAR(100),
    @senha_leitor VARCHAR(255),
    @data_nascimento DATE,
    @foto_perfil VARCHAR(500)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        UPDATE Leitor
        SET nome_leitor = @nome_leitor,
            usuario_leitor = @usuario_leitor,
            email_leitor = @email_leitor,
            senha_leitor = @senha_leitor,
            data_nascimento = @data_nascimento,
            foto_perfil = @foto_perfil
        WHERE id_leitor = @id_leitor;

        IF @@ROWCOUNT = 0 THROW 51021, N'Leitor não encontrado.', 1;
        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

CREATE OR ALTER PROCEDURE dbo.usp_Leitor_Excluir
    @id_leitor VARCHAR(50)
AS
BEGIN
    SET NOCOUNT ON;
    SET XACT_ABORT ON;

    BEGIN TRY
        BEGIN TRANSACTION;

        IF NOT EXISTS (SELECT 1 FROM Leitor WITH (UPDLOCK, HOLDLOCK) WHERE id_leitor = @id_leitor)
            THROW 51022, N'Leitor não encontrado.', 1;

        DELETE FROM Ler WHERE id_leitor = @id_leitor;
        DELETE FROM Leitor WHERE id_leitor = @id_leitor;

        COMMIT TRANSACTION;
    END TRY
    BEGIN CATCH
        IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
        THROW;
    END CATCH;
END;
GO

-- Exemplos de uso, com valores fornecidos pelo chamador:
-- DECLARE @novoIdAutor INT;
-- EXEC dbo.usp_Autor_Inserir @nome_autor = @nome, @id_autor = @novoIdAutor OUTPUT;
-- EXEC dbo.usp_Autor_Atualizar @id_autor = @id, @nome_autor = @nome, @email_autor = @email, @ano_nascimento = @nascimento, @ano_falecimento = @falecimento;
-- EXEC dbo.usp_Autor_Excluir @id_autor = @id;
-- EXEC dbo.usp_Obra_Inserir @id_obra = @id, @nome_obra = @titulo;
-- EXEC dbo.usp_Obra_Atualizar @id_obra = @id, @nome_obra = @titulo, @descricao_obra = @descricao, @sinopse = @sinopse, @faixa_etaria = @idade, @capa_url = @capa;
-- EXEC dbo.usp_Obra_Excluir @id_obra = @id;
-- EXEC dbo.usp_Leitor_Inserir @id_leitor = @id, @nome_leitor = @nome, @usuario_leitor = @usuario, @email_leitor = @email, @senha_leitor = @hash;
-- EXEC dbo.usp_Leitor_Atualizar @id_leitor = @id, @nome_leitor = @nome, @usuario_leitor = @usuario, @email_leitor = @email, @senha_leitor = @hash, @data_nascimento = @nascimento, @foto_perfil = @foto;
-- EXEC dbo.usp_Leitor_Excluir @id_leitor = @id;
GO

SELECT
    O.id_obra AS [ID Obra],
    O.nome_obra AS [Título da Obra],
    O.faixa_etaria AS [Classificação],
    A.nome_autor AS [Autor],
    A.ano_nascimento AS [Nascimento],
    A.ano_falecimento AS [Falecimento]
FROM Obra O
JOIN Escrever E ON O.id_obra = E.id_obra
JOIN Autor A ON E.id_autor = A.id_autor
ORDER BY O.nome_obra;
GO

SELECT
    A.id_autor AS [ID Autor],
    A.nome_autor AS [Nome do Autor],
    COUNT(E.id_obra) AS [Total de Obras Cadastradas]
FROM Autor A
LEFT JOIN Escrever E ON A.id_autor = E.id_autor
GROUP BY A.id_autor, A.nome_autor
ORDER BY [Total de Obras Cadastradas] DESC, A.nome_autor;
GO

SELECT
    O.nome_obra AS [Obra],
    A.nome_autor AS [Autor]
FROM Obra O
JOIN Escrever E ON O.id_obra = E.id_obra
JOIN Autor A ON E.id_autor = A.id_autor
WHERE A.nome_autor LIKE N'%Machado de Assis%';
GO

DECLARE @offset INT = 0;
DECLARE @limit INT = 3;

WITH PaginatedWorks AS (
    SELECT id_obra
    FROM Obra
    ORDER BY nome_obra, id_obra
    OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
)
SELECT
    o.id_obra AS id,
    o.nome_obra AS titulo,
    o.descricao_obra AS descricao,
    o.faixa_etaria AS faixaEtaria,
    a.nome_autor AS nomeAutor
FROM PaginatedWorks p
JOIN Obra o ON o.id_obra = p.id_obra
LEFT JOIN Escrever e ON e.id_obra = o.id_obra
LEFT JOIN Autor a ON a.id_autor = e.id_autor
ORDER BY o.nome_obra, o.id_obra, a.nome_autor;
GO

