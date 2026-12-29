const express = require("express");

function createAuthRouter(verifyJwt, authController) {
    const router = express.Router();

    router.post("/login", authController.login);
    router.get("/session", verifyJwt, authController.getSession);

    return router;
}

module.exports = { createAuthRouter };
