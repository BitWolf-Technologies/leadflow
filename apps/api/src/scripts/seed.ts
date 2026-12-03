import mongoose from "mongoose";
import { connectDB } from "../config.js";
import { ensureIndexes } from "../models/index.js";
import { seedWorkspace } from "../services/seed.js";
await connectDB();
await ensureIndexes();
const w = await seedWorkspace();
console.log(
  `Fictional workspace seeded: ${w._id}. Use Try live demo to create a browser session in its own workspace.`,
);
await mongoose.disconnect();
