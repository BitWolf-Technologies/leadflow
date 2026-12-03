import type { Request } from "express";
import * as M from "../models/index.js";
import { scope } from "../middleware/auth.js";

export async function audit(
  req: Request,
  action: string,
  target?: string,
  detail?: string,
) {
  await M.AuditLog.create({
    workspace: req.auth.workspace,
    actor: req.auth.user,
    action,
    target,
    detail,
  });
}

export async function visibleLeadIds(req: Request) {
  return M.Lead.find(scope(req)).distinct("_id");
}
