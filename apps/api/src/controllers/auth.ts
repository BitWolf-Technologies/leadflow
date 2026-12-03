import type { Request, Response } from "express";
import bcrypt from "bcrypt";
import { z } from "zod";
import { config } from "../config.js";
import * as M from "../models/index.js";
import { seedWorkspace } from "../services/seed.js";
import { hash, secret, HttpError } from "../utils.js";
import { roles } from "../../../../packages/shared/src/index.js";
import { audit } from "./common.js";

const cookieOpts = {
  httpOnly: true,
  secure: config.production,
  sameSite: "lax" as const,
  path: "/api",
  maxAge: 86_400_000,
};

export async function setSession(
  res: Response,
  workspace: string,
  user: string,
) {
  const token = secret();
  await M.Session.create({
    workspace,
    user,
    tokenHash: hash(token),
    expiresAt: new Date(Date.now() + 86_400_000),
  });
  res.cookie("lf_session", token, cookieOpts);
}

export async function demo(req: Request, res: Response) {
  const { role } = z
    .object({ role: z.enum(roles).default("admin") })
    .strict()
    .parse(req.body);
  const w = await seedWorkspace();
  const user = await M.User.findOne({ workspace: w._id, role });
  await setSession(res, String(w._id), String(user!._id));
  res.status(201).json({ ready: true });
}

export async function me(req: Request, res: Response) {
  const w = await M.Workspace.findById(req.auth.workspace).select(
    "name expiresAt",
  );
  res.json({ ...req.auth, workspaceName: w?.name, expiresAt: w?.expiresAt });
}

export async function login(req: Request, res: Response) {
  const body = z
    .object({ email: z.email(), password: z.string().min(1).max(100) })
    .strict()
    .parse(req.body);
  const user = await M.User.findOne({
    workspace: req.auth.workspace,
    email: body.email.toLowerCase(),
  }).select("+passwordHash");
  if (!user || !(await bcrypt.compare(body.password, user.passwordHash)))
    throw new HttpError(401, "Email or password is incorrect.");
  await M.Session.deleteOne({ tokenHash: hash(req.cookies.lf_session) });
  await setSession(res, req.auth.workspace, String(user._id));
  await audit(req, "session.role_changed", String(user._id));
  res.json({ ready: true });
}

export async function logout(req: Request, res: Response) {
  await M.Session.deleteOne({ tokenHash: hash(req.cookies.lf_session) });
  res.clearCookie("lf_session", { ...cookieOpts, maxAge: undefined });
  res.json({ ok: true });
}
