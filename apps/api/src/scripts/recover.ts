import mongoose from "mongoose";
import { connectDB } from "../config.js";
import { WorkflowExecution, AuditLog } from "../models/index.js";
if (process.env.RECOVERY_CONFIRM !== "REQUEUE_INTERRUPTED_EXECUTIONS")
  throw new Error(
    "Stop all workers, verify the configured database, then set RECOVERY_CONFIRM=REQUEUE_INTERRUPTED_EXECUTIONS.",
  );
await connectDB();
const interrupted = await WorkflowExecution.find({ status: "running" }).select(
  "_id workspace",
);
await mongoose.connection.transaction(async (session) => {
  await WorkflowExecution.updateMany(
    { status: "running" },
    {
      $set: {
        status: "queued",
        error: "Operator reconciled execution after broker recovery.",
      },
    },
    { session },
  );
  if (interrupted.length)
    await AuditLog.create(
      interrupted.map((v) => ({
        workspace: v.workspace,
        action: "execution.operator_requeued",
        target: String(v._id),
        detail: "Broker recovery; committed step checkpoints preserved.",
      })),
      { session, ordered: true },
    );
});
console.log(
  `Requeued ${interrupted.length} interrupted executions. Completed effects were preserved.`,
);
await mongoose.disconnect();
