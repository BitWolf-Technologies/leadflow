import mongoose from "mongoose";
import { connectDB } from "../config.js";
import { ensureIndexes, Migration } from "../models/index.js";
await connectDB();
await ensureIndexes();
await Migration.updateOne(
  { version: 1 },
  { $setOnInsert: { version: 1, appliedAt: new Date() } },
  { upsert: true },
);
console.log(
  "Migration 001: tenant indexes, effect keys and session TTL verified.",
);
await mongoose.disconnect();
