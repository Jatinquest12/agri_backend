import "./load-env";
import cors from "cors";
import express from "express";
import { apiRouter } from "./routes";
import { isDatabaseEnabled, pingDatabase } from "./db/connection";

export const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  return res.json({
    status: "ok",
    service: "agri_backend",
    timestamp: new Date().toISOString(),
    database: isDatabaseEnabled() ? "configured" : "disabled",
  });
});

app.get("/health/db", async (_req, res) => {
  if (!isDatabaseEnabled()) {
    return res.json({ status: "skipped", message: "No DATABASE_URL / DB_NAME" });
  }
  try {
    await pingDatabase();
    return res.json({ status: "ok" });
  } catch (error) {
    return res.status(503).json({
      status: "error",
      message: (error as Error).message,
    });
  }
});

app.use("/api", apiRouter);

app.use((_req, res) => {
  return res.status(404).json({ message: "Route not found" });
});
