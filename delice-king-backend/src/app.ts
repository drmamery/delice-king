import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import rateLimit from "express-rate-limit";
import router from "./routes/index.js";
import { logger } from "./lib/logger.js";

const app: Express = express();

// ----------------------------------------------------------------
// Logging
// ----------------------------------------------------------------
app.use(pinoHttp({
  logger,
  serializers: {
    req(req) { return { id: req.id, method: req.method, url: req.url?.split("?")[0] }; },
    res(res) { return { statusCode: res.statusCode }; },
  },
}));

// ----------------------------------------------------------------
// CORS — restrict to known origins in production
// ----------------------------------------------------------------
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim())
  : true; // allow all in dev

app.use(cors({ origin: allowedOrigins, credentials: true }));

// ----------------------------------------------------------------
// Body parsing
// ----------------------------------------------------------------
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

// ----------------------------------------------------------------
// Global rate limiting
// ----------------------------------------------------------------
app.use(rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Trop de requêtes, réessayez dans quelques minutes." },
}));

// Stricter limit on auth-adjacent endpoints
app.use("/api/auth", rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: "Trop de tentatives d'authentification." },
}));

// ----------------------------------------------------------------
// Routes
// ----------------------------------------------------------------
app.use("/api", router);

export default app;
