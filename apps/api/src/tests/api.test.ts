import { beforeAll, afterAll, describe, it, expect } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { app } from "../app.js";
import { connectDB } from "../config.js";
import * as M from "../models/index.js";
import {
  queue,
  createWorker,
  dispatchOutbox,
  scheduleEvents,
} from "../services/automation.js";
import { capture } from "../services/capture.js";
import { leadInput } from "../../../../packages/shared/src/index.js";
const a = request.agent(app),
  b = request.agent(app);
const headers = { "X-LeadFlow": "1", Origin: "http://localhost:3300" };
const sample = (extra: Record<string, unknown> = {}) => ({
  name: "Jamie Rivers",
  email: `jamie.${crypto.randomUUID().slice(0, 8)}@example.com`,
  phone: "",
  company: "Meadow Labs",
  service: "Business automation",
  budgetCents: 1200000,
  message: "A fictional business enquiry.",
  source: "Website",
  ...extra,
});
let workspaceA = "",
  workspaceB = "";
let worker: ReturnType<typeof createWorker>;
const cleanupIds: string[] = [];
async function waitFor<T>(
  fn: () => Promise<T>,
  check: (v: T) => boolean,
  timeout = 20000,
) {
  const end = Date.now() + timeout;
  let value = await fn();
  while (!check(value) && Date.now() < end) {
    await new Promise((r) => setTimeout(r, 150));
    value = await fn();
  }
  expect(check(value), JSON.stringify(value)).toBe(true);
  return value;
}
beforeAll(async () => {
  await connectDB();
  await M.ensureIndexes();
  await queue.obliterate({ force: true });
  await a
    .post("/api/auth/demo")
    .set(headers)
    .send({ role: "admin" })
    .expect(201);
  await b
    .post("/api/auth/demo")
    .set(headers)
    .send({ role: "admin" })
    .expect(201);
  workspaceA = (await a.get("/api/auth/me")).body.workspace;
  workspaceB = (await b.get("/api/auth/me")).body.workspace;
  cleanupIds.push(workspaceA, workspaceB);
  worker = createWorker();
});
afterAll(async () => {
  await worker?.close();
  await queue.obliterate({ force: true });
  await queue.close();
  for (const model of M.tenantModels)
    await model.collection.deleteMany({
      workspace: {
        $in: cleanupIds.map((id) => new mongoose.Types.ObjectId(id)),
      },
    });
  await M.Workspace.deleteMany({ _id: { $in: cleanupIds } });
  await mongoose.disconnect();
});
describe("secure capture and database integrity", () => {
  it("requires sessions, origin protection, safe identifiers and strict validation", async () => {
    await request(app).get("/api/dashboard").expect(401);
    await a.post("/api/leads").send(sample()).expect(403);
    await a
      .post("/api/leads")
      .set({ ...headers, Origin: "https://untrusted.example" })
      .send(sample())
      .expect(403);
    await a.get("/api/leads/not-an-id").expect(400);
    await a
      .post("/api/leads")
      .set(headers)
      .set("Idempotency-Key", crypto.randomUUID())
      .send(sample({ budgetCents: 1.2 }))
      .expect(400);
    await a
      .post("/api/leads")
      .set(headers)
      .set("Idempotency-Key", crypto.randomUUID())
      .send(sample({ workspace: workspaceB }))
      .expect(400);
  });
  it("captures transactionally, replays idempotently, and rejects changed payloads", async () => {
    const input = sample();
    const key = crypto.randomUUID();
    const first = await a
      .post("/api/enquiries")
      .set(headers)
      .set("Idempotency-Key", key)
      .send(input)
      .expect(201);
    const second = await a
      .post("/api/enquiries")
      .set(headers)
      .set("Idempotency-Key", key)
      .send(input)
      .expect(201);
    expect(second.body.leadId).toBe(first.body.leadId);
    expect(second.body.replayed).toBe(true);
    await a
      .post("/api/enquiries")
      .set(headers)
      .set("Idempotency-Key", key)
      .send({ ...input, company: "Changed Co" })
      .expect(409);
    expect(
      await M.LeadActivity.countDocuments({
        workspace: workspaceA,
        lead: first.body.leadId,
        kind: "created",
      }),
    ).toBe(1);
  });
  it("deduplicates concurrent normalized emails and phones without losing history", async () => {
    const email = `parallel.${crypto.randomUUID().slice(0, 8)}@example.com`;
    const input = sample({ email, phone: "+1 (202) 555-0991" });
    const results = await Promise.all([
      capture(workspaceA, leadInput.parse(input), crypto.randomUUID()),
      capture(
        workspaceA,
        leadInput.parse({
          ...input,
          email: email.toUpperCase(),
          phone: "0012025550991",
        }),
        crypto.randomUUID(),
      ),
    ]);
    expect(results[0].leadId).toBe(results[1].leadId);
    expect(results.filter((v) => v.duplicate)).toHaveLength(1);
    expect(await M.Lead.countDocuments({ workspace: workspaceA, email })).toBe(
      1,
    );
    expect(
      await M.LeadActivity.countDocuments({
        workspace: workspaceA,
        lead: results[0].leadId,
      }),
    ).toBeGreaterThanOrEqual(2);
  });
  it("denies cross-workspace reads and changes, even with known identifiers", async () => {
    const own = await M.Lead.findOne({ workspace: workspaceA });
    await b.get(`/api/leads/${own!._id}`).expect(404);
    await b
      .patch(`/api/leads/${own!._id}`)
      .set(headers)
      .send({ stage: "Won" })
      .expect(404);
    const detail = await a.get(`/api/leads/${own!._id}`).expect(200);
    expect(detail.body.lead.name).toBe(own!.name);
    const response = await b.get("/api/leads?limit=100");
    expect(
      response.body.items.every(
        (l: { workspace: string }) => l.workspace === workspaceB,
      ),
    ).toBe(true);
  });
  it("supports searching, filtering, sorting and pagination with aggregation-backed totals", async () => {
    const response = await a
      .get("/api/leads?q=Cedar&limit=1&sort=budget")
      .expect(200);
    expect(response.body.total).toBe(1);
    expect(response.body.items[0].company).toBe("Cedar & Stone");
    const stats = await a.get("/api/analytics").expect(200);
    expect(stats.body.totals.total).toBe(
      await M.Lead.countDocuments({ workspace: workspaceA }),
    );
    expect(
      stats.body.pipeline.reduce(
        (s: number, v: { count: number }) => s + v.count,
        0,
      ),
    ).toBe(stats.body.totals.total);
  });
  it("validates the whole CSV before committing and reports duplicate outcomes", async () => {
    const csv =
      "name,email,phone,company,service,budgetCents,message\nSage Ellis,sage@example.com,,Sample Works,Web development,500000,Hello";
    await a
      .post("/api/imports")
      .set(headers)
      .set("Idempotency-Key", "csv-validation")
      .send({
        csv: csv + "\nBad,not-an-email,,Broken,Web development,500000,No",
      })
      .expect(400);
    expect(
      await M.Lead.exists({ workspace: workspaceA, email: "sage@example.com" }),
    ).toBeNull();
    const first = await a
      .post("/api/imports")
      .set(headers)
      .set("Idempotency-Key", "csv-success-01")
      .send({ csv })
      .expect(200);
    expect(first.body.results[0].duplicate).toBe(false);
    const second = await a
      .post("/api/imports")
      .set(headers)
      .set("Idempotency-Key", "csv-success-02")
      .send({ csv })
      .expect(200);
    expect(second.body.results[0].duplicate).toBe(true);
  });
  it("authenticates and rotates workspace-bound webhook keys", async () => {
    const rotated = await a
      .post("/api/settings/webhook-key")
      .set(headers)
      .send({})
      .expect(200);
    await request(app)
      .post(`/api/webhooks/${workspaceA}`)
      .set("X-Webhook-Key", "bad")
      .set("Idempotency-Key", "webhook-test-1")
      .send(sample())
      .expect(401);
    const input = sample();
    await request(app)
      .post(`/api/webhooks/${workspaceA}`)
      .set("X-Webhook-Key", rotated.body.key)
      .set("Idempotency-Key", "webhook-test-2")
      .send(input)
      .expect(202);
    await a.post("/api/settings/webhook-key").set(headers).send({}).expect(200);
    await request(app)
      .post(`/api/webhooks/${workspaceA}`)
      .set("X-Webhook-Key", rotated.body.key)
      .set("Idempotency-Key", "webhook-test-3")
      .send(input)
      .expect(401);
  });
});
describe("persistent automation and recovery", () => {
  it("executes real actions, records failure after bounded exponential retries, and recovers without duplicated effects", async () => {
    const response = await a
      .post("/api/enquiries")
      .set(headers)
      .set("Idempotency-Key", crypto.randomUUID())
      .send(sample({ controlledFailure: true }))
      .expect(201);
    const leadId = response.body.leadId;
    await dispatchOutbox();
    const run = await waitFor(
      () =>
        M.WorkflowExecution.findOne({
          workspace: workspaceA,
          lead: leadId,
          trigger: "enquiry",
        }),
      (v) => v?.status === "failed",
    );
    expect(run!.attempts).toBe(3);
    expect(run!.steps.map((v) => v.type)).toEqual([
      "upsert",
      "assign",
      "acknowledge",
    ]);
    expect(
      await M.DemoMessage.countDocuments({
        workspace: workspaceA,
        lead: leadId,
        kind: "acknowledgement",
      }),
    ).toBe(1);
    await a
      .post(`/api/executions/${run!._id}/retry`)
      .set(headers)
      .send({})
      .expect(202);
    await waitFor(
      () => M.WorkflowExecution.findById(run!._id),
      (v) => v?.status === "completed",
    );
    expect(
      await M.DemoMessage.countDocuments({
        workspace: workspaceA,
        lead: leadId,
        kind: "acknowledgement",
      }),
    ).toBe(1);
    expect(
      await M.FollowUpTask.countDocuments({
        workspace: workspaceA,
        lead: leadId,
      }),
    ).toBe(1);
    expect(
      await M.Notification.countDocuments({
        workspace: workspaceA,
        lead: leadId,
      }),
    ).toBe(1);
    await a
      .post(`/api/executions/${run!._id}/retry`)
      .set(headers)
      .send({})
      .expect(409);
  });
  it("keeps queued work while no worker is running, then resumes on worker restart", async () => {
    await worker.close();
    const response = await a
      .post("/api/enquiries")
      .set(headers)
      .set("Idempotency-Key", crypto.randomUUID())
      .send(sample())
      .expect(201);
    await dispatchOutbox();
    const run = await M.WorkflowExecution.findOne({
      workspace: workspaceA,
      lead: response.body.leadId,
      trigger: "enquiry",
    });
    expect(run!.status).toBe("queued");
    const persisted = await queue.getJob(String(run!._id));
    expect(await persisted!.getState()).toBe("waiting");
    worker = createWorker();
    await waitFor(
      () => M.WorkflowExecution.findById(run!._id),
      (v) => v?.status === "completed",
    );
  });
  it("rejects cycles and invalid workflow parameters and pins execution versions", async () => {
    const base = {
      name: "Qualification follow-up",
      description: "Create the next step on qualification.",
      enabled: true,
      trigger: "status_changed",
      conditions: [{ field: "stage", operator: "equals", value: "Qualified" }],
      actions: [
        { type: "task", value: "Prepare discovery brief", delayHours: 12 },
      ],
    };
    await a
      .post("/api/workflows")
      .set(headers)
      .send({ ...base, edges: [{ source: "a", target: "a" }] })
      .expect(400);
    await a
      .post("/api/workflows")
      .set(headers)
      .send({ ...base, actions: [{ type: "status", value: "Invalid" }] })
      .expect(400);
    const foreign = await M.User.findOne({
      workspace: workspaceB,
      role: "rep",
    });
    await a
      .post("/api/workflows")
      .set(headers)
      .send({
        ...base,
        actions: [{ type: "assign", value: String(foreign!._id) }],
      })
      .expect(400);
    const flow = await a
      .post("/api/workflows")
      .set(headers)
      .send(base)
      .expect(201);
    const lead = await M.Lead.findOne({ workspace: workspaceA, stage: "New" });
    await a
      .patch(`/api/leads/${lead!._id}`)
      .set(headers)
      .send({ stage: "Qualified" })
      .expect(200);
    await a
      .patch(`/api/workflows/${flow.body.id}`)
      .set(headers)
      .send({ ...base, name: "New version" })
      .expect(200);
    await dispatchOutbox();
    const run = await waitFor(
      () =>
        M.WorkflowExecution.findOne({
          workspace: workspaceA,
          workflow: flow.body.id,
        }),
      (v) => v?.status === "completed",
    );
    const version = await M.WorkflowVersion.findById(run!.version);
    expect(version!.version).toBe(1);
    expect(
      await M.FollowUpTask.exists({
        workspace: workspaceA,
        lead: lead!._id,
        title: "Prepare discovery brief",
      }),
    ).not.toBeNull();
  });
  it("generates due follow-ups once and records an internal reminder", async () => {
    const task = await M.FollowUpTask.findOneAndUpdate(
      { workspace: workspaceA, notified: false, completed: false },
      { $set: { dueAt: new Date(Date.now() - 1000) } },
      { new: true },
    );
    await scheduleEvents();
    await scheduleEvents();
    expect(
      await M.DemoMessage.countDocuments({
        workspace: workspaceA,
        effectKey: `due-${task!._id}`,
      }),
    ).toBe(1);
  });
});
describe("role-based permissions and audit", () => {
  it("limits representatives to assigned records and blocks privileged endpoints", async () => {
    const rep = await M.User.findOne({ workspace: workspaceA, role: "rep" });
    const otherLead = await M.Lead.findOne({
      workspace: workspaceA,
      assignee: { $ne: rep!._id },
    });
    await a
      .post("/api/auth/login")
      .set(headers)
      .send({ email: rep!.email, password: "incorrect" })
      .expect(401);
    await a
      .post("/api/auth/login")
      .set(headers)
      .send({ email: rep!.email, password: "LeadFlow-Demo-2026!" })
      .expect(200);
    const items = await a.get("/api/leads?limit=100").expect(200);
    expect(
      items.body.items.every(
        (v: { assignee: { _id: string } }) =>
          v.assignee?._id === String(rep!._id),
      ),
    ).toBe(true);
    await a.get(`/api/leads/${otherLead!._id}`).expect(404);
    await a
      .patch(`/api/leads/${otherLead!._id}`)
      .set(headers)
      .send({ stage: "Won" })
      .expect(404);
    await a.post("/api/imports").set(headers).send({ csv: "bad" }).expect(403);
    await a.post("/api/workflows").set(headers).send({}).expect(403);
    await a
      .post("/api/settings/reset")
      .set(headers)
      .send({ confirm: "RESET" })
      .expect(403);
    await a.get("/api/audit").expect(403);
    const own = items.body.items[0];
    await a
      .patch(`/api/leads/${own._id}`)
      .set(headers)
      .send({ assignee: String(rep!._id) })
      .expect(403);
    await a
      .patch(`/api/leads/${own._id}`)
      .set(headers)
      .send({ stage: "Contacted" })
      .expect(200);
    await a
      .post(`/api/leads/${own._id}/notes`)
      .set(headers)
      .send({ text: "Reached out with a fictional discovery agenda." })
      .expect(201);
    const stats = await a.get("/api/analytics");
    expect(stats.body.totals.total).toBe(
      await M.Lead.countDocuments({
        workspace: workspaceA,
        assignee: rep!._id,
      }),
    );
    await a
      .post("/api/auth/login")
      .set(headers)
      .send({ email: "admin@leadflow.demo", password: "LeadFlow-Demo-2026!" })
      .expect(200);
    const audit = await a.get("/api/audit").expect(200);
    expect(
      audit.body.some(
        (v: { action: string }) => v.action === "session.role_changed",
      ),
    ).toBe(true);
  });
});
describe("additional workflow and lifecycle boundaries", () => {
  it("previews conditions and executes only the selected saved workflow with lead updates", async () => {
    const flow = await a
      .post("/api/workflows")
      .set(headers)
      .send({
        name: "Sample brief update",
        description: "Test a pinned sequence",
        enabled: true,
        trigger: "created",
        conditions: [{ field: "source", operator: "equals", value: "Manual" }],
        actions: [
          { type: "upsert", value: "Updated fictional project brief." },
          { type: "status", value: "Qualified" },
        ],
      })
      .expect(201);
    const input = sample({ source: "Manual" });
    const preview = await a
      .post(`/api/workflows/${flow.body.id}/test`)
      .set(headers)
      .send({ sample: { ...input, source: "Website" }, execute: false })
      .expect(200);
    expect(preview.body.matched).toBe(false);
    const run = await a
      .post(`/api/workflows/${flow.body.id}/test`)
      .set(headers)
      .send({ sample: input, execute: true })
      .expect(202);
    await dispatchOutbox();
    await waitFor(
      () => M.WorkflowExecution.findById(run.body.executionId),
      (v) => v?.status === "completed",
    );
    const lead = await M.Lead.findById(run.body.leadId);
    expect(lead!.stage).toBe("Qualified");
    expect(lead!.message).toBe("Updated fictional project brief.");
    expect(
      await M.WorkflowExecution.countDocuments({
        workspace: workspaceA,
        lead: lead!._id,
      }),
    ).toBe(1);
  });
  it("creates and completes a scoped manual follow-up and rejects invalid dates/JSON", async () => {
    const lead = await M.Lead.findOne({ workspace: workspaceA });
    await a
      .post("/api/tasks")
      .set(headers)
      .send({
        lead: String(lead!._id),
        title: "Manual discovery follow-up",
        dueAt: new Date(Date.now() - 86400000).toISOString(),
      })
      .expect(400);
    const task = await a
      .post("/api/tasks")
      .set(headers)
      .send({
        lead: String(lead!._id),
        title: "Manual discovery follow-up",
        dueAt: new Date(Date.now() + 3600000).toISOString(),
      })
      .expect(201);
    await a
      .patch(`/api/tasks/${task.body.id}`)
      .set(headers)
      .send({ completed: true })
      .expect(200);
    expect((await M.FollowUpTask.findById(task.body.id))!.completed).toBe(true);
    await a
      .post("/api/leads")
      .set(headers)
      .set("Content-Type", "application/json")
      .send('{"broken":')
      .expect(400);
    const search = await a.get("/api/leads?q=.*").expect(200);
    expect(search.body.total).toBe(0);
  });
  it("dispatches inactivity once per day and evaluates service, source and assignee conditions", async () => {
    const lead = await M.Lead.findOne({
      workspace: workspaceA,
      stage: "Proposal",
    });
    await M.Lead.updateMany(
      { workspace: workspaceA },
      { $set: { lastActivityAt: new Date() } },
    );
    await M.Lead.updateOne(
      { _id: lead!._id },
      { $set: { lastActivityAt: new Date(Date.now() - 3 * 3_600_000) } },
    );
    const flow = await a
      .post("/api/workflows")
      .set(headers)
      .send({
        name: "Quiet opportunity reminder",
        enabled: true,
        trigger: "inactive",
        inactiveHours: 1,
        conditions: [
          { field: "service", operator: "equals", value: lead!.service },
          { field: "source", operator: "equals", value: lead!.source },
          {
            field: "assignee",
            operator: "equals",
            value: String(lead!.assignee),
          },
        ],
        actions: [{ type: "notify", value: "Revisit this quiet opportunity." }],
      })
      .expect(201);
    await scheduleEvents();
    await scheduleEvents();
    await dispatchOutbox();
    await waitFor(
      () =>
        M.WorkflowExecution.findOne({
          workspace: workspaceA,
          workflow: flow.body.id,
          lead: lead!._id,
        }),
      (v) => v?.status === "completed",
    );
    expect(
      await M.WorkflowExecution.countDocuments({
        workspace: workspaceA,
        workflow: flow.body.id,
        lead: lead!._id,
      }),
    ).toBe(1);
    expect(
      await M.Notification.countDocuments({
        workspace: workspaceA,
        lead: lead!._id,
        text: "Revisit this quiet opportunity.",
      }),
    ).toBe(1);
  });
  it("resets one workspace, revokes its prior sessions, and leaves other visitors untouched", async () => {
    const login = await a
      .post("/api/auth/login")
      .set(headers)
      .send({ email: "admin@leadflow.demo", password: "LeadFlow-Demo-2026!" })
      .expect(200);
    const oldCookie = String(login.headers["set-cookie"][0]).split(";")[0];
    await a
      .post("/api/settings/reset")
      .set(headers)
      .send({ confirm: "RESET" })
      .expect(200);
    const fresh = (await a.get("/api/auth/me").expect(200)).body.workspace;
    cleanupIds.push(fresh);
    expect(fresh).not.toBe(workspaceA);
    await request(app).get("/api/auth/me").set("Cookie", oldCookie).expect(401);
    expect((await b.get("/api/auth/me").expect(200)).body.workspace).toBe(
      workspaceB,
    );
    expect(await M.Lead.countDocuments({ workspace: fresh })).toBe(28);
    expect((await M.Workspace.findById(workspaceA))!.active).toBe(false);
  });
});
