module.exports = function catalogAdminMiddleware(req, res, next) {
    const adminIds = (process.env.CATALOG_ADMIN_IDS || '')
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean);

    if (!req.user || !adminIds.includes(String(req.user.id))) {
        return res.status(403).json({ message: 'Apenas administradores configurados podem alterar o catálogo.' });
    }

    next();
};
