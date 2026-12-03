import type { Request, Response } from "express";
import mongoose from "mongoose";
import { z } from "zod";
import * as M from "../models/index.js";
import { seedWorkspace } from "../services/seed.js";
import { hash, secret, HttpError } from "../utils.js";
import { audit } from "./common.js";
import { setSession } from "./auth.js";

export async function auditLogs(req: Request, res: Response) {
  res.json(
    await M.AuditLog.find({ workspace: req.auth.workspace })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate("actor", "name"),
  );
}

export async function webhookKey(req: Request, res: Response) {
  const token = secret();
  await M.Workspace.updateOne(
    { _id: req.auth.workspace },
    { $set: { webhookHash: hash(token) } },
  );
  await audit(req, "webhook.key_rotated");
  res.json({ key: token, workspace: req.auth.workspace });
}

export async function reset(req: Request, res: Response) {
  const { confirm } = z
    .object({ confirm: z.literal("RESET") })
    .strict()
    .parse(req.body);
  if (confirm !== "RESET") throw new HttpError(400, "Confirm reset.");
  const workspace = await seedWorkspace();
  const user = await M.User.findOne({
    workspace: workspace._id,
    role: "admin",
  });
  await mongoose.connection.transaction(async (session) => {
    await M.Workspace.updateOne(
      { _id: req.auth.workspace },
      { $set: { active: false, expiresAt: new Date() } },
      { session },
    );
    await M.Session.deleteMany({ workspace: req.auth.workspace }, { session });
  });
  await setSession(res, String(workspace._id), String(user!._id));
  res.json({ ok: true });
}
