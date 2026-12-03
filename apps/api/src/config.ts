import "dotenv/config";
import mongoose from "mongoose";
if (
  process.env.NODE_ENV === "production" &&
  (!process.env.MONGODB_URI || !process.env.REDIS_URL)
)
  throw new Error("Production requires MONGODB_URI and REDIS_URL.");
export const config = {
  port: Number(process.env.PORT || 4300),
  mongo:
    process.env.MONGODB_URI ||
    "mongodb://127.0.0.1:27019/leadflow?replicaSet=leadflow",
  redis: process.env.REDIS_URL || "redis://127.0.0.1:6381",
  origin:
    process.env.WEB_ORIGIN ||
    (process.env.WEB_HOST
      ? `https://${process.env.WEB_HOST}`
      : "http://localhost:3300"),
  production: process.env.NODE_ENV === "production",
  password: process.env.DEMO_PASSWORD || "LeadFlow-Demo-2026!",
};
export async function connectDB() {
  await mongoose.connect(config.mongo, { autoIndex: false });
}
