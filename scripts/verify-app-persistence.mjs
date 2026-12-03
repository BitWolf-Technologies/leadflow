import { request } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
const mode = process.argv[2];
if (!["prepare", "verify"].includes(mode))
  throw new Error("Use prepare before restarting the demo; verify afterwards.");
const context = await request.newContext({
  baseURL: "http://localhost:3300",
  storageState: ".demo/visual-state.json",
  extraHTTPHeaders: { "X-LeadFlow": "1", Origin: "http://localhost:3300" },
});
async function get(path) {
  const response = await context.get(`/api${path}`);
  if (!response.ok()) throw new Error(`${path}: ${response.status()}`);
  return response.json();
}
try {
  if (mode === "prepare") {
    const me = await get("/auth/me");
    const response = await context.post("/api/enquiries", {
      headers: { "Idempotency-Key": randomUUID() },
      data: {
        name: "Rowan Blake",
        email: `rowan.persistence.${Date.now()}@example.com`,
        phone: "",
        company: "Elmwood Workshop",
        service: "Business automation",
        budgetCents: 1500000,
        message: "A fictional enquiry for a full application restart check.",
        source: "Website",
      },
    });
    if (!response.ok()) throw new Error(await response.text());
    const created = await response.json();
    let execution;
    for (let i = 0; i < 40; i++) {
      const runs = await get("/executions?limit=100");
      execution = runs.items.find(
        (v) => v.lead?._id === created.leadId && v.trigger === "enquiry",
      );
      if (execution?.status === "completed") break;
      await new Promise((r) => setTimeout(r, 250));
    }
    if (execution?.status !== "completed")
      throw new Error("The persistence fixture did not finish its workflow.");
    await writeFile(
      ".demo/app-persistence.json",
      JSON.stringify(
        {
          workspace: me.workspace,
          leadId: created.leadId,
          executionId: execution._id,
          preparedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
    );
    console.log(
      "Prepared a persisted workspace, session, lead and completed workflow.",
    );
  } else {
    const proof = JSON.parse(
      await readFile(".demo/app-persistence.json", "utf8"),
    );
    const me = await get("/auth/me");
    if (me.workspace !== proof.workspace)
      throw new Error("Session/workspace was not preserved");
    const detail = await get(`/leads/${proof.leadId}`);
    if (detail.lead.company !== "Elmwood Workshop")
      throw new Error("Lead did not persist");
    const execution = await get(`/executions/${proof.executionId}`);
    if (execution.status !== "completed" || execution.steps.length !== 5)
      throw new Error("Workflow checkpoints were not preserved");
    const inbox = await get("/messages");
    const acknowledgements = inbox.filter(
      (v) => v.lead?._id === proof.leadId && v.kind === "acknowledgement",
    );
    if (acknowledgements.length !== 1 || detail.tasks.length !== 1)
      throw new Error("Effects were lost or duplicated");
    const result = {
      ...proof,
      passed: true,
      verified: [
        "MongoDB records survived complete demo shutdown/restart",
        "HTTP-only session remained valid",
        "Workflow checkpoints preserved",
        "Exactly one acknowledgement and follow-up after restart",
      ],
      checkedAt: new Date().toISOString(),
    };
    await writeFile(
      ".demo/app-persistence.json",
      JSON.stringify(result, null, 2),
    );
    console.log(
      JSON.stringify(
        { passed: result.passed, verified: result.verified },
        null,
        2,
      ),
    );
  }
} finally {
  await context.dispose();
}
