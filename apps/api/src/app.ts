import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { ZodError } from "zod";
import mongoose from "mongoose";
import router from "./routes/index.js";
import { config } from "./config.js";
import { HttpError } from "./utils.js";
import { queue } from "./services/automation.js";
export const app = express();
app.disable("x-powered-by");
if (process.env.TRUST_PROXY === "true") app.set("trust proxy", 1);
app.use(helmet());
app.use(cors({ origin: config.origin, credentials: true }));
app.use(express.json({ limit: "150kb" }));
app.use(cookieParser());
app.use(
  "/api",
  rateLimit({
    windowMs: 60_000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: "Too many requests. Please wait a minute." },
  }),
);
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    !req.path.startsWith("/webhooks/")
  ) {
    const origin = req.get("Origin");
    if (req.get("X-LeadFlow") !== "1" || (origin && origin !== config.origin))
      throw new HttpError(403, "Request origin could not be verified.");
  }
  next();
});
app.get("/api/health", async (_req, res) => {
  let redis = false;
  try {
    await queue.getJobCounts();
    redis = true;
  } catch {
    /* health reports dependency availability */
  }
  const ready = mongoose.connection.readyState === 1 && redis;
  res.status(ready ? 200 : 503).json({
    status: ready ? "ready" : "unavailable",
    database: mongoose.connection.readyState === 1,
    queue: redis,
  });
});
app.use("/api", router);
app.use((_req, _res) => {
  throw new HttpError(404, "Endpoint not found.");
});
app.use(
  (
    err: Error,
    req: express.Request,
    res: express.Response,
    _next: express.NextFunction,
  ) => {
    if (err instanceof ZodError) {
      res.status(400).json({
        error: "Validation failed",
        issues: err.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      });
      return;
    }
    if (err instanceof SyntaxError && "body" in err) {
      res.status(400).json({ error: "Invalid JSON body." });
      return;
    }
    const status =
      err instanceof HttpError
        ? err.status
        : (err as { code?: number }).code === 11000
          ? 409
          : (err as { status?: number }).status === 413
            ? 413
            : 500;
    if (status === 500)
      console.error("API error", req.method, req.path, err.message);
    res.status(status).json({
      error:
        status === 500
          ? "An unexpected error occurred. Please try again."
          : status === 409 && !(err instanceof HttpError)
            ? "This record already exists."
            : err.message,
    });
  },
);
