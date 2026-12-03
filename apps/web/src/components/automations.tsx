"use client";
import { handleActionError } from "./common";
import { useState } from "react";
import { toast } from "sonner";
import {
  Plus,
  Zap,
  ArrowRight,
  GitBranch,
  UserRound,
  Clock3,
  Mail,
  Bell,
  Check,
  Play,
  RotateCcw,
  X,
  Settings2,
  Workflow as WorkflowIcon,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import {
  services,
  sources,
  stages,
  triggers,
  type WorkflowInput,
  type Action,
} from "@leadflow/shared";
import type { Auth, Workflow, Execution, Paged, Person } from "@/lib/types";
import { date } from "@/lib/api";
import {
  useData,
  useAction,
  Loading,
  ErrorState,
  PageTitle,
  Panel,
  Empty,
  Badge,
  Pending,
} from "./common";
import { Button } from "./ui/button";
import { Modal } from "./ui/dialog";
const triggerLabels: Record<string, string> = {
  enquiry: "New enquiry received",
  created: "Lead created",
  status_changed: "Lead stage changed",
  followup_due: "Follow-up becomes due",
  inactive: "Lead becomes inactive",
};
const actionLabels: Record<Action["type"], string> = {
  upsert: "Create or update lead",
  assign: "Assign representative",
  task: "Create follow-up task",
  status: "Update lead stage",
  acknowledge: "Generate acknowledgement",
  notify: "Create internal notification",
};
const actionIcons = {
  upsert: WorkflowIcon,
  assign: UserRound,
  task: Clock3,
  status: GitBranch,
  acknowledge: Mail,
  notify: Bell,
};
const blank: WorkflowInput = {
  name: "",
  description: "",
  enabled: true,
  trigger: "enquiry",
  inactiveHours: 72,
  conditions: [],
  actions: [{ type: "assign", value: "round_robin", delayHours: 24 }],
};
const inputOf = (w: Workflow): WorkflowInput => ({
  name: w.name,
  description: w.description || "",
  enabled: w.enabled,
  trigger: w.trigger as WorkflowInput["trigger"],
  inactiveHours: w.inactiveHours,
  conditions: w.conditions,
  actions: w.actions,
});
export function Automations({
  auth,
  onLead,
  executionId,
  setExecutionId,
}: {
  auth: Auth;
  onLead: (id: string) => void;
  executionId: string | null;
  setExecutionId: (id: string | null) => void;
}) {
  const [tab, setTab] = useState("workflows");
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Workflow | "new" | null>(null);
  const query = useData<Workflow[]>("/workflows", true, 10000);
  const executions = useData<Paged<Execution>>(
    `/executions?page=${page}&limit=10`,
    true,
    3000,
  );
  const action = useAction();
  const canEdit = auth.role !== "rep";
  return (
    <>
      <PageTitle
        eyebrow="AUTOMATION / WORKFLOWS"
        title="Good systems make room for people."
        description="Turn everyday tasks into thoughtful, reliable workflows that work in the background."
      >
        {canEdit && (
          <Button onClick={() => setEditing("new")}>
            <Plus size={17} />
            Create workflow
          </Button>
        )}
      </PageTitle>
      <div className="toolbar">
        <div className="tabs">
          <button
            className={tab === "workflows" ? "active" : ""}
            onClick={() => setTab("workflows")}
          >
            Your workflows <span>{query.data?.length || 0}</span>
          </button>
          <button
            className={tab === "executions" ? "active" : ""}
            onClick={() => setTab("executions")}
          >
            Execution history <span>{executions.data?.total || 0}</span>
          </button>
        </div>
        <span className="live-indicator">
          <i />
          Persistent worker
        </span>
      </div>
      {tab === "workflows" ? (
        query.isPending ? (
          <Loading />
        ) : query.error ? (
          <ErrorState error={query.error} retry={() => void query.refetch()} />
        ) : (
          <div className="workflow-grid">
            {query.data?.map((w) => (
              <article className="workflow-card panel" key={w._id}>
                <div className="workflow-card-top">
                  <span
                    className={`workflow-symbol ${w.enabled ? "" : "disabled"}`}
                  >
                    <Zap size={22} />
                  </span>
                  <button
                    className={`switch ${w.enabled ? "on" : ""}`}
                    role="switch"
                    aria-checked={w.enabled}
                    aria-label={`Enable ${w.name}`}
                    disabled={!canEdit || action.isPending}
                    onClick={async () => {
                      try {
                        await action.mutateAsync({
                          path: `/workflows/${w._id}`,
                          method: "PATCH",
                          body: { ...inputOf(w), enabled: !w.enabled },
                        });
                        toast.success(
                          w.enabled ? "Workflow paused" : "Workflow enabled",
                        );
                      } catch (error) {
                        handleActionError(error);
                      }
                    }}
                  >
                    <i />
                  </button>
                </div>
                <h2>{w.name}</h2>
                <p>{w.description}</p>
                <div className="workflow-trigger">
                  <Zap size={14} />
                  {triggerLabels[w.trigger]}
                </div>
                <div className="workflow-diagram">
                  <span>
                    <Zap size={16} />
                  </span>
                  <i />
                  <span>
                    <GitBranch size={16} />
                  </span>
                  <i />
                  <span>
                    <Check size={16} />
                  </span>
                  <b>{w.actions.length} actions</b>
                </div>
                <div className="workflow-card-bottom">
                  <span>
                    <i
                      className={`dot ${w.enabled ? "dot-green" : "dot-gray"}`}
                    />
                    {w.enabled ? "Active" : "Paused"}
                    <small>v{w.version}</small>
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditing(w)}
                  >
                    <Settings2 size={14} />
                    {canEdit ? "Configure" : "View workflow"}
                  </Button>
                </div>
              </article>
            ))}
            {canEdit && (
              <button
                className="new-workflow-card"
                onClick={() => setEditing("new")}
              >
                <span>
                  <Plus size={24} />
                </span>
                <b>A little less repetitive work.</b>
                <p>Create your next automation</p>
              </button>
            )}
          </div>
        )
      ) : executions.isPending ? (
        <Loading />
      ) : executions.error ? (
        <ErrorState
          error={executions.error}
          retry={() => void executions.refetch()}
        />
      ) : (
        <Panel
          title="Execution history"
          subtitle="A real record of every trigger, action and outcome."
        >
          {executions.data?.items.length ? (
            <>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Workflow</th>
                      <th>Lead</th>
                      <th>Outcome</th>
                      <th>Steps</th>
                      <th>Attempts</th>
                      <th>Started</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {executions.data.items.map((e) => (
                      <tr key={e._id}>
                        <td>
                          <b>{e.workflow?.name || "Workflow"}</b>
                          {e.controlledFailure && (
                            <small>Controlled failure scenario</small>
                          )}
                        </td>
                        <td>{e.lead?.name || "Lead"}</td>
                        <td>
                          <Badge value={e.status} />
                        </td>
                        <td>{e.steps.length} completed</td>
                        <td>{e.attempts}</td>
                        <td>{date(e.createdAt)}</td>
                        <td>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setExecutionId(e._id)}
                          >
                            Inspect
                            <ArrowRight size={14} />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="pagination">
                <span>{executions.data.total} executions</span>
                <div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page === 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    <ChevronLeft size={14} />
                    Previous
                  </Button>
                  <span>Page {page}</span>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={page >= executions.data.pages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                    <ChevronRight size={14} />
                  </Button>
                </div>
              </div>
            </>
          ) : (
            <Empty
              title="Your workflows are ready"
              text="Submit an enquiry in Capture studio to start your first execution."
            />
          )}
        </Panel>
      )}
      {editing && (
        <WorkflowEditor
          workflow={editing}
          canEdit={canEdit}
          onClose={() => setEditing(null)}
          onExecution={(id) => {
            setEditing(null);
            setExecutionId(id);
          }}
        />
      )}
      <ExecutionInspector
        id={executionId}
        onClose={() => setExecutionId(null)}
        canRetry={canEdit}
        onLead={onLead}
      />
    </>
  );
}
function WorkflowEditor({
  workflow,
  canEdit,
  onClose,
  onExecution,
}: {
  workflow: Workflow | "new";
  canEdit: boolean;
  onClose: () => void;
  onExecution: (id: string) => void;
}) {
  const [data, setData] = useState<WorkflowInput>(
    workflow === "new" ? structuredClone(blank) : inputOf(workflow),
  );
  const [result, setResult] = useState("");
  const action = useAction();
  const team = useData<Person[]>("/team");
  const updateAction = (i: number, patch: Partial<Action>) =>
    setData((d) => ({
      ...d,
      actions: d.actions.map((a, k) => (k === i ? { ...a, ...patch } : a)),
    }));
  async function save() {
    try {
      await action.mutateAsync({
        path: workflow === "new" ? "/workflows" : `/workflows/${workflow._id}`,
        method: workflow === "new" ? "POST" : "PATCH",
        body: data,
      });
      toast.success("Workflow saved as an immutable version");
      onClose();
    } catch (error) {
      handleActionError(error);
    }
  }
  async function test(execute: boolean) {
    try {
      if (workflow === "new") {
        toast.info("Save the workflow before testing it.");
        return;
      }
      const response = await action.mutateAsync({
        path: `/workflows/${workflow._id}/test`,
        body: {
          sample: {
            name: "Taylor Ellis",
            email: `taylor.${crypto.randomUUID().slice(0, 8)}@example.com`,
            phone: "",
            company: "Daybreak Studio",
            service: "Business automation",
            budgetCents: 2500000,
            message: "Testing the saved workflow with fictional sample data.",
            source: "Manual",
          },
          execute,
        },
      });
      if (execute) onExecution(String(response.executionId));
      else setResult(String(response.message));
    } catch (error) {
      handleActionError(error);
    }
  }
  return (
    <Modal
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title={workflow === "new" ? "Build a thoughtful workflow" : data.name}
      description="A bounded sequence: one trigger, optional conditions, up to ten actions. No cycles."
      wide
    >
      <div className="builder">
        <div className="form-grid">
          <label>
            Workflow name
            <input
              maxLength={80}
              value={data.name}
              disabled={!canEdit}
              onChange={(e) => setData({ ...data, name: e.target.value })}
            />
          </label>
          <label>
            Description
            <input
              maxLength={240}
              value={data.description}
              disabled={!canEdit}
              onChange={(e) =>
                setData({ ...data, description: e.target.value })
              }
            />
          </label>
        </div>
        <div className="builder-section">
          <div className="builder-step-icon">
            <Zap size={19} />
          </div>
          <div className="builder-content">
            <span className="eyebrow">01 / WHEN THIS HAPPENS</span>
            <label>
              Trigger
              <select
                disabled={!canEdit}
                value={data.trigger}
                onChange={(e) =>
                  setData({
                    ...data,
                    trigger: e.target.value as WorkflowInput["trigger"],
                  })
                }
              >
                {triggers.map((t) => (
                  <option value={t} key={t}>
                    {triggerLabels[t]}
                  </option>
                ))}
              </select>
            </label>
            {data.trigger === "inactive" && (
              <label>
                Inactive for (hours)
                <input
                  type="number"
                  min={1}
                  max={720}
                  disabled={!canEdit}
                  value={data.inactiveHours}
                  onChange={(e) =>
                    setData({ ...data, inactiveHours: Number(e.target.value) })
                  }
                />
              </label>
            )}
          </div>
        </div>
        <div className="builder-section">
          <div className="builder-step-icon secondary">
            <GitBranch size={19} />
          </div>
          <div className="builder-content">
            <span className="eyebrow">02 / ONLY IF ALL CONDITIONS MATCH</span>
            {data.conditions.map((c, i) => (
              <div className="condition-row" key={i}>
                <select
                  aria-label={`Condition ${i + 1} field`}
                  disabled={!canEdit}
                  value={c.field}
                  onChange={(e) => {
                    const field = e.target.value as typeof c.field;
                    setData((d) => ({
                      ...d,
                      conditions: d.conditions.map((v, k) =>
                        k === i
                          ? {
                              field,
                              operator: "equals",
                              value:
                                field === "duplicate"
                                  ? false
                                  : field === "budgetCents"
                                    ? 2000000
                                    : field === "service"
                                      ? services[0]
                                      : field === "stage"
                                        ? stages[0]
                                        : field === "source"
                                          ? sources[0]
                                          : team.data?.find(
                                              (p) => p.role === "rep",
                                            )?._id || "",
                            }
                          : v,
                      ),
                    }));
                  }}
                >
                  {[
                    "service",
                    "budgetCents",
                    "source",
                    "duplicate",
                    "stage",
                    "assignee",
                  ].map((v) => (
                    <option key={v} value={v}>
                      {
                        {
                          service: "Requested service",
                          budgetCents: "Budget (USD cents)",
                          source: "Lead source",
                          duplicate: "Existing duplicate",
                          stage: "Current stage",
                          assignee: "Assigned representative",
                        }[v]
                      }
                    </option>
                  ))}
                </select>
                <select
                  aria-label={`Condition ${i + 1} operator`}
                  disabled={!canEdit}
                  value={c.operator}
                  onChange={(e) =>
                    setData((d) => ({
                      ...d,
                      conditions: d.conditions.map((v, k) =>
                        k === i
                          ? {
                              ...v,
                              operator: e.target.value as typeof v.operator,
                            }
                          : v,
                      ),
                    }))
                  }
                >
                  <option value="equals">equals</option>
                  {c.field === "budgetCents" && (
                    <>
                      <option value="gte">at least</option>
                      <option value="lte">at most</option>
                    </>
                  )}
                </select>
                {c.field === "budgetCents" ? (
                  <input
                    aria-label={`Condition ${i + 1} value`}
                    disabled={!canEdit}
                    type="number"
                    min={0}
                    value={Number(c.value)}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        conditions: d.conditions.map((v, k) =>
                          k === i ? { ...v, value: Number(e.target.value) } : v,
                        ),
                      }))
                    }
                  />
                ) : (
                  <select
                    aria-label={`Condition ${i + 1} value`}
                    disabled={!canEdit}
                    value={String(c.value)}
                    onChange={(e) =>
                      setData((d) => ({
                        ...d,
                        conditions: d.conditions.map((v, k) =>
                          k === i
                            ? {
                                ...v,
                                value:
                                  c.field === "duplicate"
                                    ? e.target.value === "true"
                                    : e.target.value,
                              }
                            : v,
                        ),
                      }))
                    }
                  >
                    {(c.field === "service"
                      ? services
                      : c.field === "source"
                        ? sources
                        : c.field === "stage"
                          ? stages
                          : c.field === "duplicate"
                            ? ["false", "true"]
                            : team.data
                                ?.filter((p) => p.role === "rep")
                                .map((p) => p._id) || []
                    ).map((v) => (
                      <option key={v} value={v}>
                        {team.data?.find((p) => p._id === v)?.name || v}
                      </option>
                    ))}
                  </select>
                )}
                {canEdit && (
                  <button
                    className="icon-button"
                    aria-label={`Remove condition ${i + 1}`}
                    onClick={() =>
                      setData((d) => ({
                        ...d,
                        conditions: d.conditions.filter((_, k) => k !== i),
                      }))
                    }
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
            ))}
            {!data.conditions.length && (
              <p className="hint">
                No conditions. Every matching trigger can run this workflow.
              </p>
            )}
            {canEdit && (
              <Button
                variant="ghost"
                size="sm"
                disabled={data.conditions.length >= 8}
                onClick={() =>
                  setData((d) => ({
                    ...d,
                    conditions: [
                      ...d.conditions,
                      {
                        field: "service",
                        operator: "equals",
                        value: services[0],
                      },
                    ],
                  }))
                }
              >
                <Plus size={14} />
                Add condition
              </Button>
            )}
          </div>
        </div>
        <div className="builder-section">
          <div className="builder-step-icon green">
            <Check size={19} />
          </div>
          <div className="builder-content">
            <span className="eyebrow">03 / THEN DO THESE IN ORDER</span>
            {data.actions.map((a, i) => {
              const Icon = actionIcons[a.type];
              return (
                <div className="action-config" key={i}>
                  <div className="action-config-header">
                    <span>
                      <Icon size={16} />
                      <b>Action {i + 1}</b>
                    </span>
                    {canEdit && (
                      <button
                        className="icon-button"
                        aria-label={`Remove action ${i + 1}`}
                        disabled={data.actions.length === 1}
                        onClick={() =>
                          setData((d) => ({
                            ...d,
                            actions: d.actions.filter((_, k) => k !== i),
                          }))
                        }
                      >
                        <X size={15} />
                      </button>
                    )}
                  </div>
                  <select
                    aria-label={`Action ${i + 1} type`}
                    disabled={!canEdit}
                    value={a.type}
                    onChange={(e) => {
                      const type = e.target.value as Action["type"];
                      updateAction(i, {
                        type,
                        value:
                          type === "assign"
                            ? "round_robin"
                            : type === "status"
                              ? "Qualified"
                              : "",
                      });
                    }}
                  >
                    {Object.entries(actionLabels).map(([v, label]) => (
                      <option value={v} key={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                  {a.type === "assign" ? (
                    <label>
                      Assign to
                      <select
                        disabled={!canEdit}
                        value={a.value}
                        onChange={(e) =>
                          updateAction(i, { value: e.target.value })
                        }
                      >
                        <option value="round_robin">
                          Round robin across sales representatives
                        </option>
                        {team.data
                          ?.filter((p) => p.role === "rep")
                          .map((p) => (
                            <option value={p._id} key={p._id}>
                              {p.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  ) : a.type === "status" ? (
                    <label>
                      New stage
                      <select
                        disabled={!canEdit}
                        value={a.value}
                        onChange={(e) =>
                          updateAction(i, { value: e.target.value })
                        }
                      >
                        {stages.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                  ) : ["task", "notify", "upsert"].includes(a.type) ? (
                    <label>
                      {a.type === "task"
                        ? "Task title"
                        : a.type === "upsert"
                          ? "Update project brief (optional)"
                          : "Notification text"}
                      <input
                        disabled={!canEdit}
                        value={a.value}
                        maxLength={200}
                        onChange={(e) =>
                          updateAction(i, { value: e.target.value })
                        }
                      />
                    </label>
                  ) : (
                    <p className="hint">
                      {a.type === "acknowledge"
                        ? "Records a personal acknowledgement inside the demo inbox. No real email is sent."
                        : "Verifies the captured lead. Normalization and deduplication are enforced at capture."}
                    </p>
                  )}
                  {a.type === "task" && (
                    <label>
                      Due in (hours)
                      <input
                        disabled={!canEdit}
                        type="number"
                        min={1}
                        max={720}
                        value={a.delayHours}
                        onChange={(e) =>
                          updateAction(i, {
                            delayHours: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  )}
                </div>
              );
            })}
            {canEdit && (
              <Button
                variant="outline"
                size="sm"
                disabled={data.actions.length >= 10}
                onClick={() =>
                  setData((d) => ({
                    ...d,
                    actions: [
                      ...d.actions,
                      {
                        type: "task",
                        value: "Follow up with lead",
                        delayHours: 24,
                      },
                    ],
                  }))
                }
              >
                <Plus size={14} />
                Add action
              </Button>
            )}
          </div>
        </div>
        {result && (
          <div className="simulation-notice">
            <ShieldCheck size={18} />
            {result}
          </div>
        )}
        <div className="form-footer">
          <span className="hint">Tests use the last saved version.</span>
          <div>
            {workflow !== "new" && canEdit && (
              <>
                <Button
                  variant="outline"
                  disabled={action.isPending}
                  onClick={() => void test(false)}
                >
                  Check conditions
                </Button>
                <Button
                  variant="outline"
                  disabled={action.isPending}
                  onClick={() => void test(true)}
                >
                  <Play size={14} />
                  Run sample
                </Button>
              </>
            )}
            {canEdit && (
              <Button
                disabled={action.isPending || data.name.length < 3}
                onClick={() => void save()}
              >
                <Pending pending={action.isPending}>Save workflow</Pending>
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
export function ExecutionInspector({
  id,
  onClose,
  canRetry,
  onLead,
}: {
  id: string | null;
  onClose: () => void;
  canRetry: boolean;
  onLead: (id: string) => void;
}) {
  const query = useData<Execution>(`/executions/${id}`, Boolean(id), 1000);
  const action = useAction();
  const run = query.data;
  return (
    <Modal
      open={Boolean(id)}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
      title="Inside the automation"
      description="Live progress from the dedicated background worker."
    >
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : (
        run && (
          <>
            <div className="execution-summary">
              <div>
                <h3>{run.workflow?.name}</h3>
                <p>
                  {run.lead?.company} · {run.lead?.name}
                </p>
              </div>
              <Badge value={run.status} />
            </div>
            <div className="execution-meta">
              <span>
                Attempts <b>{run.attempts} / 12 max</b>
              </span>
              <span>
                Completed steps{" "}
                <b>
                  {run.steps.length} / {run.version?.actions.length || 0}
                </b>
              </span>
            </div>
            <div className="execution-steps">
              {run.version?.actions.map((a, i) => {
                const step = run.steps.find((s) => s.index === i);
                const Icon = actionIcons[a.type];
                return (
                  <div
                    className={`execution-step ${step ? "done" : ""}`}
                    key={i}
                  >
                    <span>
                      {step ? (
                        <Check size={18} />
                      ) : run.status === "running" && i === run.steps.length ? (
                        <Loader2 size={18} className="animate-spin" />
                      ) : (
                        <Icon size={18} />
                      )}
                    </span>
                    <div>
                      <b>{actionLabels[a.type]}</b>
                      <p>
                        {step?.detail ||
                          (run.status === "skipped"
                            ? "Conditions did not match"
                            : run.status === "failed" && i === run.steps.length
                              ? "Awaiting recovery"
                              : "Waiting for previous steps")}
                      </p>
                    </div>
                    {step && <small>Saved</small>}
                  </div>
                );
              })}
            </div>
            {run.error && (
              <div className="failure-notice">
                <AlertTriangle size={20} />
                <div>
                  <b>
                    {run.status === "failed"
                      ? "This execution needs a hand."
                      : "Retrying with exponential backoff…"}
                  </b>
                  <p>{run.error}</p>
                  <small>
                    Completed steps are checkpointed. Retrying will preserve
                    their effects.
                  </small>
                </div>
              </div>
            )}
            <div className="form-footer">
              <span className="hint">No external messages are sent.</span>
              <div>
                {run.lead && (
                  <Button
                    variant="outline"
                    onClick={() => {
                      onClose();
                      onLead(run.lead!._id);
                    }}
                  >
                    Open lead
                  </Button>
                )}
                {run.status === "failed" && canRetry && (
                  <Button
                    disabled={action.isPending || run.attempts >= 12}
                    onClick={async () => {
                      try {
                        await action.mutateAsync({
                          path: `/executions/${id}/retry`,
                        });
                        toast.success(
                          "Recovery queued. Completed actions will be preserved.",
                        );
                      } catch (error) {
                        handleActionError(error);
                      }
                    }}
                  >
                    <RotateCcw size={15} />
                    Retry safely
                  </Button>
                )}
              </div>
            </div>
          </>
        )
      )}
    </Modal>
  );
}
