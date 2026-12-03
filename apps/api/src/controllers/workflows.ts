import type { Request, Response } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import * as M from "../models/index.js";
import { capture } from "../services/capture.js";
import { queue } from "../services/automation.js";
import { secret, HttpError } from "../utils.js";
import {
  leadInput,
  workflowInput,
  matchesConditions,
} from "../../../../packages/shared/src/index.js";
import { audit } from "./common.js";
import { visibleLeadIds } from "./common.js";
import { pageSchema } from "../validators/index.js";

export async function workflows(req: Request, res: Response) {
  res.json(
    await M.Workflow.find({ workspace: req.auth.workspace }).sort({
      createdAt: 1,
    }),
  );
}

async function validateAssignments(
  workspace: string,
  actions: { type: string; value: string }[],
) {
  for (const action of actions)
    if (
      action.type === "assign" &&
      action.value !== "round_robin" &&
      !(await M.User.exists({ _id: action.value, workspace, role: "rep" }))
    )
      throw new HttpError(
        400,
        "Assignment must reference a representative in this workspace.",
      );
}

export async function saveWorkflow(req: Request, res: Response) {
  const data = workflowInput.parse(req.body);
  await validateAssignments(req.auth.workspace, data.actions);
  let id = "";
  await mongoose.connection.transaction(async (session) => {
    let flow = req.params.id
      ? await M.Workflow.findOne({
          _id: req.params.id,
          workspace: req.auth.workspace,
        }).session(session)
      : null;
    if (req.params.id && !flow) throw new HttpError(404, "Workflow not found.");
    if (flow) {
      flow.set(data);
      flow.version++;
      await flow.save({ session });
    } else {
      if (
        !(await M.Workspace.findOneAndUpdate(
          { _id: req.auth.workspace, workflowCount: { $lt: 25 } },
          { $inc: { workflowCount: 1 } },
          { session, new: true },
        ))
      )
        throw new HttpError(422, "Demo workflow limit reached.");
      [flow] = await M.Workflow.create(
        [{ ...data, workspace: req.auth.workspace }],
        { session },
      );
    }
    id = String(flow._id);
    await M.WorkflowVersion.create(
      [
        {
          ...data,
          workspace: req.auth.workspace,
          workflow: flow._id,
          version: flow.version,
        },
      ],
      { session },
    );
    await M.AuditLog.create(
      [
        {
          workspace: req.auth.workspace,
          actor: req.auth.user,
          action: "workflow.saved",
          target: id,
          detail: `Version ${flow.version}`,
        },
      ],
      { session },
    );
  });
  res.status(req.params.id ? 200 : 201).json({ id });
}

export async function testWorkflow(req: Request, res: Response) {
  const { sample, execute, controlledFailure } = z
    .object({
      sample: leadInput,
      execute: z.boolean().default(false),
      controlledFailure: z.boolean().default(false),
    })
    .strict()
    .parse(req.body);
  const flow = await M.Workflow.findOne({
    _id: req.params.id,
    workspace: req.auth.workspace,
  });
  if (!flow) throw new HttpError(404, "Workflow not found.");
  const matched = matchesConditions(
    flow.conditions.toObject() as Parameters<typeof matchesConditions>[0],
    { ...sample, stage: "New" },
    false,
  );
  if (!execute) {
    res.json({
      matched,
      actions: matched ? flow.actions : [],
      message: matched
        ? "All conditions matched. Actions are ready to execute."
        : "Conditions did not match. Execution will be skipped.",
    });
    return;
  }
  const data = await capture(
    req.auth.workspace,
    sample,
    secret(),
    req.auth.user,
    false,
    false,
  );
  let executionId = "";
  await mongoose.connection.transaction(async (session) => {
    const version = await M.WorkflowVersion.findOne({
      workspace: req.auth.workspace,
      workflow: flow._id,
      version: flow.version,
    }).session(session);
    const lead = await M.Lead.findById(data.leadId).session(session).lean();
    const [run] = await M.WorkflowExecution.create(
      [
        {
          workspace: req.auth.workspace,
          lead: data.leadId,
          workflow: flow._id,
          version: version!._id,
          eventKey: secret(),
          trigger: "test",
          snapshot: lead,
          duplicate: false,
          controlledFailure,
        },
      ],
      { session },
    );
    executionId = String(run._id);
  });
  res.status(202).json({ matched, executionId, leadId: data.leadId });
}

export async function executions(req: Request, res: Response) {
  const p = pageSchema.parse(req.query);
  const filter = {
    workspace: req.auth.workspace,
    ...(req.auth.role === "rep"
      ? { lead: { $in: await visibleLeadIds(req) } }
      : {}),
  };
  const [items, total] = await Promise.all([
    M.WorkflowExecution.find(filter)
      .sort({ createdAt: -1 })
      .skip((p.page - 1) * p.limit)
      .limit(p.limit)
      .populate("workflow", "name")
      .populate("lead", "name company"),
    M.WorkflowExecution.countDocuments(filter),
  ]);
  res.json({ items, total, pages: Math.ceil(total / p.limit) });
}

export async function executionDetail(req: Request, res: Response) {
  const run = await M.WorkflowExecution.findOne({
    _id: req.params.id,
    workspace: req.auth.workspace,
    ...(req.auth.role === "rep"
      ? { lead: { $in: await visibleLeadIds(req) } }
      : {}),
  })
    .populate("workflow", "name")
    .populate("lead", "name company")
    .populate("version");
  if (!run) throw new HttpError(404, "Execution not found.");
  res.json(run);
}

export async function retryExecution(req: Request, res: Response) {
  const run = await M.WorkflowExecution.findOneAndUpdate(
    {
      _id: req.params.id,
      workspace: req.auth.workspace,
      status: "failed",
      attempts: { $lt: 12 },
    },
    { $set: { manualReleased: true, status: "queued", error: "" } },
    { new: true },
  );
  if (!run)
    throw new HttpError(
      409,
      "Only failed executions with fewer than 12 total attempts can be retried.",
    );
  const job = await queue.getJob(String(run._id));
  if (job && (await job.getState()) === "failed") await job.retry();
  await audit(req, "execution.retried", String(run._id));
  res.status(202).json({ ok: true });
}
