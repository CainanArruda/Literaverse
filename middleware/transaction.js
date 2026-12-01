function createTransactionMiddleware(database) {
    const connection = database || require('../database/connections');

    return function transactionMiddleware(req, res, next) {
        let transactionInProgress = false;

        req.withTransaction = async (work) => {
            if (typeof work !== 'function') {
                throw new TypeError('A transação exige uma função de trabalho.');
            }
            if (transactionInProgress) {
                throw new Error('Já existe uma transação ativa nesta requisição.');
            }

            transactionInProgress = true;
            let transaction;
            let transactionStarted = false;
            let transactionPhase = 'connect';

            try {
                const pool = await connection.getPool();
                transaction = new connection.sql.Transaction(pool);
                transactionPhase = 'begin';
                await transaction.begin(connection.sql.ISOLATION_LEVEL.SERIALIZABLE);
                transactionStarted = true;

                transactionPhase = 'work';
                const result = await work(transaction);
                transactionPhase = 'commit';
                await transaction.commit();
                transactionStarted = false;
                return result;
            } catch (error) {
                if (error && typeof error === 'object') {
                    error.transactionPhase = transactionPhase;
                }
                if (transactionStarted) {
                    try {
                        await transaction.rollback();
                        if (error && typeof error === 'object') {
                            error.rollbackSucceeded = true;
                        }
                    } catch (rollbackError) {
                        if (error && typeof error === 'object') {
                            error.rollbackSucceeded = false;
                        }
                        console.error('[Database] Erro ao reverter transação:', rollbackError);
                    }
                }
                throw error;
            } finally {
                transactionInProgress = false;
            }
        };

        next();
    };
}

let defaultMiddleware;
function transactionMiddleware(req, res, next) {
    if (!defaultMiddleware) {
        defaultMiddleware = createTransactionMiddleware();
    }
    return defaultMiddleware(req, res, next);
}

module.exports = transactionMiddleware;
module.exports.createTransactionMiddleware = createTransactionMiddleware;

