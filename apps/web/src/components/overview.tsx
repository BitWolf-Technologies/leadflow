"use client";
import { useState } from "react";
import {
  Users,
  ArrowUpRight,
  Target,
  Clock3,
  Plus,
  ArrowRight,
  Zap,
  Check,
  GitBranch,
  MessageSquare,
  MousePointer2,
  Download,
  TrendingUp,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import type { Analytics, Dashboard, Lead } from "@/lib/types";
import { date, money, pct } from "@/lib/api";
import {
  useData,
  Loading,
  ErrorState,
  PageTitle,
  Panel,
  Badge,
  Avatar,
  TextLink,
  Empty,
} from "./common";
import { Button } from "./ui/button";
export const colors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
];
export function Overview({
  navigate,
  onLead,
  onNew,
  analyticsOnly = false,
}: {
  navigate: (v: string) => void;
  onLead: (id: string) => void;
  onNew: () => void;
  analyticsOnly?: boolean;
}) {
  const stats = useData<Analytics>("/analytics", true, 15000);
  const dash = useData<Dashboard>("/dashboard", true, 15000);
  const [range, setRange] = useState("30");
  if (stats.isPending || dash.isPending) return <Loading />;
  if (stats.error || dash.error)
    return (
      <ErrorState
        error={(stats.error || dash.error)!}
        retry={() => {
          void stats.refetch();
          void dash.refetch();
        }}
      />
    );
  const a = stats.data!,
    d = dash.data!;
  const t = a.totals;
  const done = a.executionStats.find((v) => v._id === "completed")?.count || 0;
  const failed = a.executionStats.find((v) => v._id === "failed")?.count || 0;
  const completedTasks = a.taskStats.find((v) => v._id === true)?.count || 0;
  const totalTasks = a.taskStats.reduce((s, v) => s + v.count, 0);
  const trend = a.trend
    .filter((v) => +new Date(v._id) >= Date.now() - Number(range) * 86_400_000)
    .map((v) => ({ ...v, label: date(v._id) }));
  const exportReport = () => {
    const blob = new Blob([JSON.stringify(a, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "leadflow-analytics.json";
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <>
      <PageTitle
        eyebrow={
          analyticsOnly
            ? "INTELLIGENCE / ANALYTICS"
            : "YOUR WORKSPACE, AT A GLANCE"
        }
        title={
          analyticsOnly
            ? "The story behind your sales."
            : "Good things are in the pipeline."
        }
        description={
          analyticsOnly
            ? "Real insights from your leads, your team, and every conversation."
            : "A little clarity. A lot of possibility. Here’s how your business is moving."
        }
      >
        <Button variant="outline" onClick={exportReport}>
          <Download size={16} />
          Export report
        </Button>
        <Button onClick={onNew}>
          <Plus size={17} />
          New lead
        </Button>
      </PageTitle>
      {!analyticsOnly && (
        <div className="welcome-banner">
          <div className="banner-icon">
            <Zap size={23} />
          </div>
          <div>
            <span className="tiny-label">LESS BUSYWORK. MORE BUSINESS.</span>
            <h3>Let your next lead find its flow.</h3>
            <p>
              Capture an enquiry and watch your automations take it from there.
            </p>
          </div>
          <div className="mini-flow" aria-hidden="true">
            <span>
              <MousePointer2 size={16} />
            </span>
            <i />
            <span>
              <GitBranch size={16} />
            </span>
            <i />
            <span>
              <Check size={16} />
            </span>
          </div>
          <Button variant="outline" onClick={() => navigate("capture")}>
            Try the live flow
            <ArrowUpRight size={16} />
          </Button>
        </div>
      )}
      <div className="stats-grid">
        {[
          {
            label: "Total leads",
            value: t.total,
            icon: Users,
            foot: `${t.new} new opportunities`,
            tone: "primary",
          },
          {
            label: "Open pipeline value",
            value: money(t.pipelineValue, true),
            icon: TrendingUp,
            foot: "Across active opportunities",
            tone: "secondary",
          },
          {
            label: "Conversion rate",
            value: pct(t.won, t.total),
            icon: Target,
            foot: `${t.won} relationships won`,
            tone: "green",
          },
          {
            label: "Avg. first response",
            value: `${Math.round(t.avgResponseMs / 60000)} min`,
            icon: Clock3,
            foot: "From capture to first response",
            tone: "orange",
          },
        ].map((s) => (
          <div className="stat-card" key={s.label}>
            <div className="stat-top">
              <span>{s.label}</span>
              <s.icon size={18} className={`text-${s.tone}`} />
            </div>
            <strong>{s.value}</strong>
            <div className="stat-foot">
              <span className={`dot dot-${s.tone}`} />
              {s.foot}
            </div>
          </div>
        ))}
      </div>
      <div className="chart-grid">
        <Panel
          title="Lead momentum"
          subtitle="Every new conversation is a new opportunity."
          action={
            <label className="sr-only-label">
              <span className="sr-only">Chart date range</span>
              <select value={range} onChange={(e) => setRange(e.target.value)}>
                <option value="30">Last 30 days</option>
                <option value="14">Last 14 days</option>
                <option value="7">Last 7 days</option>
              </select>
            </label>
          }
        >
          <div className="chart-legend">
            <span>
              <i style={{ background: "var(--chart-1)" }} />
              New leads
            </span>
            <span>
              <i style={{ background: "var(--chart-2)" }} />
              Qualified & beyond
            </span>
          </div>
          <div className="area-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={trend}
                margin={{ left: -22, right: 18, top: 12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="leads-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor="var(--chart-1)"
                      stopOpacity={0.18}
                    />
                    <stop
                      offset="100%"
                      stopColor="var(--chart-1)"
                      stopOpacity={0.01}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  vertical={false}
                  stroke="var(--border)"
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fill: "var(--muted)", fontSize: 11 }}
                  minTickGap={35}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "var(--muted)", fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--panel)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Area
                  isAnimationActive={false}
                  name="New leads"
                  type="monotone"
                  dataKey="leads"
                  stroke="var(--chart-1)"
                  strokeWidth={2.5}
                  fill="url(#leads-fill)"
                />
                <Area
                  isAnimationActive={false}
                  name="Qualified & beyond"
                  type="monotone"
                  dataKey="qualified"
                  stroke="var(--chart-2)"
                  strokeWidth={2}
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel
          title="Where leads find you"
          subtitle="A healthy mix of new connections."
        >
          <div className="donut-wrap">
            <ResponsiveContainer width="100%" height={168}>
              <PieChart>
                <Pie
                  isAnimationActive={false}
                  data={a.bySource}
                  dataKey="count"
                  nameKey="_id"
                  innerRadius={56}
                  outerRadius={76}
                  paddingAngle={4}
                  stroke="none"
                >
                  {a.bySource.map((v, i) => (
                    <Cell key={v._id} fill={colors[i % colors.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    background: "var(--panel)",
                    border: "1px solid var(--border)",
                    borderRadius: 8,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="donut-center">
              <strong>{t.total}</strong>
              <span>total leads</span>
            </div>
          </div>
          <div className="source-grid">
            {a.bySource.map((v, i) => (
              <div key={v._id}>
                <span>
                  <i style={{ background: colors[i % colors.length] }} />
                  {v._id}
                </span>
                <b>{pct(v.count, t.total)}</b>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      {analyticsOnly ? (
        <>
          <Panel
            title="Pipeline distribution"
            subtitle="Lead count and potential value at every stage."
          >
            <div className="pipeline-metrics">
              {a.pipeline.map((p, i) => (
                <div key={p._id}>
                  <Badge value={p._id} />
                  <strong>{p.count}</strong>
                  <div className="progress-track">
                    <i
                      style={{
                        width: pct(p.count, t.total),
                        background: colors[i % 6],
                      }}
                    />
                  </div>
                  <p>{money(p.value)} potential</p>
                </div>
              ))}
            </div>
          </Panel>
          <div className="stats-grid compact-stats">
            <div className="stat-card">
              <span>Qualified leads</span>
              <strong>{t.qualified}</strong>
              <p>Qualified, proposal, negotiation or won</p>
            </div>
            <div className="stat-card">
              <span>Follow-up completion</span>
              <strong>{pct(completedTasks, totalTasks)}</strong>
              <p>
                {completedTasks} of {totalTasks} tasks completed
              </p>
            </div>
            <div className="stat-card">
              <span>Automation success</span>
              <strong>{pct(done, done + failed)}</strong>
              <p>{done} completed executions</p>
            </div>
            <div className="stat-card">
              <span>Failed executions</span>
              <strong>{failed}</strong>
              <TextLink onClick={() => navigate("automations")}>
                Review executions
              </TextLink>
            </div>
          </div>
          <Panel
            title="People behind the progress"
            subtitle="Representative performance, calculated from assigned leads."
          >
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Representative</th>
                    <th>Assigned leads</th>
                    <th>Won</th>
                    <th>Conversion</th>
                    <th>Won value</th>
                  </tr>
                </thead>
                <tbody>
                  {a.performance.map((p) => (
                    <tr key={p._id || "none"}>
                      <td>
                        <div className="person-cell">
                          <Avatar
                            name={p.name || "Unassigned"}
                            color={p.color}
                          />
                          <b>{p.name || "Unassigned"}</b>
                        </div>
                      </td>
                      <td>{p.leads}</td>
                      <td>{p.won}</td>
                      <td>{pct(p.won, p.leads)}</td>
                      <td>{money(p.value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      ) : (
        <>
          <div className="bottom-grid">
            <Panel
              title="Fresh conversations"
              subtitle="Your newest leads, ready for the next step."
              action={
                <TextLink onClick={() => navigate("leads")}>
                  View all leads
                </TextLink>
              }
            >
              <LeadTable leads={d.recent} onLead={onLead} />
            </Panel>
            <Panel
              title="Workspace activity"
              action={
                <span className="live-indicator">
                  <i />
                  Live
                </span>
              }
            >
              <div className="activity-list">
                {d.activities.length ? (
                  d.activities.slice(0, 4).map((v, i) => (
                    <div className="activity-item" key={v._id}>
                      <span
                        className={`activity-icon ${i % 2 ? "secondary" : ""}`}
                      >
                        {v.kind === "automation" ? (
                          <Zap size={14} />
                        ) : v.kind === "note" ? (
                          <MessageSquare size={14} />
                        ) : (
                          <Users size={14} />
                        )}
                      </span>
                      <div>
                        <b>{v.lead?.company || "Workspace update"}</b>
                        <p>{v.text}</p>
                        <small>{date(v.createdAt)}</small>
                      </div>
                    </div>
                  ))
                ) : (
                  <Empty title="A clean start" />
                )}
              </div>
            </Panel>
          </div>
          <div className="followup-strip">
            <div className="strip-icon">
              <Clock3 size={20} />
            </div>
            <div>
              <b>Make a little time for your next big thing.</b>
              <p>
                {d.due} open follow-ups are due by tomorrow. A simple check-in
                can go a long way.
              </p>
            </div>
            <Button variant="ghost" onClick={() => navigate("tasks")}>
              See follow-ups
              <ArrowRight size={16} />
            </Button>
          </div>
        </>
      )}
    </>
  );
}
export function LeadTable({
  leads,
  onLead,
}: {
  leads: Lead[];
  onLead: (id: string) => void;
}) {
  return leads.length ? (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Contact</th>
            <th>Interest</th>
            <th>Stage</th>
            <th>Value</th>
            <th>Owner</th>
            <th>
              <span className="sr-only">Open lead</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {leads.map((l) => (
            <tr key={l._id}>
              <td>
                <button className="contact-cell" onClick={() => onLead(l._id)}>
                  <Avatar name={l.name} />
                  <span>
                    <b>{l.name}</b>
                    <small>{l.company}</small>
                  </span>
                </button>
              </td>
              <td>
                <span className="table-service">{l.service}</span>
                <small>{l.source}</small>
              </td>
              <td>
                <Badge value={l.stage} />
              </td>
              <td className="money-cell">{money(l.budgetCents, true)}</td>
              <td>
                {l.assignee ? (
                  <span title={l.assignee.name}>
                    <Avatar
                      name={l.assignee.name}
                      color={l.assignee.color}
                      size="avatar-sm"
                    />
                  </span>
                ) : (
                  <span className="muted">—</span>
                )}
              </td>
              <td>
                <button
                  className="icon-button"
                  aria-label={`Open ${l.name}`}
                  onClick={() => onLead(l._id)}
                >
                  <ArrowUpRight size={17} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty
      title="Your next connection starts here"
      text="Capture an enquiry to bring your first lead into view."
    />
  );
}
