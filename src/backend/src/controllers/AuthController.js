const { LoginUser } = require("../services/authServices");

function createAuthController() {
    const login = async (req, res, next) => {
        try {
            const result = await LoginUser({ mail: req.body?.email });
            return res.status(200).json({ data: result });
        } catch (err) {
            if (err.statusCode) {
                return res.status(err.statusCode).json({ error: err.message });
            }
            return next(err);
        }
    };

    const getSession = (req, res) => {
        return res.status(200).json({ data: { user: req.user } });
    };

    return { login, getSession };
}

module.exports = { createAuthController };
