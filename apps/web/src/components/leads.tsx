"use client";
import { handleActionError } from "./common";
import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import {
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  Mail,
  Phone,
  Building2,
  MessageSquare,
  Clock3,
  Check,
  GripVertical,
  ArrowRight,
  UserRound,
} from "lucide-react";
import { stages, services, sources, leadInput } from "@leadflow/shared";
import type { Auth, Lead, Activity, Task, Person, Paged } from "@/lib/types";
import { date, money } from "@/lib/api";
import {
  useData,
  useAction,
  Loading,
  ErrorState,
  PageTitle,
  Badge,
  Avatar,
  Pending,
} from "./common";
import { LeadTable } from "./overview";
import { Button } from "./ui/button";
import { Modal } from "./ui/dialog";
export function Leads({
  onLead,
  onNew,
  search = "",
  pipeline = false,
}: {
  onLead: (id: string) => void;
  onNew: () => void;
  search?: string;
  pipeline?: boolean;
}) {
  const [q, setQ] = useState(search);
  const [stage, setStage] = useState("");
  const [source, setSource] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [dragged, setDragged] = useState("");
  const action = useAction();
  useEffect(() => {
    setQ(search);
    setPage(1);
  }, [search]);
  const path = `/leads?q=${encodeURIComponent(q)}&sort=${sort}&page=${pipeline ? 1 : page}&limit=${pipeline ? 100 : 10}${stage ? `&stage=${stage}` : ""}${source ? `&source=${source}` : ""}`;
  const query = useData<Paged<Lead>>(path, true, 10000);
  const second = useData<Paged<Lead>>(
    path.replace("page=1", "page=2"),
    pipeline && Boolean(query.data && query.data.total > 100),
    10000,
  );
  const all = [
    ...(query.data?.items || []),
    ...(pipeline ? second.data?.items || [] : []),
  ];
  async function move(id: string, newStage: string) {
    try {
      await action.mutateAsync({
        path: `/leads/${id}`,
        method: "PATCH",
        body: { stage: newStage },
      });
      toast.success(`Lead moved to ${newStage}`);
    } catch (error) {
      handleActionError(error);
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="RELATIONSHIPS / CRM"
        title={
          pipeline
            ? "Move conversations forward."
            : "Every lead. A new possibility."
        }
        description={
          pipeline
            ? "A clear view of your pipeline, from first hello to a lasting partnership."
            : "Keep every contact, conversation and next step beautifully connected."
        }
      >
        <Button onClick={onNew}>
          <Plus size={17} />
          New lead
        </Button>
      </PageTitle>
      <div className="toolbar">
        <div className="search-field">
          <Search size={17} />
          <input
            aria-label="Search leads"
            placeholder="Search by name, company or email…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="toolbar-filters">
          {!pipeline && (
            <select
              aria-label="Filter by stage"
              value={stage}
              onChange={(e) => {
                setStage(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All stages</option>
              {stages.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
          <select
            aria-label="Filter by source"
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All sources</option>
            {sources.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="Sort leads"
            value={sort}
            onChange={(e) => {
              setSort(e.target.value);
              setPage(1);
            }}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="budget">Highest value</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : pipeline ? (
        <>
          <p className="hint pipeline-hint">
            <GripVertical size={14} />
            Drag a lead to another stage, or open it and choose a stage with
            your keyboard.
          </p>
          <div className="kanban">
            {stages.map((s) => {
              const leads = all.filter((l) => l.stage === s);
              return (
                <section
                  className={`kanban-column ${dragged ? "droppable" : ""}`}
                  key={s}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = "move";
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const leadId =
                      e.dataTransfer.getData("text/plain") || dragged;
                    if (all.some((lead) => lead._id === leadId))
                      void move(leadId, s).catch(() => {
                        /* mutation displays the failure */
                      });
                    setDragged("");
                  }}
                >
                  <div className="kanban-title">
                    <Badge value={s} />
                    <span>{leads.length}</span>
                  </div>
                  <div className="kanban-value">
                    {money(
                      leads.reduce((v, l) => v + l.budgetCents, 0),
                      true,
                    )}{" "}
                    potential
                  </div>
                  {leads.map((l) => (
                    <article
                      className="lead-card"
                      key={l._id}
                      draggable={!action.isPending}
                      onDragStart={(e) => {
                        e.dataTransfer.setData("text/plain", l._id);
                        e.dataTransfer.effectAllowed = "move";
                        setDragged(l._id);
                      }}
                      onDragEnd={() => setDragged("")}
                    >
                      <div className="lead-card-source">
                        {l.source}
                        <GripVertical size={14} />
                      </div>
                      <button
                        className="lead-card-name"
                        onClick={() => onLead(l._id)}
                      >
                        {l.company}
                      </button>
                      <p>{l.name}</p>
                      <span className="service-tag">{l.service}</span>
                      <div className="lead-card-footer">
                        <strong>{money(l.budgetCents, true)}</strong>
                        {l.assignee ? (
                          <Avatar
                            name={l.assignee.name}
                            color={l.assignee.color}
                            size="avatar-sm"
                          />
                        ) : (
                          <UserRound size={16} />
                        )}
                      </div>
                    </article>
                  ))}
                  {!leads.length && (
                    <div className="kanban-empty">
                      Room for your next opportunity
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </>
      ) : (
        <section className="panel">
          <div className="panel-heading">
            <h2>
              All leads <span className="count-pill">{query.data!.total}</span>
            </h2>
            <span className="hint">A shared view. A personal connection.</span>
          </div>
          <LeadTable leads={all} onLead={onLead} />
          <div className="pagination">
            <span>
              {query.data!.total
                ? `${(page - 1) * 10 + 1}–${Math.min(page * 10, query.data!.total)}`
                : "0"}{" "}
              of {query.data!.total} leads
            </span>
            <div>
              <Button
                size="sm"
                variant="outline"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft size={15} />
                Previous
              </Button>
              <span>
                Page {page} of {Math.max(1, query.data!.pages)}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={page >= query.data!.pages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight size={15} />
              </Button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
export function LeadForm({
  onSuccess,
  onCancel,
  captureMode = false,
  controlledFailure = false,
}: {
  onSuccess: (result: { leadId: string; duplicate: boolean }) => void;
  onCancel?: () => void;
  captureMode?: boolean;
  controlledFailure?: boolean;
}) {
  const action = useAction();
  const form = useForm({
    resolver: zodResolver(leadInput),
    defaultValues: {
      name: captureMode ? "Harper Sullivan" : "",
      email: captureMode ? "harper.sullivan@example.com" : "",
      phone: captureMode ? "+1 202 555 0199" : "",
      company: captureMode ? "Brightside Collective" : "",
      service: "Business automation" as const,
      budgetCents: 1500000,
      message: captureMode
        ? "We are growing our team and need a connected lead management process. Could we arrange a discovery call?"
        : "",
      source: captureMode ? ("Website" as const) : ("Manual" as const),
    },
  });
  const errors = form.formState.errors;
  return (
    <form
      className="lead-form"
      onSubmit={form.handleSubmit(async (values) => {
        try {
          const result = await action.mutateAsync({
            path: captureMode ? "/enquiries" : "/leads",
            body: { ...values, controlledFailure },
            headers: { "Idempotency-Key": crypto.randomUUID() },
          });
          toast.success(
            result.duplicate
              ? "Duplicate found. Original lead and history preserved."
              : "Enquiry captured. Automation is on its way.",
          );
          onSuccess(
            result as unknown as {
              leadId: string;
              duplicate: boolean;
            },
          );
        } catch (error) {
          handleActionError(error);
        }
      })}
      noValidate
    >
      <div className="form-grid">
        <label>
          Full name
          <input
            {...form.register("name")}
            placeholder="e.g. Harper Sullivan"
          />
          {errors.name && (
            <small className="field-error">{errors.name.message}</small>
          )}
        </label>
        <label>
          Email address
          <input
            type="email"
            {...form.register("email")}
            placeholder="name@example.com"
          />
          {errors.email && (
            <small className="field-error">{errors.email.message}</small>
          )}
        </label>
        <label>
          Company
          <input {...form.register("company")} placeholder="Company name" />
          {errors.company && (
            <small className="field-error">{errors.company.message}</small>
          )}
        </label>
        <label>
          Phone number <span className="optional">(optional)</span>
          <input {...form.register("phone")} placeholder="+1 202 555 0100" />
          {errors.phone && (
            <small className="field-error">{errors.phone.message}</small>
          )}
        </label>
        <label>
          Service of interest
          <select {...form.register("service")}>
            {services.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Project budget
          <select {...form.register("budgetCents", { valueAsNumber: true })}>
            <option value={500000}>$5,000 — starter project</option>
            <option value={1500000}>$15,000 — growth project</option>
            <option value={3000000}>$30,000 — business platform</option>
            <option value={7500000}>$75,000 — enterprise scope</option>
          </select>
          {errors.budgetCents && (
            <small className="field-error">{errors.budgetCents.message}</small>
          )}
        </label>
        {!captureMode && (
          <label>
            Lead source
            <select {...form.register("source")}>
              {sources.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <label>
        Tell us about the project
        <textarea
          rows={3}
          {...form.register("message")}
          placeholder="A little context goes a long way…"
        />
        {errors.message && (
          <small className="field-error">{errors.message.message}</small>
        )}
      </label>
      <div className="form-footer">
        <span className="hint">Use fictional information for this demo.</span>
        <div>
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button disabled={action.isPending} type="submit">
            <Pending pending={action.isPending}>
              {captureMode ? "Send enquiry" : "Create lead"}
            </Pending>
            <ArrowRight size={16} />
          </Button>
        </div>
      </div>
    </form>
  );
}
export function LeadDetail({
  id,
  onClose,
  auth,
}: {
  id: string | null;
  onClose: () => void;
  auth: Auth;
}) {
  const data = useData<{
    lead: Lead;
    activities: Activity[];
    tasks: Task[];
    assignments: {
      _id: string;
      user: Person;
      createdAt: string;
    }[];
  }>(`/leads/${id}`, Boolean(id), 3000);
  const team = useData<Person[]>("/team", Boolean(id));
  const action = useAction();
  const [note, setNote] = useState("");
  const [addingTask, setAddingTask] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDue, setTaskDue] = useState(() =>
    new Date(Date.now() + 86400000 - new Date().getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16),
  );
  const lead = data.data?.lead;
  async function patch(body: unknown) {
    try {
      await action.mutateAsync({ path: `/leads/${id}`, method: "PATCH", body });
      toast.success("Lead updated");
    } catch (error) {
      handleActionError(error);
    }
  }
  return (
    <Modal
      open={Boolean(id)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={lead?.company || "Lead details"}
      description="The full story of your next great relationship."
      wide
    >
      {data.isPending ? (
        <Loading />
      ) : data.error ? (
        <ErrorState error={data.error} retry={() => void data.refetch()} />
      ) : (
        lead && (
          <>
            <div className="detail-hero">
              <Avatar name={lead.name} />
              <div>
                <h2>{lead.name}</h2>
                <p>{lead.company}</p>
              </div>
              <strong>{money(lead.budgetCents)}</strong>
            </div>
            <div className="detail-grid">
              <section>
                <div className="detail-contact">
                  <span>
                    <Mail size={15} />
                    {lead.email}
                  </span>
                  <span>
                    <Phone size={15} />
                    {lead.phone || "No phone provided"}
                  </span>
                  <span>
                    <Building2 size={15} />
                    {lead.service}
                  </span>
                </div>
                <div className="detail-fields">
                  <label>
                    Pipeline stage
                    <select
                      aria-label="Lead stage"
                      disabled={action.isPending}
                      value={lead.stage}
                      onChange={(e) => void patch({ stage: e.target.value })}
                    >
                      {stages.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Assigned representative
                    <select
                      aria-label="Assigned representative"
                      disabled={auth.role === "rep" || action.isPending}
                      value={lead.assignee?._id || ""}
                      onChange={(e) => void patch({ assignee: e.target.value })}
                    >
                      <option value="" disabled>
                        Awaiting assignment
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
                </div>
                <div className="brief">
                  <span className="eyebrow">PROJECT BRIEF</span>
                  <p>{lead.message || "No message was provided."}</p>
                  <div>
                    <Badge value={lead.source} />
                    <small>Captured {date(lead.createdAt)}</small>
                  </div>
                  {lead.duplicateCount > 0 && (
                    <p className="duplicate-notice">
                      {lead.duplicateCount} duplicate enquir
                      {lead.duplicateCount === 1 ? "y" : "ies"} merged into this
                      record.
                    </p>
                  )}
                </div>
                <h3 className="section-label">Next steps</h3>
                {data.data!.tasks.length ? (
                  data.data!.tasks.map((t) => (
                    <div className="mini-task" key={t._id}>
                      <button
                        className={`task-check ${t.completed ? "checked" : ""}`}
                        aria-label={`${t.completed ? "Reopen" : "Complete"} ${t.title}`}
                        disabled={action.isPending}
                        onClick={() =>
                          action.mutate({
                            path: `/tasks/${t._id}`,
                            method: "PATCH",
                            body: { completed: !t.completed },
                          })
                        }
                      >
                        {t.completed && <Check size={13} />}
                      </button>
                      <span>
                        {t.title}
                        <small>Due {date(t.dueAt)}</small>
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="muted">No follow-up tasks yet.</p>
                )}
                {addingTask ? (
                  <form
                    className="followup-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      try {
                        await action.mutateAsync({
                          path: "/tasks",
                          body: {
                            lead: id,
                            title: taskTitle,
                            dueAt: new Date(taskDue).toISOString(),
                          },
                        });
                        setTaskTitle("");
                        setAddingTask(false);
                        toast.success("Follow-up scheduled");
                      } catch {
                        /* mutation displays the API error */
                      }
                    }}
                  >
                    <label>
                      Follow-up title
                      <input
                        required
                        minLength={3}
                        maxLength={140}
                        value={taskTitle}
                        onChange={(e) => setTaskTitle(e.target.value)}
                        placeholder="e.g. Share the discovery brief"
                      />
                    </label>
                    <label>
                      Follow-up date and time
                      <input
                        required
                        type="datetime-local"
                        value={taskDue}
                        onChange={(e) => setTaskDue(e.target.value)}
                      />
                    </label>
                    <div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setAddingTask(false)}
                      >
                        Cancel
                      </Button>
                      <Button size="sm" disabled={action.isPending}>
                        Schedule follow-up
                      </Button>
                    </div>
                  </form>
                ) : (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="mt-3"
                    onClick={() => setAddingTask(true)}
                  >
                    <Plus size={14} />
                    Add follow-up
                  </Button>
                )}
                <h3 className="section-label">Assignment history</h3>
                {data.data!.assignments.map((a) => (
                  <p className="assignment-history" key={a._id}>
                    {a.user?.name || "Representative"}
                    <small>{date(a.createdAt)}</small>
                  </p>
                ))}
              </section>
              <section className="timeline-section">
                <h3>
                  <Clock3 size={17} />
                  Contact & activity history
                </h3>
                <form
                  className="note-form"
                  onSubmit={async (e) => {
                    try {
                      e.preventDefault();
                      await action.mutateAsync({
                        path: `/leads/${id}/notes`,
                        body: { text: note },
                      });
                      setNote("");
                      toast.success("Note added");
                    } catch (error) {
                      handleActionError(error);
                    }
                  }}
                >
                  <label className="sr-only" htmlFor="lead-note">
                    Add a note
                  </label>
                  <textarea
                    id="lead-note"
                    rows={2}
                    placeholder="Leave a thoughtful note…"
                    maxLength={2000}
                    required
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <Button size="sm" disabled={!note.trim() || action.isPending}>
                    <MessageSquare size={14} />
                    Add note
                  </Button>
                </form>
                <div className="timeline">
                  {data.data!.activities.map((a) => (
                    <div className="timeline-item" key={a._id}>
                      <i />
                      <div>
                        <span>
                          {a.actor?.name ||
                            (a.kind === "automation"
                              ? "LeadFlow automation"
                              : "Lead capture")}
                          <small>{date(a.createdAt)}</small>
                        </span>
                        <p>{a.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          </>
        )
      )}
    </Modal>
  );
}
