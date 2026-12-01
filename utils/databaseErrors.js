const CONNECTION_ERROR_CODES = new Set([
    'ECONNREFUSED',
    'ECONNRESET',
    'ETIMEDOUT',
    'ESOCKET',
    'ETIMEOUT',
    'ENOCONN',
    'ENOTOPEN',
    'ECONNCLOSED',
    'ELOGIN'
]);

function isDatabaseUnavailable(error) {
    let current = error;
    const inspected = new Set();

    while (current && !inspected.has(current)) {
        inspected.add(current);
        if (CONNECTION_ERROR_CODES.has(current.code)) {
            return true;
        }
        current = current.originalError || current.cause;
    }

    return false;
}

function canSafelyFallbackWrite(error) {
    if (!isDatabaseUnavailable(error)) return false;
    if (error.transactionPhase === 'connect' || error.transactionPhase === 'begin') return true;
    return error.transactionPhase === 'work' && error.rollbackSucceeded === true;
}

module.exports = { isDatabaseUnavailable, canSafelyFallbackWrite };
