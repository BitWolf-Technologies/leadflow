import mongoose, { Schema } from "mongoose";
import {
  stages,
  roles,
  services,
  sources,
} from "../../../../packages/shared/src/index.js";
const oid = Schema.Types.ObjectId;
const tenant = {
  workspace: { type: oid, required: true, index: true, ref: "Workspace" },
};
const opts = { timestamps: true };
const workspaceSchema = new Schema(
  {
    name: { type: String, required: true },
    expiresAt: { type: Date, required: true, index: true },
    active: { type: Boolean, default: true },
    roundRobin: { type: Number, default: 0 },
    leadCount: { type: Number, default: 0 },
    workflowCount: { type: Number, default: 0 },
    webhookHash: String,
  },
  opts,
);
export const Workspace = mongoose.model("Workspace", workspaceSchema);
const userSchema = new Schema(
  {
    ...tenant,
    name: { type: String, required: true },
    email: { type: String, required: true },
    role: { type: String, enum: roles, required: true },
    passwordHash: { type: String, required: true, select: false },
    color: String,
  },
  opts,
);
userSchema.index({ workspace: 1, email: 1 }, { unique: true });
export const User = mongoose.model("User", userSchema);
const sessionSchema = new Schema(
  {
    ...tenant,
    user: { type: oid, ref: "User", required: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
  },
  opts,
);
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const Session = mongoose.model("Session", sessionSchema);
const leadSchema = new Schema(
  {
    ...tenant,
    name: { type: String, required: true, maxlength: 100 },
    email: { type: String, required: true },
    phone: { type: String, default: "" },
    normalizedPhone: String,
    company: { type: String, required: true },
    service: { type: String, enum: services, required: true },
    source: { type: String, enum: sources, required: true },
    budgetCents: {
      type: Number,
      required: true,
      min: 0,
      validate: Number.isInteger,
    },
    message: String,
    stage: { type: String, enum: stages, default: "New" },
    assignee: { type: oid, ref: "User" },
    firstResponseAt: Date,
    lastContactAt: Date,
    lastActivityAt: { type: Date, default: Date.now },
    duplicateCount: { type: Number, default: 0 },
  },
  opts,
);
leadSchema.index({ workspace: 1, email: 1 }, { unique: true });
leadSchema.index(
  { workspace: 1, normalizedPhone: 1 },
  {
    unique: true,
    partialFilterExpression: { normalizedPhone: { $type: "string" } },
  },
);
leadSchema.index({ workspace: 1, stage: 1, createdAt: -1 });
leadSchema.index({ workspace: 1, assignee: 1, createdAt: -1 });
export const Lead = mongoose.model("Lead", leadSchema);
export const LeadActivity = mongoose.model(
  "LeadActivity",
  new Schema(
    {
      ...tenant,
      lead: { type: oid, ref: "Lead", required: true, index: true },
      actor: { type: oid, ref: "User" },
      kind: { type: String, required: true },
      text: { type: String, required: true },
      effectKey: String,
    },
    opts,
  ),
);
export const LeadAssignment = mongoose.model(
  "LeadAssignment",
  new Schema(
    {
      ...tenant,
      lead: { type: oid, ref: "Lead", required: true },
      user: { type: oid, ref: "User", required: true },
      actor: { type: oid, ref: "User" },
    },
    opts,
  ),
);
const taskSchema = new Schema(
  {
    ...tenant,
    lead: { type: oid, ref: "Lead", required: true },
    assignee: { type: oid, ref: "User" },
    title: { type: String, required: true },
    dueAt: { type: Date, required: true },
    completedAt: Date,
    completed: { type: Boolean, default: false },
    notified: { type: Boolean, default: false },
    effectKey: { type: String, required: true },
  },
  opts,
);
taskSchema.index({ workspace: 1, effectKey: 1 }, { unique: true });
taskSchema.index({ workspace: 1, completed: 1, dueAt: 1 });
export const FollowUpTask = mongoose.model("FollowUpTask", taskSchema);
export const PipelineStage = mongoose.model(
  "PipelineStage",
  new Schema(
    {
      ...tenant,
      name: { type: String, enum: stages, required: true },
      order: { type: Number, required: true },
    },
    opts,
  ),
);
const condition = new Schema(
  { field: String, operator: String, value: Schema.Types.Mixed },
  { _id: false },
);
const node = new Schema(
  {
    type: { type: String, required: true },
    value: { type: String, default: "" },
    delayHours: { type: Number, default: 24 },
  },
  { _id: false },
);
const workflowFields = {
  name: { type: String, required: true },
  description: String,
  enabled: { type: Boolean, default: true },
  trigger: { type: String, required: true },
  inactiveHours: { type: Number, default: 72 },
  conditions: [condition],
  actions: [node],
};
export const Workflow = mongoose.model(
  "Workflow",
  new Schema(
    { ...tenant, ...workflowFields, version: { type: Number, default: 1 } },
    opts,
  ),
);
const versionSchema = new Schema(
  {
    ...tenant,
    workflow: { type: oid, ref: "Workflow", required: true },
    version: { type: Number, required: true },
    ...workflowFields,
  },
  opts,
);
versionSchema.index({ workflow: 1, version: 1 }, { unique: true });
export const WorkflowVersion = mongoose.model("WorkflowVersion", versionSchema);
const step = new Schema(
  {
    index: Number,
    type: String,
    status: { type: String, enum: ["completed"], default: "completed" },
    detail: String,
    completedAt: Date,
  },
  { _id: false },
);
const executionSchema = new Schema(
  {
    ...tenant,
    workflow: { type: oid, ref: "Workflow", required: true },
    version: { type: oid, ref: "WorkflowVersion", required: true },
    lead: { type: oid, ref: "Lead", required: true },
    eventKey: { type: String, required: true },
    trigger: String,
    duplicate: Boolean,
    snapshot: Schema.Types.Mixed,
    status: {
      type: String,
      enum: ["queued", "running", "completed", "failed", "skipped"],
      default: "queued",
    },
    steps: [step],
    attempts: { type: Number, default: 0 },
    controlledFailure: { type: Boolean, default: false },
    manualReleased: { type: Boolean, default: false },
    error: String,
    startedAt: Date,
    finishedAt: Date,
  },
  opts,
);
executionSchema.index(
  { workspace: 1, eventKey: 1, workflow: 1 },
  { unique: true },
);
executionSchema.index({ status: 1, updatedAt: 1 });
export const WorkflowExecution = mongoose.model(
  "WorkflowExecution",
  executionSchema,
);
export const MessageTemplate = mongoose.model(
  "MessageTemplate",
  new Schema({ ...tenant, name: String, subject: String, body: String }, opts),
);
const messageSchema = new Schema(
  {
    ...tenant,
    lead: { type: oid, ref: "Lead" },
    recipient: String,
    subject: { type: String, required: true },
    body: { type: String, required: true },
    kind: {
      type: String,
      enum: ["welcome", "acknowledgement", "followup", "assignment"],
      required: true,
    },
    read: { type: Boolean, default: false },
    effectKey: { type: String, required: true },
  },
  opts,
);
messageSchema.index({ workspace: 1, effectKey: 1 }, { unique: true });
export const DemoMessage = mongoose.model("DemoMessage", messageSchema);
export const Notification = mongoose.model(
  "Notification",
  new Schema(
    {
      ...tenant,
      user: { type: oid, ref: "User" },
      lead: { type: oid, ref: "Lead" },
      text: String,
      read: { type: Boolean, default: false },
    },
    opts,
  ),
);
export const AuditLog = mongoose.model(
  "AuditLog",
  new Schema(
    {
      ...tenant,
      actor: { type: oid, ref: "User" },
      action: { type: String, required: true },
      target: String,
      detail: String,
    },
    opts,
  ),
);
const receiptSchema = new Schema(
  {
    ...tenant,
    key: { type: String, required: true },
    hash: { type: String, required: true },
    lead: { type: oid, ref: "Lead", required: true },
    duplicate: Boolean,
  },
  opts,
);
receiptSchema.index({ workspace: 1, key: 1 }, { unique: true });
export const CaptureReceipt = mongoose.model("CaptureReceipt", receiptSchema);
export const Migration = mongoose.model(
  "Migration",
  new Schema({ version: { type: Number, unique: true }, appliedAt: Date }),
);
export const tenantModels = [
  User,
  Session,
  Lead,
  LeadActivity,
  LeadAssignment,
  FollowUpTask,
  PipelineStage,
  Workflow,
  WorkflowVersion,
  WorkflowExecution,
  MessageTemplate,
  DemoMessage,
  Notification,
  AuditLog,
  CaptureReceipt,
];
export async function ensureIndexes() {
  for (const m of [...tenantModels, Workspace, Migration])
    await m.createIndexes();
}
