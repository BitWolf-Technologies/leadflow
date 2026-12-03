"use client";
import { handleActionError } from "./common";
import { useState } from "react";
import {
  Check,
  Clock3,
  Mail,
  Search,
  ArrowUpRight,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import type { Task, Message } from "@/lib/types";
import { date } from "@/lib/api";
import {
  useData,
  useAction,
  Loading,
  ErrorState,
  PageTitle,
  Empty,
  Avatar,
  Badge,
} from "./common";
import { Button } from "./ui/button";
export function Tasks({ onLead }: { onLead: (id: string) => void }) {
  const query = useData<Task[]>("/tasks", true, 10000);
  const action = useAction();
  const [filter, setFilter] = useState("open");
  const [q, setQ] = useState("");
  const tasks =
    query.data?.filter(
      (t) =>
        (filter === "all" ||
          (filter === "done" ? t.completed : !t.completed)) &&
        `${t.title} ${t.lead?.company}`.toLowerCase().includes(q.toLowerCase()),
    ) || [];
  return (
    <>
      <PageTitle
        eyebrow="RELATIONSHIPS / FOLLOW-UPS"
        title="A good follow-up goes a long way."
        description="The little things that keep your biggest opportunities moving."
      />
      <div className="toolbar">
        <div className="tabs">
          {["open", "done", "all"].map((v) => (
            <button
              key={v}
              className={filter === v ? "active" : ""}
              onClick={() => setFilter(v)}
            >
              {v === "done" ? "Completed" : v === "all" ? "All tasks" : "To do"}
            </button>
          ))}
        </div>
        <div className="search-field">
          <Search size={16} />
          <input
            aria-label="Search tasks"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find a follow-up…"
          />
        </div>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : (
        <div className="panel task-list">
          {tasks.length ? (
            tasks.map((t) => (
              <div
                key={t._id}
                className={`task-row ${t.completed ? "task-completed" : ""}`}
              >
                <button
                  className={`task-check ${t.completed ? "checked" : ""}`}
                  disabled={action.isPending}
                  aria-label={`${t.completed ? "Reopen" : "Complete"} ${t.title}`}
                  onClick={async () => {
                    try {
                      await action.mutateAsync({
                        path: `/tasks/${t._id}`,
                        method: "PATCH",
                        body: { completed: !t.completed },
                      });
                      toast.success(
                        t.completed
                          ? "Task reopened"
                          : "A little progress. Task complete.",
                      );
                    } catch (error) {
                      handleActionError(error);
                    }
                  }}
                >
                  {t.completed && <Check size={15} />}
                </button>
                <div className="task-text">
                  <b>{t.title}</b>
                  <span>
                    {t.lead?.name} · {t.lead?.company}
                  </span>
                </div>
                <span
                  className={`task-due ${!t.completed && +new Date(t.dueAt) < Date.now() ? "overdue" : ""}`}
                >
                  <Clock3 size={14} />
                  {date(t.dueAt)}
                  {!t.completed && +new Date(t.dueAt) < Date.now()
                    ? " · Overdue"
                    : ""}
                </span>
                {t.assignee && (
                  <Avatar name={t.assignee.name} color={t.assignee.color} />
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Open lead for ${t.title}`}
                  onClick={() => t.lead && onLead(t.lead._id)}
                >
                  <ArrowUpRight size={17} />
                </Button>
              </div>
            ))
          ) : (
            <Empty
              title="All clear here"
              text="Change your filter or capture an enquiry to create your next follow-up."
            />
          )}
        </div>
      )}
    </>
  );
}
export function Inbox({ onLead }: { onLead: (id: string) => void }) {
  const query = useData<Message[]>("/messages", true, 5000);
  const action = useAction();
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const messages =
    query.data?.filter(
      (m) =>
        (filter === "all" || m.kind === filter) &&
        `${m.subject} ${m.body}`.toLowerCase().includes(q.toLowerCase()),
    ) || [];
  const message = messages.find((m) => m._id === selected) || messages[0];
  return (
    <>
      <PageTitle
        eyebrow="AUTOMATION / DEMO INBOX"
        title="Every message, in one quiet place."
        description="Real workflow output. Simulated delivery. Nothing leaves this workspace."
      />
      <div className="simulation-notice">
        <ShieldCheck size={18} />
        <span>
          <b>A safe space to explore.</b> Email, SMS and WhatsApp delivery are
          simulated. These messages exist only inside LeadFlow.
        </span>
      </div>
      <div className="toolbar">
        <div className="search-field">
          <Search size={16} />
          <input
            aria-label="Search messages"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search the inbox…"
          />
        </div>
        <select
          aria-label="Filter messages"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        >
          <option value="all">All messages</option>
          <option value="acknowledgement">Acknowledgements</option>
          <option value="assignment">Assignments</option>
          <option value="followup">Follow-ups</option>
          <option value="welcome">Welcome</option>
        </select>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      ) : (
        <div className="inbox-layout panel">
          <div className="message-list">
            {messages.length ? (
              messages.map((m) => (
                <button
                  key={m._id}
                  className={`message-preview ${message?._id === m._id ? "selected" : ""}`}
                  onClick={() => {
                    setSelected(m._id);
                    if (!m.read)
                      action.mutate({
                        path: `/messages/${m._id}`,
                        method: "PATCH",
                      });
                  }}
                >
                  <div>
                    <span className={`message-dot ${m.read ? "read" : ""}`} />
                    <b>
                      {m.kind === "assignment"
                        ? "Team notifications"
                        : m.kind === "followup"
                          ? "Follow-up reminder"
                          : "Northstar Digital"}
                    </b>
                    <small>{date(m.createdAt)}</small>
                  </div>
                  <strong>{m.subject}</strong>
                  <p>{m.body}</p>
                  <span className="message-kind">{m.kind}</span>
                </button>
              ))
            ) : (
              <Empty
                title="Your inbox is taking a breather"
                text="Capture an enquiry to see a new acknowledgement arrive."
              />
            )}
          </div>
          <div className="message-detail">
            {message ? (
              <>
                <div className="message-heading">
                  <span className="message-sender">
                    <span className="sender-icon">
                      <Mail size={21} />
                    </span>
                    <span>
                      <b>Northstar Digital</b>
                      <small>Internal demo delivery</small>
                    </span>
                  </span>
                  <Badge value="Simulated" />
                </div>
                <h2>{message.subject}</h2>
                <p className="message-meta">
                  To: {message.recipient || "Your workspace"} ·{" "}
                  {new Date(message.createdAt).toLocaleString()}
                </p>
                <div className="message-body">{message.body}</div>
                <div className="message-signature">
                  <strong>Northstar Digital</strong>
                  <span>Thoughtful technology. Lasting connections.</span>
                </div>
                {message.lead && (
                  <Button
                    variant="outline"
                    onClick={() => onLead(message.lead!._id)}
                  >
                    View related lead
                    <ArrowUpRight size={15} />
                  </Button>
                )}
                <div className="message-footer">
                  <ShieldCheck size={14} />
                  Recorded by a backend job. Never sent externally.
                </div>
              </>
            ) : (
              <Empty title="Select a conversation" />
            )}
          </div>
        </div>
      )}
    </>
  );
}
