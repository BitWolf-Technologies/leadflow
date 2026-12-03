import mongoose from "mongoose";
import { app } from "./app.js";
import { config, connectDB } from "./config.js";
import { queue } from "./services/automation.js";
if (
  config.production &&
  ((!process.env.WEB_ORIGIN && !process.env.WEB_HOST) ||
    !config.origin.startsWith("https://") ||
    new URL(config.origin).origin !== config.origin)
)
  throw new Error(
    "Production WEB_ORIGIN must be an exact HTTPS origin without a trailing slash.",
  );
await connectDB();
const server = app.listen(config.port, "0.0.0.0", () =>
  console.log(`LeadFlow API listening on ${config.port}`),
);
async function shutdown() {
  server.close(async () => {
    await queue.close();
    await mongoose.disconnect();
    process.exit(0);
  });
}
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
