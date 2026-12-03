import mongoose from "mongoose";
import { connectDB } from "./config.js";
import {
  createWorker,
  dispatchOutbox,
  scheduleEvents,
  queue,
} from "./services/automation.js";
import { Workspace, tenantModels } from "./models/index.js";
await connectDB();
// Recover jobs whose process died before BullMQ could checkpoint final status. BullMQ handles its own stalled locks.
const worker = createWorker();
let ticking = false;
async function tick() {
  if (ticking) return;
  ticking = true;
  try {
    await dispatchOutbox();
    await scheduleEvents();
    const expired = await Workspace.find({
      expiresAt: { $lte: new Date() },
    }).limit(10);
    for (const w of expired) {
      await Workspace.updateOne({ _id: w._id }, { $set: { active: false } });
      for (const model of tenantModels)
        await model.collection.deleteMany({ workspace: w._id });
      await w.deleteOne();
    }
  } catch (e) {
    console.error("Dispatcher:", (e as Error).message);
  } finally {
    ticking = false;
  }
}
const timer = setInterval(() => void tick(), 2000);
await tick();
console.log("LeadFlow worker ready");
async function shutdown() {
  clearInterval(timer);
  await worker.close();
  while (ticking) await new Promise((r) => setTimeout(r, 50));
  await queue.close();
  await mongoose.disconnect();
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown());
process.on("SIGINT", () => void shutdown());
