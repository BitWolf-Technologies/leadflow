import type { Request, Response } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import { parse } from "csv-parse/sync";
import * as M from "../models/index.js";
import { capture, emitEvent } from "../services/capture.js";
import { hash, secret, HttpError } from "../utils.js";
import { scope } from "../middleware/auth.js";
import {
  leadInput,
  stages,
  cleanText,
} from "../../../../packages/shared/src/index.js";
import { audit } from "./common.js";
import { visibleLeadIds } from "./common.js";
import { pageSchema } from "../validators/index.js";

export async function team(req: Request, res: Response) {
  res.json(
    await M.User.find({ workspace: req.auth.workspace }).select(
      "name email role color",
    ),
  );
}

export async function leads(req: Request, res: Response) {
  const p = pageSchema.parse(req.query);
  const escaped = p.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const filter = {
    ...scope(req),
    ...(p.stage ? { stage: p.stage } : {}),
    ...(p.source ? { source: p.source } : {}),
    ...(p.q
      ? {
          $or: ["name", "company", "email"].map((k) => ({
            [k]: { $regex: escaped, $options: "i" },
          })),
        }
      : {}),
  };
  const sort = {
    newest: "-createdAt",
    oldest: "createdAt",
    budget: "-budgetCents",
    name: "name",
  }[p.sort];
  const [items, total] = await Promise.all([
    M.Lead.find(filter)
      .sort(sort)
      .skip((p.page - 1) * p.limit)
      .limit(p.limit)
      .populate("assignee", "name color"),
    M.Lead.countDocuments(filter),
  ]);
  res.json({ items, total, page: p.page, pages: Math.ceil(total / p.limit) });
}

export async function leadDetail(req: Request, res: Response) {
  const lead = await M.Lead.findOne({
    ...scope(req),
    _id: req.params.id,
  }).populate("assignee", "name color");
  if (!lead) throw new HttpError(404, "Lead not found.");
  const [activities, tasks, assignments] = await Promise.all([
    M.LeadActivity.find({ workspace: req.auth.workspace, lead: lead._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate("actor", "name"),
    M.FollowUpTask.find({ workspace: req.auth.workspace, lead: lead._id }).sort(
      { dueAt: 1 },
    ),
    M.LeadAssignment.find({ workspace: req.auth.workspace, lead: lead._id })
      .sort({ createdAt: -1 })
      .populate("user", "name"),
  ]);
  res.json({ lead, activities, tasks, assignments });
}

export async function createLead(req: Request, res: Response) {
  const { controlledFailure, ...body } = z
    .object({
      ...leadInput.shape,
      controlledFailure: z.boolean().default(false),
    })
    .strict()
    .parse(req.body);
  if (controlledFailure && req.auth.role === "rep")
    throw new HttpError(
      403,
      "Only managers can run controlled failure scenarios.",
    );
  const key = z.string().min(8).max(100).parse(req.get("Idempotency-Key"));
  const result = await capture(
    req.auth.workspace,
    body,
    key,
    req.auth.user,
    controlledFailure,
  );
  res.status(result.duplicate ? 200 : 201).json(result);
}

export async function webhook(req: Request, res: Response) {
  const key = req.get("X-Webhook-Key");
  if (!key || key.length > 128)
    throw new HttpError(401, "Invalid webhook key.");
  const workspace = await M.Workspace.findOne({
    _id: req.params.workspace,
    active: true,
    expiresAt: { $gt: new Date() },
    webhookHash: hash(key),
  });
  if (!workspace) throw new HttpError(401, "Invalid webhook key.");
  const idempotency = z
    .string()
    .min(8)
    .max(100)
    .parse(req.get("Idempotency-Key"));
  const result = await capture(
    String(workspace._id),
    { ...leadInput.parse(req.body), source: "Webhook" },
    idempotency,
  );
  res.status(202).json(result);
}

export async function updateLead(req: Request, res: Response) {
  const input = z
    .object({
      stage: z.enum(stages).optional(),
      assignee: z
        .string()
        .regex(/^[a-f\d]{24}$/i)
        .optional(),
    })
    .strict()
    .refine((v) => Object.keys(v).length > 0, "Provide a stage or assignee")
    .parse(req.body);
  if (input.assignee && req.auth.role === "rep")
    throw new HttpError(403, "Only managers can assign leads.");
  await mongoose.connection.transaction(async (session) => {
    const lead = await M.Lead.findOne({
      ...scope(req),
      _id: req.params.id,
    }).session(session);
    if (!lead) throw new HttpError(404, "Lead not found.");
    if (input.assignee) {
      const user = await M.User.findOne({
        _id: input.assignee,
        workspace: req.auth.workspace,
        role: "rep",
      }).session(session);
      if (!user)
        throw new HttpError(
          400,
          "Choose a sales representative in this workspace.",
        );
      lead.assignee = user._id;
      await M.LeadAssignment.create(
        [
          {
            workspace: req.auth.workspace,
            lead: lead._id,
            user: user._id,
            actor: req.auth.user,
          },
        ],
        { session },
      );
      await M.FollowUpTask.updateMany(
        { workspace: req.auth.workspace, lead: lead._id, completed: false },
        { $set: { assignee: user._id } },
        { session },
      );
    }
    const changed = input.stage && input.stage !== lead.stage;
    if (input.stage) lead.stage = input.stage;
    if (changed && input.stage !== "New" && !lead.firstResponseAt)
      lead.firstResponseAt = new Date();
    if (changed) lead.lastContactAt = new Date();
    lead.lastActivityAt = new Date();
    await lead.save({ session });
    await M.LeadActivity.create(
      [
        {
          workspace: req.auth.workspace,
          lead: lead._id,
          actor: req.auth.user,
          kind: changed ? "stage" : "assignment",
          text: changed ? `Moved to ${input.stage}` : "Lead assignment updated",
        },
      ],
      { session },
    );
    await M.AuditLog.create(
      [
        {
          workspace: req.auth.workspace,
          actor: req.auth.user,
          action: "lead.updated",
          target: String(lead._id),
          detail: JSON.stringify(input),
        },
      ],
      { session },
    );
    if (changed)
      await emitEvent(
        req.auth.workspace,
        String(lead._id),
        "status_changed",
        secret(),
        session,
      );
  });
  res.json({ ok: true });
}

export async function addNote(req: Request, res: Response) {
  const { text } = z
    .object({ text: cleanText(2000).min(1) })
    .strict()
    .parse(req.body);
  await mongoose.connection.transaction(async (session) => {
    const lead = await M.Lead.findOne({
      ...scope(req),
      _id: req.params.id,
    }).session(session);
    if (!lead) throw new HttpError(404, "Lead not found.");
    await M.LeadActivity.create(
      [
        {
          workspace: req.auth.workspace,
          lead: lead._id,
          actor: req.auth.user,
          kind: "note",
          text,
        },
      ],
      { session },
    );
    lead.lastActivityAt = new Date();
    await lead.save({ session });
  });
  res.status(201).json({ ok: true });
}

export async function tasks(req: Request, res: Response) {
  const leadScope =
    req.auth.role === "rep" ? { lead: { $in: await visibleLeadIds(req) } } : {};
  res.json(
    await M.FollowUpTask.find({ ...scope(req), ...leadScope })
      .sort({ completed: 1, dueAt: 1 })
      .limit(200)
      .populate("lead", "name company stage")
      .populate("assignee", "name color"),
  );
}

export async function createTask(req: Request, res: Response) {
  const input = z
    .object({
      lead: z.string().regex(/^[a-f\d]{24}$/i),
      title: cleanText(140).min(3),
      dueAt: z.iso.datetime(),
    })
    .strict()
    .parse(req.body);
  const dueAt = new Date(input.dueAt);
  if (+dueAt < Date.now() - 60_000 || +dueAt > Date.now() + 365 * 86_400_000)
    throw new HttpError(400, "Choose a follow-up time within the next year.");
  let id = "";
  await mongoose.connection.transaction(async (session) => {
    const lead = await M.Lead.findOne({
      ...scope(req),
      _id: input.lead,
    }).session(session);
    if (!lead) throw new HttpError(404, "Lead not found.");
    const [task] = await M.FollowUpTask.create(
      [
        {
          workspace: req.auth.workspace,
          lead: lead._id,
          assignee: lead.assignee || req.auth.user,
          title: input.title,
          dueAt,
          effectKey: secret(),
        },
      ],
      { session },
    );
    id = String(task._id);
    await M.LeadActivity.create(
      [
        {
          workspace: req.auth.workspace,
          lead: lead._id,
          actor: req.auth.user,
          kind: "task",
          text: `Follow-up scheduled: ${input.title}`,
        },
      ],
      { session },
    );
    await M.AuditLog.create(
      [
        {
          workspace: req.auth.workspace,
          actor: req.auth.user,
          action: "task.created",
          target: id,
        },
      ],
      { session },
    );
  });
  res.status(201).json({ id });
}

export async function updateTask(req: Request, res: Response) {
  const body = z.object({ completed: z.boolean() }).strict().parse(req.body);
  const leadScope =
    req.auth.role === "rep" ? { lead: { $in: await visibleLeadIds(req) } } : {};
  const task = await M.FollowUpTask.findOneAndUpdate(
    { ...scope(req), ...leadScope, _id: req.params.id },
    {
      $set: {
        completed: body.completed,
        completedAt: body.completed ? new Date() : null,
      },
    },
    { new: true },
  );
  if (!task) throw new HttpError(404, "Task not found.");
  await audit(req, "task.updated", String(task._id));
  res.json(task);
}

export async function messages(req: Request, res: Response) {
  const extra =
    req.auth.role === "rep" ? { lead: { $in: await visibleLeadIds(req) } } : {};
  res.json(
    await M.DemoMessage.find({ workspace: req.auth.workspace, ...extra })
      .sort({ createdAt: -1 })
      .limit(200)
      .populate("lead", "name company"),
  );
}

export async function readMessage(req: Request, res: Response) {
  const extra =
    req.auth.role === "rep" ? { lead: { $in: await visibleLeadIds(req) } } : {};
  const message = await M.DemoMessage.findOneAndUpdate(
    { workspace: req.auth.workspace, _id: req.params.id, ...extra },
    { $set: { read: true } },
    { new: true },
  );
  if (!message) throw new HttpError(404, "Message not found.");
  res.json(message);
}

export async function notifications(req: Request, res: Response) {
  res.json(
    await M.Notification.find({
      workspace: req.auth.workspace,
      ...(req.auth.role === "rep" ? { user: req.auth.user } : {}),
    })
      .sort({ createdAt: -1 })
      .limit(30),
  );
}

export async function readNotifications(req: Request, res: Response) {
  await M.Notification.updateMany(
    {
      workspace: req.auth.workspace,
      ...(req.auth.role === "rep" ? { user: req.auth.user } : {}),
    },
    { $set: { read: true } },
  );
  res.json({ ok: true });
}

export async function importCsv(req: Request, res: Response) {
  const { csv } = z
    .object({ csv: z.string().min(1).max(100_000) })
    .strict()
    .parse(req.body);
  let rows: Record<string, string>[];
  try {
    rows = parse(csv, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
      max_record_size: 5000,
    });
  } catch {
    throw new HttpError(
      400,
      "Invalid CSV. Check headers, quotes and column counts.",
    );
  }
  if (rows.length < 1 || rows.length > 50)
    throw new HttpError(400, "Import between 1 and 50 rows.");
  const validated = rows.map((row, i) => {
    const parsed = leadInput.safeParse({
      ...row,
      budgetCents: Number(row.budgetCents),
      source: "CSV",
    });
    if (!parsed.success)
      throw new HttpError(
        400,
        `Row ${i + 2}: ${parsed.error.issues.map((v) => `${v.path.join(".")}: ${v.message}`).join("; ")}`,
      );
    return parsed.data;
  });
  const batchKey = z.string().min(8).max(80).parse(req.get("Idempotency-Key"));
  const results = [];
  for (const [i, row] of validated.entries()) {
    try {
      results.push({
        row: i + 2,
        ...(await capture(
          req.auth.workspace,
          row,
          `${batchKey}-${i}`,
          req.auth.user,
        )),
      });
    } catch (e) {
      results.push({ row: i + 2, error: (e as Error).message });
    }
  }
  res.json({ results });
}
