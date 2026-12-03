import type { Request, Response, NextFunction } from "express";
import { Session, User, Workspace } from "../models/index.js";
import { hash, HttpError } from "../utils.js";
import type { Role } from "../../../../packages/shared/src/index.js";
declare module "express-serve-static-core" {
  interface Request {
    auth: {
      workspace: string;
      user: string;
      role: Role;
      name: string;
      email: string;
    };
  }
}
export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
) {
  const token = req.cookies?.lf_session;
  if (!token || typeof token !== "string")
    throw new HttpError(401, "Start your private demo to continue.");
  const session = await Session.findOne({
    tokenHash: hash(token),
    expiresAt: { $gt: new Date() },
  });
  if (
    !session ||
    !(await Workspace.exists({
      _id: session.workspace,
      active: true,
      expiresAt: { $gt: new Date() },
    }))
  )
    throw new HttpError(
      401,
      "Your demo session has expired. Start a new workspace.",
    );
  const user = await User.findOne({
    _id: session.user,
    workspace: session.workspace,
  });
  if (!user) throw new HttpError(401, "Session is no longer valid.");
  req.auth = {
    workspace: String(session.workspace),
    user: String(user._id),
    role: user.role as Role,
    name: user.name,
    email: user.email,
  };
  next();
}
export const authorize =
  (...allowed: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!allowed.includes(req.auth.role))
      throw new HttpError(403, "Your role does not permit this action.");
    next();
  };
export const scope = (req: Request) => ({
  workspace: req.auth.workspace,
  ...(req.auth.role === "rep" ? { assignee: req.auth.user } : {}),
});
