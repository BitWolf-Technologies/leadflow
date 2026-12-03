import { Router } from "express";
import rateLimit from "express-rate-limit";
import * as C from "../controllers/index.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { HttpError, objectIdPattern } from "../utils.js";
const router = Router();
const demoLimiter = rateLimit({
  windowMs: 3_600_000,
  limit: 15,
  message: { error: "Demo creation limit reached. Try again later." },
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
const loginLimiter = rateLimit({
  windowMs: 900_000,
  limit: 20,
  message: { error: "Too many login attempts. Try again later." },
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
router.post("/auth/demo", demoLimiter, C.demo);
router.param("id", (req, _res, next, value) => {
  if (!objectIdPattern.test(value))
    throw new HttpError(400, "Invalid record identifier.");
  next();
});
router.param("workspace", (req, _res, next, value) => {
  if (!objectIdPattern.test(value))
    throw new HttpError(400, "Invalid workspace identifier.");
  next();
});
router.post("/webhooks/:workspace", C.webhook);
router.use(authenticate);
router.get("/auth/me", C.me);
router.post("/auth/login", loginLimiter, C.login);
router.post("/auth/logout", C.logout);
router.get("/team", C.team);
router.get("/dashboard", C.dashboard);
router.get("/analytics", C.analytics);
router.get("/leads", C.leads);
router.post("/leads", C.createLead);
router.post("/enquiries", C.createLead);
router.get("/leads/:id", C.leadDetail);
router.patch("/leads/:id", C.updateLead);
router.post("/leads/:id/notes", C.addNote);
router.get("/tasks", C.tasks);
router.post("/tasks", C.createTask);
router.patch("/tasks/:id", C.updateTask);
router.get("/messages", C.messages);
router.patch("/messages/:id", C.readMessage);
router.get("/notifications", C.notifications);
router.patch("/notifications/read", C.readNotifications);
router.get("/workflows", C.workflows);
router.post("/workflows", authorize("admin", "manager"), C.saveWorkflow);
router.patch("/workflows/:id", authorize("admin", "manager"), C.saveWorkflow);
router.post(
  "/workflows/:id/test",
  authorize("admin", "manager"),
  C.testWorkflow,
);
router.get("/executions", C.executions);
router.get("/executions/:id", C.executionDetail);
router.post(
  "/executions/:id/retry",
  authorize("admin", "manager"),
  C.retryExecution,
);
router.post("/imports", authorize("admin", "manager"), C.importCsv);
router.get("/audit", authorize("admin"), C.auditLogs);
router.post("/settings/webhook-key", authorize("admin"), C.webhookKey);
router.post("/settings/reset", authorize("admin"), demoLimiter, C.reset);
export default router;
