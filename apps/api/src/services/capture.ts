import mongoose from "mongoose";
import type { ClientSession } from "mongoose";
import {
  Lead,
  CaptureReceipt,
  LeadActivity,
  Workflow,
  WorkflowVersion,
  WorkflowExecution,
  Workspace,
  AuditLog,
  User,
} from "../models/index.js";
import {
  leadInput,
  normalizePhone,
  type LeadInput,
} from "../../../../packages/shared/src/index.js";
import { hash, HttpError } from "../utils.js";
export async function emitEvent(
  workspace: string,
  lead: string,
  trigger: string,
  eventKey: string,
  session: ClientSession,
  duplicate = false,
  controlledFailure = false,
) {
  const record = await Lead.findOne({ _id: lead, workspace })
    .session(session)
    .lean();
  const flows = await Workflow.find({
    workspace,
    enabled: true,
    trigger,
  }).session(session);
  for (const flow of flows) {
    const version = await WorkflowVersion.findOne({
      workflow: flow._id,
      version: flow.version,
      workspace,
    }).session(session);
    if (version)
      await WorkflowExecution.create(
        [
          {
            workspace,
            lead,
            workflow: flow._id,
            version: version._id,
            eventKey,
            trigger,
            duplicate,
            controlledFailure,
            snapshot: record,
          },
        ],
        { session },
      );
  }
}
export async function capture(
  workspace: string,
  input: LeadInput,
  key: string,
  actor?: string,
  controlledFailure = false,
  emitDefault = true,
) {
  const data = leadInput.parse(input);
  const fingerprint = hash(JSON.stringify({ ...data, controlledFailure }));
  // A bounded retry handles a concurrent transaction winning a unique email/phone index.
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      return await mongoose.connection.transaction(async (session) => {
        if (
          !(await Workspace.exists({
            _id: workspace,
            active: true,
            expiresAt: { $gt: new Date() },
          }).session(session))
        )
          throw new HttpError(410, "Workspace has expired.");
        const existing = await CaptureReceipt.findOne({
          workspace,
          key,
        }).session(session);
        if (existing) {
          if (existing.hash !== fingerprint)
            throw new HttpError(
              409,
              "Idempotency key already used with different data.",
            );
          return {
            leadId: String(existing.lead),
            duplicate: existing.duplicate,
            replayed: true,
          };
        }
        const phone = normalizePhone(data.phone);
        if (phone && phone.length < 7)
          throw new HttpError(
            400,
            "Phone number must contain at least seven digits.",
          );
        const candidates = await Lead.find({
          workspace,
          $or: [
            { email: data.email },
            ...(phone ? [{ normalizedPhone: phone }] : []),
          ],
        }).session(session);
        if (candidates.length > 1)
          throw new HttpError(
            409,
            "Email and phone match different leads. Review the existing records.",
          );
        let lead = candidates[0];
        const creator = actor
          ? await User.findOne({ _id: actor, workspace, role: "rep" }).session(
              session,
            )
          : null;
        if (lead && creator && String(lead.assignee) !== String(creator._id))
          throw new HttpError(
            403,
            "A matching contact is managed by another representative.",
          );
        const duplicate = Boolean(lead);
        if (!lead) {
          if (
            !(await Workspace.findOneAndUpdate(
              { _id: workspace, leadCount: { $lt: 200 } },
              { $inc: { leadCount: 1 } },
              { session, new: true },
            ))
          )
            throw new HttpError(
              422,
              "Demo limit of 200 leads reached. Reset your workspace.",
            );
          [lead] = await Lead.create(
            [
              {
                ...data,
                normalizedPhone: phone || undefined,
                workspace,
                lastActivityAt: new Date(),
                ...(creator ? { assignee: creator._id } : {}),
              },
            ],
            { session },
          );
        } else {
          lead.duplicateCount++;
          lead.lastActivityAt = new Date();
          await lead.save({ session });
        }
        await LeadActivity.create(
          [
            {
              workspace,
              lead: lead._id,
              actor,
              kind: duplicate ? "duplicate" : "created",
              text: duplicate
                ? `Duplicate enquiry received via ${data.source}. Original contact and history preserved. Message: ${data.message || "No additional message."}`
                : `New enquiry from ${data.source}. ${data.message}`,
            },
          ],
          { session },
        );
        await CaptureReceipt.create(
          [{ workspace, key, hash: fingerprint, lead: lead._id, duplicate }],
          { session },
        );
        if (emitDefault) {
          await emitEvent(
            workspace,
            String(lead._id),
            "enquiry",
            key,
            session,
            duplicate,
            controlledFailure,
          );
          if (!duplicate)
            await emitEvent(
              workspace,
              String(lead._id),
              "created",
              key,
              session,
              false,
              controlledFailure,
            );
        }
        await AuditLog.create(
          [
            {
              workspace,
              actor,
              action: duplicate ? "lead.duplicate" : "lead.created",
              target: String(lead._id),
              detail: `Captured via ${data.source}`,
            },
          ],
          { session },
        );
        return { leadId: String(lead._id), duplicate, replayed: false };
      });
    } catch (error) {
      if ((error as { code?: number }).code === 11000 && attempt < 3) continue;
      throw error;
    }
  }
  throw new HttpError(409, "Concurrent capture conflict. Try again.");
}
