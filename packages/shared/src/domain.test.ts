import { describe, it, expect } from "vitest";
import {
  leadInput,
  normalizePhone,
  workflowInput,
  matchesConditions,
} from "./index.js";
const sample = {
  name: "Jamie Rivers",
  email: "JAMIE@EXAMPLE.COM",
  phone: "+1 (202) 555-0123",
  company: "Meadow Labs",
  service: "Business automation",
  budgetCents: 1200000,
  message: "Fictional enquiry",
  source: "Website",
};
describe("domain boundaries", () => {
  it("normalizes email and phone numbers", () => {
    expect(leadInput.parse(sample).email).toBe("jamie@example.com");
    expect(normalizePhone(sample.phone)).toBe("12025550123");
    expect(normalizePhone("0012025550123")).toBe("12025550123");
  });
  it("rejects markup, unknown fields and imprecise currency", () => {
    expect(leadInput.safeParse({ ...sample, name: "<script>" }).success).toBe(
      false,
    );
    expect(
      leadInput.safeParse({ ...sample, workspace: "another" }).success,
    ).toBe(false);
    expect(leadInput.safeParse({ ...sample, budgetCents: 1.5 }).success).toBe(
      false,
    );
  });
  it("rejects unsupported cycles, excess steps and invalid status/assignment", () => {
    const base = {
      name: "Test workflow",
      enabled: true,
      trigger: "enquiry",
      conditions: [],
      actions: [{ type: "status", value: "Won" }],
    };
    expect(workflowInput.safeParse(base).success).toBe(true);
    expect(
      workflowInput.safeParse({ ...base, edges: [{ source: 1, target: 1 }] })
        .success,
    ).toBe(false);
    expect(
      workflowInput.safeParse({
        ...base,
        actions: Array.from({ length: 11 }, () => ({ type: "notify" })),
      }).success,
    ).toBe(false);
    expect(
      workflowInput.safeParse({
        ...base,
        actions: [{ type: "status", value: "Unknown" }],
      }).success,
    ).toBe(false);
    expect(
      workflowInput.safeParse({
        ...base,
        actions: [{ type: "assign", value: "intruder" }],
      }).success,
    ).toBe(false);
  });
  it("evaluates budget, duplicate and status conditions together", () => {
    expect(
      matchesConditions(
        [
          { field: "budgetCents", operator: "gte", value: 10000 },
          { field: "duplicate", operator: "equals", value: false },
          { field: "stage", operator: "equals", value: "Qualified" },
        ],
        { budgetCents: 20000, stage: "Qualified" },
        false,
      ),
    ).toBe(true);
    expect(
      matchesConditions(
        [{ field: "duplicate", operator: "equals", value: false }],
        {},
        true,
      ),
    ).toBe(false);
  });
});
