"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.app = void 0;
require("./load-env");
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const routes_1 = require("./routes");
const connection_1 = require("./db/connection");
exports.app = (0, express_1.default)();
exports.app.use((0, cors_1.default)());
exports.app.use(express_1.default.json());
exports.app.get("/health", (_req, res) => {
    return res.json({
        status: "ok",
        service: "agri_backend",
        timestamp: new Date().toISOString(),
        database: (0, connection_1.isDatabaseEnabled)() ? "configured" : "disabled",
    });
});
exports.app.get("/health/db", async (_req, res) => {
    if (!(0, connection_1.isDatabaseEnabled)()) {
        return res.json({ status: "skipped", message: "No DATABASE_URL / DB_NAME" });
    }
    try {
        await (0, connection_1.pingDatabase)();
        return res.json({ status: "ok" });
    }
    catch (error) {
        return res.status(503).json({
            status: "error",
            message: error.message,
        });
    }
});
exports.app.use("/api", routes_1.apiRouter);
exports.app.use((_req, res) => {
    return res.status(404).json({ message: "Route not found" });
});
