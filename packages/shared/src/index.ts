import { z } from "zod";
export const stages = [
  "New",
  "Contacted",
  "Qualified",
  "Proposal",
  "Negotiation",
  "Won",
  "Lost",
] as const;
export const sources = [
  "Website",
  "Referral",
  "LinkedIn",
  "Webhook",
  "CSV",
  "Manual",
] as const;
export const services = [
  "Web development",
  "Cloud & DevOps",
  "Business automation",
  "Mobile applications",
  "Data & analytics",
] as const;
export const roles = ["admin", "manager", "rep"] as const;
export type Role = (typeof roles)[number];
export const cleanText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine(
      (v) => !/[<>]/.test(v) && [...v].every((c) => c.charCodeAt(0) > 8),
      "Use plain text without markup",
    );
export const leadInput = z
  .object({
    name: cleanText(100).min(2),
    email: z.string().trim().toLowerCase().max(160).pipe(z.email()),
    phone: z
      .string()
      .trim()
      .max(30)
      .regex(/^[+\d\s().-]*$/, "Enter a valid phone number")
      .default(""),
    company: cleanText(100).min(2),
    service: z.enum(services),
    budgetCents: z.number().int().min(0).max(100_000_000),
    message: cleanText(2000).default(""),
    source: z.enum(sources).default("Website"),
  })
  .strict();
export type LeadInput = z.infer<typeof leadInput>;
export const triggers = [
  "enquiry",
  "created",
  "status_changed",
  "followup_due",
  "inactive",
] as const;
export const conditionSchema = z
  .object({
    field: z.enum([
      "service",
      "budgetCents",
      "source",
      "duplicate",
      "stage",
      "assignee",
    ]),
    operator: z.enum(["equals", "gte", "lte"]),
    value: z.union([z.string().max(160), z.number(), z.boolean()]),
  })
  .strict()
  .superRefine((c, ctx) => {
    if (
      c.field === "budgetCents" &&
      (typeof c.value !== "number" || !Number.isInteger(c.value) || c.value < 0)
    )
      ctx.addIssue({
        code: "custom",
        message: "Budget requires positive integer cents",
      });
    if (c.field !== "budgetCents" && c.operator !== "equals")
      ctx.addIssue({
        code: "custom",
        message: "Only budget supports comparisons",
      });
    if (c.field === "duplicate" && typeof c.value !== "boolean")
      ctx.addIssue({
        code: "custom",
        message: "Duplicate condition must be true or false",
      });
  });
export const actionSchema = z
  .object({
    type: z.enum([
      "upsert",
      "assign",
      "task",
      "status",
      "acknowledge",
      "notify",
    ]),
    value: cleanText(200).default(""),
    delayHours: z.number().int().min(1).max(720).default(24),
  })
  .strict()
  .superRefine((a, ctx) => {
    if (
      a.type === "status" &&
      !stages.includes(a.value as (typeof stages)[number])
    )
      ctx.addIssue({
        code: "custom",
        message: "Choose a valid pipeline stage",
      });
    if (
      a.type === "assign" &&
      a.value !== "round_robin" &&
      !/^[a-f\d]{24}$/i.test(a.value)
    )
      ctx.addIssue({
        code: "custom",
        message: "Choose a representative or round_robin",
      });
  });
export const workflowInput = z
  .object({
    name: cleanText(80).min(3),
    description: cleanText(240).default(""),
    enabled: z.boolean(),
    trigger: z.enum(triggers),
    inactiveHours: z.number().int().min(1).max(720).default(72),
    conditions: z.array(conditionSchema).max(8),
    actions: z.array(actionSchema).min(1).max(10),
  })
  .strict();
export type WorkflowInput = z.infer<typeof workflowInput>;
export type Action = z.infer<typeof actionSchema>;
export const normalizePhone = (phone: string) => {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("00") ? digits.slice(2) : digits;
};
export const matchesConditions = (
  conditions: WorkflowInput["conditions"],
  lead: Record<string, unknown>,
  duplicate: boolean,
) =>
  conditions.every((c) => {
    const actual = c.field === "duplicate" ? duplicate : lead[c.field];
    return c.operator === "gte"
      ? Number(actual) >= Number(c.value)
      : c.operator === "lte"
        ? Number(actual) <= Number(c.value)
        : String(actual ?? "") === String(c.value);
  });
