"use client";
import { handleActionError } from "./common";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Globe,
  Code2,
  FileUp,
  Webhook,
  ArrowUpRight,
  Copy,
  Download,
  Check,
  ArrowRight,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  RotateCcw,
  AlertTriangle,
} from "lucide-react";
import type { Auth, Lead, Execution, Paged } from "@/lib/types";
import { api } from "@/lib/api";
import { useData, useAction, PageTitle, Panel, Badge, Pending } from "./common";
import { Button } from "./ui/button";
import { LeadForm } from "./leads";
export const sampleCsv =
  "name,email,phone,company,service,budgetCents,message\nEmery Lane,emery.lane@example.com,+1 202 555 0177,Driftwood Studio,Web development,1800000,We need a considered website for our growing design studio.\nRiley Parker,riley.parker@example.com,+1 202 555 0178,Fieldwork Supply,Cloud & DevOps,3200000,Looking for a partner to streamline our cloud infrastructure.";
export function Capture({
  auth,
  onLead,
  onExecution,
  navigate,
}: {
  auth: Auth;
  onLead: (id: string) => void;
  onExecution: (id: string) => void;
  navigate: (v: string) => void;
}) {
  const [tab, setTab] = useState("website");
  const [failure, setFailure] = useState(false);
  const [result, setResult] = useState<{
    leadId: string;
    duplicate: boolean;
  } | null>(null);
  const action = useAction();
  const client = useQueryClient();
  const runs = useData<Paged<Execution>>(
    "/executions?limit=100",
    Boolean(result),
    1500,
  );
  const current =
    runs.data?.items.filter((e) => e.lead?._id === result?.leadId) || [];
  async function duplicate() {
    try {
      if (!result) return;
      const { lead } = await api<{
        lead: Lead;
      }>(`/leads/${result.leadId}`);
      const response = await action.mutateAsync({
        path: "/enquiries",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: {
          name: lead.name,
          email: lead.email,
          phone: lead.phone,
          company: lead.company,
          service: lead.service,
          budgetCents: lead.budgetCents,
          message:
            "Following up on our original enquiry. We would love to connect.",
          source: "Website",
        },
      });
      setResult({
        leadId: String(response.leadId),
        duplicate: Boolean(response.duplicate),
      });
      toast.success(
        "Duplicate detected. One lead, with the full enquiry history.",
      );
    } catch (error) {
      handleActionError(error);
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="EXPLORE / CAPTURE STUDIO"
        title="From first hello to a connected workflow."
        description="Step into your customer’s shoes. Send an enquiry, then follow its real journey."
      />
      <div className="capture-layout">
        <div>
          <div className="tabs capture-tabs">
            {[
              { id: "website", label: "Website form", icon: Globe },
              { id: "embed", label: "Embed", icon: Code2 },
              { id: "csv", label: "CSV import", icon: FileUp },
              { id: "webhook", label: "Webhook", icon: Webhook },
            ]
              .filter(
                (v) =>
                  auth.role !== "rep" || ["website", "embed"].includes(v.id),
              )
              .map((t) => (
                <button
                  key={t.id}
                  className={tab === t.id ? "active" : ""}
                  onClick={() => setTab(t.id)}
                >
                  <t.icon size={15} />
                  {t.label}
                </button>
              ))}
          </div>
          {tab === "website" ? (
            <div className="fictional-site">
              <div className="fictional-nav">
                <span className="northstar-logo">
                  <Sparkles size={22} />
                  northstar<span>digital</span>
                </span>
                <span className="fictional-label">
                  Fictional business website
                </span>
              </div>
              <div className="fictional-intro">
                <span className="eyebrow">
                  A GOOD PLACE TO START SOMETHING.
                </span>
                <h2>
                  Big ideas start with
                  <br />a simple conversation.
                </h2>
                <p>
                  Tell us what you’re building. We’ll bring the clarity, craft
                  and technology to help you get there.
                </p>
                <div className="fictional-points">
                  <span>
                    <CheckCircle2 size={14} />
                    Thoughtful solutions
                  </span>
                  <span>
                    <CheckCircle2 size={14} />
                    Real human connection
                  </span>
                </div>
              </div>
              <div className="fictional-form">
                <h3>Let’s make something meaningful.</h3>
                <p>Your next chapter is one enquiry away.</p>
                <LeadForm
                  captureMode
                  controlledFailure={failure}
                  onSuccess={(v) => {
                    setResult(v);
                    void client.invalidateQueries();
                  }}
                />
                {auth.role !== "rep" && (
                  <label className="failure-toggle">
                    <input
                      type="checkbox"
                      checked={failure}
                      onChange={(e) => setFailure(e.target.checked)}
                    />
                    <span>
                      Test a controlled failure{" "}
                      <small>
                        Fails after acknowledgement; recovers with a safe manual
                        retry.
                      </small>
                    </span>
                  </label>
                )}
              </div>
              <div className="fictional-footer">
                <ShieldCheck size={14} />
                Demo capture only. Please use fictional contact information.
              </div>
            </div>
          ) : tab === "embed" ? (
            <Panel
              title="A small form. A connected experience."
              subtitle="This embedded form submits to the same secure API and automation pipeline."
            >
              <div className="embed-panel">
                <div className="code-box">
                  <code>
                    {
                      '<iframe src="YOUR_LEADFLOW_URL/embed" title="Northstar enquiry" width="100%" height="760"></iframe>'
                    }
                  </code>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void navigator.clipboard
                        .writeText(
                          `<iframe src="${window.location.origin}/embed" title="Northstar enquiry" width="100%" height="760"></iframe>`,
                        )
                        .then(() => toast.success("Embed code copied"))
                        .catch(() =>
                          toast.error(
                            "Clipboard unavailable. Select and copy the snippet.",
                          ),
                        );
                    }}
                  >
                    <Copy size={14} />
                    Copy embed
                  </Button>
                </div>
                <p className="hint">
                  This demo embed is restricted to the LeadFlow origin and uses
                  the current visitor’s session. Production cross-site embedding
                  requires a dedicated public form-token flow.
                </p>
                <iframe
                  src="/embed"
                  title="Embedded Northstar enquiry"
                  className="embed-frame"
                />
              </div>
            </Panel>
          ) : tab === "csv" ? (
            <CsvImport />
          ) : (
            <WebhookPanel auth={auth} />
          )}
        </div>
        <aside className="capture-aside">
          <div className="panel journey-panel">
            <span className="tiny-label">THE LIVE DEMO JOURNEY</span>
            <h2>A lead’s first few moments.</h2>
            <p>One enquiry. A connected series of real backend actions.</p>
            <ol className="journey-list">
              {[
                {
                  title: "A new enquiry arrives",
                  text: "Contact details are normalized and checked for duplicates.",
                  done: !!result,
                },
                {
                  title: "The workflow takes over",
                  text: "A persistent job joins the automation queue.",
                  done: current.length > 0,
                },
                {
                  title: "The right person, assigned",
                  text: "Your sales team receives the next conversation.",
                  done: current.some((e) =>
                    e.steps.some((s) => s.type === "assign"),
                  ),
                },
                {
                  title: "A thoughtful acknowledgement",
                  text: "A personal message appears in the demo inbox.",
                  done: current.some((e) =>
                    e.steps.some((s) => s.type === "acknowledge"),
                  ),
                },
                {
                  title: "The next step, already planned",
                  text: "A follow-up task keeps the connection moving.",
                  done: current.some((e) =>
                    e.steps.some((s) => s.type === "task"),
                  ),
                },
              ].map((s, i) => (
                <li key={s.title} className={s.done ? "done" : ""}>
                  <span>{s.done ? <Check size={14} /> : i + 1}</span>
                  <div>
                    <b>{s.title}</b>
                    <p>{s.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            {result && (
              <div className="capture-result">
                <Badge value={result.duplicate ? "Duplicate" : "Captured"} />
                <p>
                  {result.duplicate
                    ? "Your second enquiry joined the original lead. History preserved."
                    : "Your enquiry has been saved. Watch the worker take it from here."}
                </p>
                <Button variant="outline" onClick={() => onLead(result.leadId)}>
                  Find it in the CRM
                  <ArrowUpRight size={14} />
                </Button>
                <Button
                  variant="ghost"
                  disabled={action.isPending}
                  onClick={() => void duplicate()}
                >
                  <RotateCcw size={14} />
                  Submit same enquiry again
                </Button>
              </div>
            )}
          </div>
          {current.length > 0 && (
            <Panel
              title="Actual executions"
              subtitle="Live from the background worker."
            >
              <div className="capture-executions">
                {current.map((e) => (
                  <button key={e._id} onClick={() => onExecution(e._id)}>
                    <span>
                      <b>{e.workflow?.name}</b>
                      <small>
                        {e.steps.length} steps saved · {e.attempts} attempts
                      </small>
                    </span>
                    <Badge value={e.status} />
                  </button>
                ))}
              </div>
            </Panel>
          )}
          <div className="aside-note">
            <ShieldCheck size={20} />
            <b>Yours to explore.</b>
            <p>
              Your workspace is private, fictional and expires in 24 hours.
              Messages stay inside the application.
            </p>
            <button className="text-link" onClick={() => navigate("inbox")}>
              Open the demo inbox
              <ArrowRight size={14} />
            </button>
          </div>
        </aside>
      </div>
    </>
  );
}
function CsvImport() {
  const [csv, setCsv] = useState(sampleCsv);
  const [results, setResults] = useState<
    {
      row: number;
      leadId?: string;
      duplicate?: boolean;
      replayed?: boolean;
      error?: string;
    }[]
  >([]);
  const action = useAction();
  return (
    <Panel
      title="Bring your contacts along."
      subtitle="Validate and import up to 50 fictional leads at a time."
    >
      <div className="padded">
        <div className="simulation-notice">
          <FileUp size={18} />
          <span>
            All rows are validated first. Each valid lead is committed
            independently; per-row outcomes are reported.
          </span>
        </div>
        <div className="csv-actions">
          <label className="btn btn-outline">
            Choose CSV file
            <input
              className="sr-only"
              type="file"
              accept=".csv,text/csv"
              onChange={async (e) => {
                try {
                  const file = e.target.files?.[0];
                  if (file) {
                    if (file.size > 100000) {
                      toast.error("Choose a CSV under 100 KB.");
                      return;
                    }
                    setCsv(await file.text());
                    setResults([]);
                  }
                } catch (error) {
                  handleActionError(error);
                }
              }}
            />
          </label>
          <Button
            variant="ghost"
            onClick={() => {
              const url = URL.createObjectURL(
                new Blob([sampleCsv], { type: "text/csv" }),
              );
              const el = document.createElement("a");
              el.href = url;
              el.download = "leadflow-sample.csv";
              el.click();
              URL.revokeObjectURL(url);
            }}
          >
            <Download size={15} />
            Sample CSV
          </Button>
        </div>
        <label>
          CSV content
          <textarea
            className="code-input"
            rows={12}
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
          />
        </label>
        <p className="hint">
          Required columns: name, email, phone, company, service, budgetCents,
          message. Budget uses integer USD cents. Source is set to CSV.
        </p>
        <Button
          disabled={action.isPending || !csv.trim()}
          onClick={async () => {
            try {
              const response = await action.mutateAsync({
                path: "/imports",
                body: { csv },
                headers: { "Idempotency-Key": crypto.randomUUID() },
              });
              const rows = response.results as typeof results;
              setResults(rows);
              toast.success(
                `Import finished: ${rows.filter((v) => !v.error).length} rows processed.`,
              );
            } catch (error) {
              handleActionError(error);
            }
          }}
        >
          <Pending pending={action.isPending}>Validate & import</Pending>
          <ArrowRight size={15} />
        </Button>
        {results.length > 0 && (
          <div className="import-results">
            {results.map((r) => (
              <div key={r.row}>
                {r.error ? <AlertTriangle size={15} /> : <Check size={15} />}
                <span>
                  Row {r.row}:{" "}
                  {r.error ||
                    (r.duplicate
                      ? "Duplicate preserved"
                      : r.replayed
                        ? "Idempotent replay"
                        : "Lead created")}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Panel>
  );
}
export function WebhookPanel({ auth }: { auth: Auth }) {
  const [token, setToken] = useState("");
  const action = useAction();
  const endpoint = `/api/webhooks/${auth.workspace}`;
  const payload = JSON.stringify(
    {
      name: "Jamie Rivers",
      email: "jamie.rivers@example.com",
      phone: "",
      company: "Meadow Labs",
      service: "Business automation",
      budgetCents: 1200000,
      message: "A fictional integration enquiry.",
      source: "Webhook",
    },
    null,
    2,
  );
  return (
    <Panel
      title="Connect a test integration."
      subtitle="Authenticated capture with workspace-bound keys and idempotent requests."
    >
      <div className="padded">
        <label>
          Webhook endpoint
          <input readOnly value={endpoint} />
        </label>
        <p className="hint">
          Send JSON with X-Webhook-Key and Idempotency-Key headers. Repeating
          the same key and payload returns the original result; a changed
          payload is rejected.
        </p>
        {auth.role === "admin" ? (
          <>
            <Button
              variant="outline"
              disabled={action.isPending}
              onClick={async () => {
                try {
                  const response = await action.mutateAsync({
                    path: "/settings/webhook-key",
                  });
                  setToken(String(response.key));
                  toast.success(
                    "Webhook key rotated. Previous keys are now invalid.",
                  );
                } catch (error) {
                  handleActionError(error);
                }
              }}
            >
              Generate / rotate test key
            </Button>
            {token && (
              <>
                <label className="token-label">
                  Your key (shown only until you leave this page)
                  <input readOnly value={token} />
                </label>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(token)
                      .then(() => toast.success("Key copied"))
                      .catch(() => toast.error("Clipboard unavailable"))
                  }
                >
                  <Copy size={14} />
                  Copy key
                </Button>
                <Button
                  className="ml-2"
                  size="sm"
                  disabled={action.isPending}
                  onClick={async () => {
                    try {
                      await action.mutateAsync({
                        path: `/webhooks/${auth.workspace}`,
                        headers: {
                          "X-Webhook-Key": token,
                          "Idempotency-Key": crypto.randomUUID(),
                        },
                        body: JSON.parse(payload),
                      });
                      toast.success(
                        "Authenticated webhook accepted and queued",
                      );
                    } catch (error) {
                      handleActionError(error);
                    }
                  }}
                >
                  Send test webhook
                  <ArrowUpRight size={14} />
                </Button>
              </>
            )}
          </>
        ) : (
          <div className="simulation-notice">
            <ShieldCheck size={18} />
            Ask the workspace administrator to rotate a webhook key, or switch
            to the fictional administrator account in Settings.
          </div>
        )}
        <h3 className="section-label">Sample JSON payload</h3>
        <pre className="code-box">{payload}</pre>
        <p className="hint">
          Use your public LeadFlow origin followed by the endpoint above.
          Workspace expiry and API limits apply to webhook requests too.
        </p>
      </div>
    </Panel>
  );
}
