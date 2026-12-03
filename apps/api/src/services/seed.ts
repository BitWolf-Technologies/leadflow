import bcrypt from "bcrypt";
import mongoose from "mongoose";
import { config } from "../config.js";
import {
  Workspace,
  User,
  Lead,
  LeadActivity,
  LeadAssignment,
  PipelineStage,
  FollowUpTask,
  Workflow,
  WorkflowVersion,
  DemoMessage,
  MessageTemplate,
  AuditLog,
} from "../models/index.js";
import {
  stages,
  type WorkflowInput,
  services,
  sources,
} from "../../../../packages/shared/src/index.js";
export async function seedWorkspace() {
  const passwordHash = await bcrypt.hash(config.password, 12);
  const workspace = new Workspace({
    name: "Northstar Digital",
    leadCount: 28,
    workflowCount: 4,
    expiresAt: new Date(Date.now() + 86_400_000),
  });
  const people = [
    {
      name: "Alex Morgan",
      email: "admin@leadflow.demo",
      role: "admin",
      color: "#6366f1",
    },
    {
      name: "Jordan Lee",
      email: "manager@leadflow.demo",
      role: "manager",
      color: "#06b6d4",
    },
    {
      name: "Sofia Chen",
      email: "sofia@leadflow.demo",
      role: "rep",
      color: "#f59e0b",
    },
    {
      name: "Marcus Reed",
      email: "marcus@leadflow.demo",
      role: "rep",
      color: "#10b981",
    },
    {
      name: "Amara Okafor",
      email: "amara@leadflow.demo",
      role: "rep",
      color: "#ec4899",
    },
  ];
  await mongoose.connection.transaction(async (session) => {
    await workspace.save({ session });
    const users = await User.create(
      people.map((p) => ({ ...p, passwordHash, workspace: workspace._id })),
      { session, ordered: true },
    );
    await PipelineStage.create(
      stages.map((name, order) => ({ name, order, workspace: workspace._id })),
      { session, ordered: true },
    );
    const names = [
      ["Olivia Bennett", "Cedar & Stone"],
      ["Ethan Brooks", "Atlas Logistics"],
      ["Isabella Rossi", "Forma Studio"],
      ["Noah Williams", "Evergreen Health"],
      ["Mia Patel", "Lumen Finance"],
      ["Liam Anderson", "Meridian Foods"],
      ["Ava Thompson", "Orbit Commerce"],
      ["Lucas Martin", "Summit Outdoors"],
      ["Aria Wilson", "Noble Estates"],
      ["James Taylor", "Prism Learning"],
      ["Zoe Mitchell", "Harbor Hospitality"],
      ["Leo Garcia", "Vertex Manufacturing"],
      ["Chloe Davis", "Bloom Wellness"],
      ["Oliver White", "Pioneer Energy"],
      ["Ella Robinson", "Mosaic Retail"],
      ["Henry Clark", "Cobalt Systems"],
      ["Grace Lewis", "Oakline Partners"],
      ["Oscar Walker", "Solstice Travel"],
      ["Lily Hall", "Fern & Field"],
      ["Theo Young", "Keystone Labs"],
      ["Freya King", "Aster Media"],
      ["Jack Wright", "Clearwater Group"],
      ["Ruby Scott", "Juniper Design"],
      ["Finn Green", "Canvas Collective"],
      ["Ivy Adams", "Terra Supply"],
      ["Hugo Baker", "Silverline Mobility"],
      ["Ada Nelson", "Signal Works"],
      ["Max Hill", "Willow Properties"],
    ];
    for (const [i, [name, company]] of names.entries()) {
      const assignee = users[2 + (i % 3)]._id;
      const createdAt = new Date(
        Date.now() - (27 - i) * 86_400_000 - (i % 5) * 3_600_000,
      );
      const stage = stages[[0, 2, 3, 1, 5, 4, 0, 2, 6, 3, 1, 5, 2, 0][i % 14]];
      const [lead] = await Lead.create(
        [
          {
            workspace: workspace._id,
            name,
            company,
            email: `${name.toLowerCase().replaceAll(" ", ".")}@example.com`,
            phone: `+1 202 555 ${String(100 + i).padStart(4, "0")}`,
            normalizedPhone: `1202555${String(100 + i).padStart(4, "0")}`,
            service: services[i % 5],
            source: sources[i % 6],
            budgetCents: [850000, 2400000, 1200000, 3800000, 675000][i % 5],
            message: `We're exploring ${services[i % 5].toLowerCase()} for ${company}. We'd love to discuss scope and a realistic delivery plan.`,
            stage,
            assignee,
            createdAt,
            updatedAt: createdAt,
            lastActivityAt: createdAt,
            firstResponseAt:
              stage !== "New"
                ? new Date(+createdAt + (25 + i * 3) * 60_000)
                : undefined,
          },
        ],
        { session },
      );
      await LeadActivity.create(
        [
          {
            workspace: workspace._id,
            lead: lead._id,
            kind: "created",
            text: `Enquiry received from ${sources[i % 6]}`,
            createdAt,
          },
          {
            workspace: workspace._id,
            lead: lead._id,
            actor: assignee,
            kind: "note",
            text:
              i % 2
                ? "Discovery call confirmed. Preparing a tailored proposal for the team."
                : "Reviewed project goals. Follow up with a delivery timeline and relevant case studies.",
            createdAt: new Date(+createdAt + 3_600_000),
          },
        ],
        { session, ordered: true },
      );
      await LeadAssignment.create(
        [{ workspace: workspace._id, lead: lead._id, user: assignee }],
        { session },
      );
      if (i % 2 === 0)
        await FollowUpTask.create(
          [
            {
              workspace: workspace._id,
              lead: lead._id,
              assignee,
              title: [
                "Schedule discovery call",
                "Send tailored proposal",
                "Check in on project scope",
              ][i % 3],
              dueAt: new Date(Date.now() + ((i % 7) - 2) * 86_400_000),
              completed: i % 6 === 0,
              completedAt: i % 6 === 0 ? new Date() : undefined,
              effectKey: `seed-task-${i}`,
            },
          ],
          { session },
        );
      if (i > 23)
        await DemoMessage.create(
          [
            {
              workspace: workspace._id,
              lead: lead._id,
              recipient: lead.email,
              subject: `Thanks for reaching out, ${name.split(" ")[0]}`,
              body: `Hi ${name.split(" ")[0]}, thanks for your interest in Northstar Digital. Your dedicated specialist will get in touch to learn more about your ${services[i % 5].toLowerCase()} project. This message stays inside the demo.`,
              kind: "acknowledgement",
              effectKey: `seed-message-${i}`,
            },
          ],
          { session },
        );
    }
    const flows: WorkflowInput[] = [
      {
        name: "Welcome & route new enquiries",
        description:
          "A thoughtful first impression, every time. Assign, acknowledge and schedule the next conversation.",
        enabled: true,
        trigger: "enquiry",
        inactiveHours: 72,
        conditions: [{ field: "duplicate", operator: "equals", value: false }],
        actions: [
          { type: "upsert", value: "", delayHours: 24 },
          { type: "assign", value: "round_robin", delayHours: 24 },
          { type: "acknowledge", value: "", delayHours: 24 },
          { type: "task", value: "Schedule a discovery call", delayHours: 24 },
          {
            type: "notify",
            value:
              "New enquiry assigned. Review the brief and make the first connection.",
            delayHours: 24,
          },
        ],
      },
      {
        name: "Priority opportunity routing",
        description: "Surface high-value conversations for the sales team.",
        enabled: true,
        trigger: "created",
        inactiveHours: 72,
        conditions: [{ field: "budgetCents", operator: "gte", value: 2000000 }],
        actions: [
          {
            type: "notify",
            value:
              "High-value opportunity received. Review with the sales manager.",
            delayHours: 24,
          },
        ],
      },
      {
        name: "Keep follow-ups on track",
        description:
          "Create an internal reminder when an open task becomes due.",
        enabled: true,
        trigger: "followup_due",
        inactiveHours: 72,
        conditions: [],
        actions: [
          {
            type: "notify",
            value:
              "A follow-up is due. Continue the conversation with your lead.",
            delayHours: 24,
          },
        ],
      },
      {
        name: "Re-engage quiet opportunities",
        description:
          "Bring inactive opportunities back into focus after three days.",
        enabled: false,
        trigger: "inactive",
        inactiveHours: 72,
        conditions: [
          { field: "stage", operator: "equals", value: "Qualified" },
        ],
        actions: [
          {
            type: "task",
            value: "Reconnect with this quiet opportunity",
            delayHours: 24,
          },
        ],
      },
    ];
    for (const data of flows) {
      const [flow] = await Workflow.create(
        [{ ...data, workspace: workspace._id }],
        { session },
      );
      await WorkflowVersion.create(
        [{ ...data, workflow: flow._id, version: 1, workspace: workspace._id }],
        { session },
      );
    }
    await MessageTemplate.create(
      [
        {
          workspace: workspace._id,
          name: "Enquiry acknowledgement",
          subject: "Thanks for reaching out",
          body: "Your enquiry has been received. Your assigned specialist will follow up shortly.",
        },
      ],
      { session },
    );
    await DemoMessage.create(
      [
        {
          workspace: workspace._id,
          subject: "Welcome to your private LeadFlow workspace",
          body: "Explore a complete CRM with live automation jobs. All contacts are fictional and every message stays here. Your workspace expires in 24 hours.",
          kind: "welcome",
          effectKey: "welcome",
        },
      ],
      { session },
    );
    await AuditLog.create(
      [
        {
          workspace: workspace._id,
          actor: users[0]._id,
          action: "workspace.created",
          detail: "Isolated demo initialized with fictional records.",
        },
      ],
      { session },
    );
  });
  return workspace;
}
