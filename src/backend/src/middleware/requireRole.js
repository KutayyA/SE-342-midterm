function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const roles = Array.isArray(req.user?.roles)
      ? req.user.roles
      : [req.user?.role].filter(Boolean);

    const hasRole = allowedRoles.some((role) => roles.includes(role));
    if (!hasRole) {
      return res.status(403).json({ error: 'Forbidden for current role' });
    }
    return next();
  };
}

module.exports = { requireRole };