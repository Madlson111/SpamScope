import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieSession from "cookie-session";
import mongoose from "mongoose";
import { analyzeRouter } from "./routes/analyze.js";
import { authRouter } from "./routes/auth.js";
import { meRouter } from "./routes/me.js";
import { extensionRouter } from "./routes/extension.js";
import { sessionUser } from "./middleware/sessionUser.js";
import { Analysis } from "./models/Analysis.js";

const app = express();
const PORT = process.env.PORT ?? 5001;
const MONGODB_URI =
  process.env.MONGODB_URI ?? "mongodb://localhost:27017/spamscope";

if (process.env.TRUST_PROXY === "1" || process.env.TRUST_PROXY === "true") {
  app.set("trust proxy", 1);
}

const envOrigins = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((o) => o.trim().replace(/\/$/, ""))
  .filter(Boolean);

const frontendUrl = process.env.FRONTEND_URL?.replace(/\/$/, "").trim();
if (frontendUrl) {
  envOrigins.push(frontendUrl);
}

const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:3000",
  "http://localhost:5000",
  "http://127.0.0.1:5173",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:5000",
  "https://spam-detection-gules.vercel.app",
  ...envOrigins,
];

app.use(
  cors({
    origin: (origin, callback) => {
      const normalized = origin?.replace(/\/$/, "") ?? "";
      const isExtension = !!origin && origin.startsWith("chrome-extension://");
      const allowed =
        !origin ||
        isExtension ||
        allowedOrigins.includes(origin) ||
        allowedOrigins.includes(normalized) ||
        allowedOrigins.some((o) => o.replace(/\/$/, "") === normalized);
      callback(null, allowed);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json());

/** Cross-site SPA + API on different hosts need SameSite=None; Secure or the session cookie is not sent on fetch/XHR. */
const sameSiteRaw = (process.env.SESSION_SAME_SITE ?? "lax").toLowerCase();
const sameSite: "lax" | "strict" | "none" =
  sameSiteRaw === "none" || sameSiteRaw === "strict" || sameSiteRaw === "lax"
    ? sameSiteRaw
    : "lax";
const sessionSecure =
  sameSite === "none" ? true : process.env.NODE_ENV === "production";

app.use(
  cookieSession({
    name: "spamscope-session",
    keys: [process.env.SESSION_SECRET ?? "spamscope-dev-secret-change-in-prod"],
    maxAge: 30 * 24 * 60 * 60 * 1000,
    sameSite,
    secure: sessionSecure,
    httpOnly: true,
  })
);

app.use(sessionUser);

try {
  await mongoose.connect(MONGODB_URI);
  console.log("MongoDB connected");

  // One-time safety: older versions created a UNIQUE index on `url` only (`url_1`).
  // That breaks caching by { url, maxComments, analysisMode } and causes E11000 dup key errors.
  try {
    const coll = mongoose.connection.collection("analyses");
    const indexes = await coll.indexes();
    const hasLegacyUrlOnlyUnique = indexes.some(
      (idx) => idx?.name === "url_1" && idx?.unique === true
    );
    if (hasLegacyUrlOnlyUnique) {
      await coll.dropIndex("url_1");
      console.log("Dropped legacy unique index analyses.url_1");
    }
  } catch (idxErr) {
    console.warn("Index migration skipped (non-fatal):", idxErr);
  }

  const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const stale = await Analysis.deleteMany({
    platform: "instagram",
    cachedAt: { $lt: oneDayAgo },
  });
  if (stale.deletedCount > 0) {
    console.log(`Cleared ${stale.deletedCount} stale Instagram analyses from cache`);
  }
} catch (err) {
  console.error("MongoDB connection error:", err);
  process.exit(1);
}

app.use("/api", analyzeRouter);
app.use("/api", extensionRouter);
app.use("/api/auth", authRouter);
app.use("/api/me", meRouter);

app.listen(PORT, () => {
  console.log(`SpamScope API listening on http://localhost:${PORT}`);
});
