require("dotenv").config();


const express = require("express");
const path = require("path");
const pool = require("./db");
const { verifyJwt } = require("./middleware/verifyJwt");

const { createAuthRouter } = require("./routes/AuthRoutes");
const { createCustomerRouter } = require("./routes/CustomerRoutes");
const { createTechnicianRouter } = require("./routes/TechnicianRoutes");
const { createCoordinatorRouter } = require("./routes/CoordinatorRoutes");

const {
    createTechnicianController,
} = require("./controllers/TechnicianController");
const {
    createCoordinatorController,
} = require("./controllers/CoordinatorController");
const { createAuthController } = require("./controllers/AuthController");

const app = express();
app.use(express.json());
app.use(express.static(path.resolve(__dirname, "../../frontend")));

// Health check (also verifies DB pool connectivity)
app.get("/health", async (req, res, next) => {
    try {
        await pool.query("SELECT 1");
        res.status(200).json({ status: "ok" });
    } catch (err) {
        next(err);
    }
});

async function start() {
    const { createTechnicianService } = require("./services/TechnicianService.js");
    const { createCoordinatorService } = require("./services/CoordinatorService.js");

    const technicianService = createTechnicianService(pool);
    const coordinatorService = createCoordinatorService(pool);

    const technicianController = createTechnicianController(technicianService);
    const coordinatorController =
        createCoordinatorController(coordinatorService);

    app.use("/api/auth", createAuthRouter(verifyJwt, createAuthController()));
    app.use("/api/customer", createCustomerRouter(verifyJwt));
    app.use(
        "/api/technician",
        createTechnicianRouter(verifyJwt, technicianController)
    );
    app.use(
        "/api/coordinator",
        createCoordinatorRouter(verifyJwt, coordinatorController)
    );

    // 404 fallback
    app.use((req, res) => {
        res.status(404).json({ error: "Not found" });
    });

    // Centralized error handler
    app.use((err, req, res, next) => {
        console.error(err);
        const status = err.status || err.statusCode || 500;
        res.status(status).json({
            error: status === 500 ? "Internal server error" : err.message,
        });
    });

    const port = Number(process.env.PORT) || 3000;
    app.listen(port, () => {
        console.log(`App Running on port ${port}`);
    });
}

start().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
});
