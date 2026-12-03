import mongoose from "mongoose";
import { Queue, Worker, type Job } from "bullmq";
import { config } from "../config.js";
import {
  Workspace,
  WorkflowExecution,
  WorkflowVersion,
  Lead,
  User,
  LeadActivity,
  LeadAssignment,
  FollowUpTask,
  DemoMessage,
  Notification,
  AuditLog,
  Workflow,
} from "../models/index.js";
import {
  matchesConditions,
  type WorkflowInput,
} from "../../../../packages/shared/src/index.js";
import { emitEvent } from "./capture.js";
const redisUrl = new URL(config.redis);
export const connection = {
  host: redisUrl.hostname,
  port: Number(redisUrl.port || 6379),
  db: Number(redisUrl.pathname.slice(1) || 0),
  username: redisUrl.username || undefined,
  password: decodeURIComponent(redisUrl.password) || undefined,
  ...(redisUrl.protocol === "rediss:" ? { tls: {} } : {}),
  maxRetriesPerRequest: null,
};
const queueName = process.env.QUEUE_NAME || "leadflow-automation";
export const queue = new Queue(queueName, {
  connection: {
    ...connection,
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    connectTimeout: 2000,
  },
  defaultJobOptions: {
    attempts: 3,
    backoff: { type: "exponential", delay: 1000 },
    removeOnComplete: { age: 86400 },
    removeOnFail: { age: 86400 },
  },
});
queue.on("error", (e) => console.error("Queue connection:", e.message));
export async function dispatchOutbox() {
  const pending = await WorkflowExecution.find({ status: "queued" }).limit(100);
  for (const execution of pending) {
    const job = await queue.getJob(String(execution._id));
    if (job) {
      if ((await job.getState()) === "failed") {
        if (execution.manualReleased) await job.retry();
        else
          await WorkflowExecution.updateOne(
            { _id: execution._id, status: "queued" },
            {
              $set: {
                status: "failed",
                error:
                  job.failedReason ||
                  "Job failed before execution could be recorded.",
                finishedAt: new Date(),
              },
              $max: { attempts: job.attemptsMade },
            },
          );
      }
    } else
      await queue.add(
        "execute",
        { executionId: String(execution._id) },
        { jobId: String(execution._id) },
      );
  }
}
export async function runExecution(job: Job<{ executionId: string }>) {
  const id = job.data.executionId;
  let execution = await WorkflowExecution.findById(id);
  if (!execution || ["completed", "skipped"].includes(execution.status)) return;
  if (
    !(await Workspace.exists({
      _id: execution.workspace,
      active: true,
      expiresAt: { $gt: new Date() },
    }))
  )
    return;
  const version = await WorkflowVersion.findOne({
    _id: execution.version,
    workspace: execution.workspace,
  });
  await WorkflowExecution.updateOne(
    { _id: id },
    {
      $set: { status: "running", startedAt: new Date(), error: "" },
      $inc: { attempts: 1 },
    },
  );
  try {
    if (!version) throw new Error("Workflow version is unavailable");
    if (
      !matchesConditions(
        version.conditions.toObject() as WorkflowInput["conditions"],
        execution.snapshot as Record<string, unknown>,
        Boolean(execution.duplicate),
      )
    ) {
      await WorkflowExecution.updateOne(
        { _id: id },
        { $set: { status: "skipped", finishedAt: new Date() } },
      );
      return;
    }
    for (let index = 0; index < version.actions.length; index++) {
      const action = version.actions[index];
      // Deliberately fail after acknowledgement; a manual recovery reuses committed steps.
      execution = await WorkflowExecution.findById(id);
      if (!execution) return;
      if (
        execution.controlledFailure &&
        !execution.manualReleased &&
        index === Math.min(3, version.actions.length - 1)
      )
        throw new Error(
          "Controlled demo failure: downstream service temporarily unavailable. Safe to retry.",
        );
      await mongoose.connection.transaction(async (session) => {
        const run = await WorkflowExecution.findById(id).session(session);
        if (!run || run.steps.some((s) => s.index === index)) return;
        const active = await Workspace.findOne({
          _id: run.workspace,
          active: true,
          expiresAt: { $gt: new Date() },
        }).session(session);
        if (!active) return;
        const lead = await Lead.findOne({
          _id: run.lead,
          workspace: run.workspace,
        }).session(session);
        if (!lead) throw new Error("Lead is unavailable");
        const effectKey = `${id}-${index}`;
        let detail = "Lead record verified";
        if (action.type === "upsert" && action.value) {
          lead.message = action.value;
          detail = "Project brief updated on the canonical lead";
        }
        if (action.type === "assign") {
          const reps = await User.find({
            workspace: run.workspace,
            role: "rep",
          })
            .sort({ _id: 1 })
            .session(session);
          const user =
            action.value === "round_robin"
              ? reps.find((u) => String(u._id) === String(lead.assignee)) ||
                reps[active.roundRobin % reps.length]
              : reps.find((u) => String(u._id) === action.value);
          if (!user)
            throw new Error("Configured representative is unavailable");
          active.roundRobin++;
          await active.save({ session });
          lead.assignee = user._id;
          await FollowUpTask.updateMany(
            { workspace: run.workspace, lead: lead._id, completed: false },
            { $set: { assignee: user._id } },
            { session },
          );
          detail = `Assigned to ${user.name}`;
          await LeadAssignment.create(
            [{ workspace: run.workspace, lead: lead._id, user: user._id }],
            { session },
          );
          await DemoMessage.create(
            [
              {
                workspace: run.workspace,
                lead: lead._id,
                recipient: user.email,
                subject: `New lead assigned: ${lead.company}`,
                body: `${user.name}, you have a new ${lead.service} enquiry from ${lead.name}. Review their brief and start the conversation.`,
                kind: "assignment",
                effectKey,
              },
            ],
            { session },
          );
        }
        if (action.type === "status") {
          lead.stage = action.value as typeof lead.stage;
          detail = `Stage updated to ${action.value}`;
        }
        if (action.type === "task") {
          await FollowUpTask.create(
            [
              {
                workspace: run.workspace,
                lead: lead._id,
                assignee: lead.assignee,
                title: action.value || "Follow up with lead",
                dueAt: new Date(
                  Date.now() + (action.delayHours || 24) * 3_600_000,
                ),
                effectKey,
              },
            ],
            { session },
          );
          detail = "Follow-up task scheduled";
        }
        if (action.type === "acknowledge") {
          await DemoMessage.create(
            [
              {
                workspace: run.workspace,
                lead: lead._id,
                recipient: lead.email,
                subject: `Thanks for reaching out, ${lead.name.split(" ")[0]}`,
                body: `Hi ${lead.name.split(" ")[0]}, thanks for contacting Northstar Digital about ${lead.service.toLowerCase()}. We've received your enquiry and your dedicated specialist will follow up shortly. This acknowledgement is simulated and has not been sent externally.`,
                kind: "acknowledgement",
                effectKey,
              },
            ],
            { session },
          );
          if (!lead.firstResponseAt) lead.firstResponseAt = new Date();
          detail = "Acknowledgement recorded in demo inbox";
        }
        if (action.type === "notify") {
          await Notification.create(
            [
              {
                workspace: run.workspace,
                lead: lead._id,
                user: lead.assignee,
                text: action.value || "A new lead event needs your attention.",
              },
            ],
            { session },
          );
          detail = "Internal notification created";
        }
        lead.lastActivityAt = new Date();
        await lead.save({ session });
        await LeadActivity.create(
          [
            {
              workspace: run.workspace,
              lead: lead._id,
              kind: "automation",
              text: detail,
              effectKey,
            },
          ],
          { session },
        );
        run.steps.push({
          index,
          type: action.type,
          status: "completed",
          detail,
          completedAt: new Date(),
        });
        await run.save({ session });
      });
    }
    await WorkflowExecution.updateOne(
      { _id: id },
      { $set: { status: "completed", finishedAt: new Date(), error: "" } },
    );
  } catch (error) {
    const final = job.attemptsMade + 1 >= (job.opts.attempts || 3);
    await WorkflowExecution.updateOne(
      { _id: id },
      {
        $set: {
          status: final ? "failed" : "queued",
          error: (error as Error).message,
          ...(final ? { finishedAt: new Date() } : {}),
        },
      },
    );
    throw error;
  }
}
export function createWorker() {
  const worker = new Worker(queueName, runExecution, {
    connection,
    concurrency: 4,
  });
  worker.on("error", (e) =>
    console.error("Worker connection error:", e.message),
  );
  worker.on("failed", (_job, e) =>
    console.error("Execution attempt failed:", e.message),
  );
  return worker;
}
export async function scheduleEvents() {
  const tasks = await FollowUpTask.find({
    completed: false,
    notified: false,
    dueAt: { $lte: new Date() },
  }).limit(50);
  for (const task of tasks)
    await mongoose.connection.transaction(async (session) => {
      const current = await FollowUpTask.findOne({
        _id: task._id,
        notified: false,
        completed: false,
      }).session(session);
      if (
        !current ||
        !(await Workspace.exists({
          _id: task.workspace,
          active: true,
          expiresAt: { $gt: new Date() },
        }).session(session))
      )
        return;
      await emitEvent(
        String(task.workspace),
        String(task.lead),
        "followup_due",
        `due-${task._id}`,
        session,
      );
      await DemoMessage.create(
        [
          {
            workspace: task.workspace,
            lead: task.lead,
            kind: "followup",
            subject: "Follow-up is due",
            body: `Internal reminder: ${task.title}. No external message was sent.`,
            effectKey: `due-${task._id}`,
          },
        ],
        { session },
      );
      current.notified = true;
      await current.save({ session });
    });
  const flows = await Workflow.find({
    enabled: true,
    trigger: "inactive",
  }).limit(100);
  for (const flow of flows) {
    const leads = await Lead.find({
      workspace: flow.workspace,
      stage: { $nin: ["Won", "Lost"] },
      lastActivityAt: {
        $lt: new Date(Date.now() - flow.inactiveHours * 3_600_000),
      },
    }).limit(50);
    for (const lead of leads) {
      const key = `inactive-${lead._id}-${new Date().toISOString().slice(0, 10)}`;
      if (
        await WorkflowExecution.exists({
          workspace: flow.workspace,
          workflow: flow._id,
          eventKey: key,
        })
      )
        continue;
      await mongoose.connection
        .transaction(async (session) => {
          await emitEvent(
            String(flow.workspace),
            String(lead._id),
            "inactive",
            key,
            session,
          );
          await AuditLog.create(
            [
              {
                workspace: flow.workspace,
                action: "automation.inactive",
                target: String(lead._id),
              },
            ],
            { session },
          );
        })
        .catch((e) => {
          if (e.code !== 11000) throw e;
        });
    }
  }
}
