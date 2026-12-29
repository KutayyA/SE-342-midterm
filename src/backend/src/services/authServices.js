const jwt = require("jsonwebtoken");
const pool = require("../db");

class UserNotFoundError extends Error {
    constructor(message = "No account was found for this email") {
        super(message);
        this.name = "UserNotFoundError";
        this.statusCode = 404;
    }
}

const LoginUser = async ({ mail }) => {
    const email = typeof mail === "string" ? mail.trim().toLowerCase() : "";
    if (!email) {
        const error = new Error("Email is required");
        error.statusCode = 400;
        throw error;
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
        const error = new Error("JWT_SECRET is not configured");
        error.statusCode = 500;
        throw error;
    }

    const accounts = [
        {
            table: "CUSTOMER",
            id: "cu_id",
            email: "cu_mail",
            role: "CUSTOMER",
            idClaim: "customerId",
        },
        {
            table: "TECHNICIAN",
            id: "tech_id",
            email: "tech_mail",
            role: "TECHNICIAN",
            idClaim: "technicianId",
        },
        {
            table: "COORDINATOR",
            id: "co_id",
            email: "co_mail",
            role: "COORDINATOR",
            idClaim: "coordinatorId",
        },
    ];

    for (const account of accounts) {
        const { rows } = await pool.query(
            `SELECT ${account.id} AS id, ${account.email} AS email
             FROM ${account.table}
             WHERE LOWER(${account.email}) = $1
             LIMIT 1`,
            [email]
        );

        if (rows.length === 0) continue;

        const user = {
            id: rows[0].id,
            [account.idClaim]: rows[0].id,
            email: rows[0].email,
            role: account.role,
        };
        const token = jwt.sign(user, secret, { expiresIn: "24h" });
        return { token, user };
    }

    throw new UserNotFoundError();
};

module.exports = { LoginUser, UserNotFoundError };
