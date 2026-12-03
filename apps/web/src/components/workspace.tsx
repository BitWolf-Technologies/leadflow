"use client";
import { handleActionError } from "./common";
import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  Users,
  Kanban,
  Workflow,
  CheckSquare,
  Inbox,
  BarChart3,
  MousePointer2,
  Settings,
  Search,
  Bell,
  ChevronDown,
  ArrowUpRight,
  ArrowRight,
  Zap,
  ShieldCheck,
  GitBranch,
  Check,
  Sun,
  Moon,
  Menu,
  X,
  HelpCircle,
  Command,
  Loader2,
} from "lucide-react";
import type { Auth } from "@/lib/types";
import { ApiError } from "@/lib/api";
import { useData, useAction, ErrorState, Avatar } from "./common";
import { Overview } from "./overview";
import { Leads, LeadDetail, LeadForm } from "./leads";
import { Tasks, Inbox as InboxView } from "./tasks-inbox";
import { Automations, ExecutionInspector } from "./automations";
import { Capture } from "./capture";
import { Settings as SettingsView } from "./settings";
import { Button } from "./ui/button";
import { Modal } from "./ui/dialog";
const nav = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "leads", label: "All leads", icon: Users },
  { id: "pipeline", label: "Sales pipeline", icon: Kanban },
  { id: "automations", label: "Automations", icon: Workflow },
  { id: "tasks", label: "Follow-up tasks", icon: CheckSquare },
  { id: "inbox", label: "Demo inbox", icon: Inbox },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
];
export function Logo() {
  return (
    <span className="logo">
      <span className="logo-mark">
        <GitBranch size={22} />
      </span>
      leadflow<span className="logo-period">.</span>
    </span>
  );
}
export function Workspace() {
  const auth = useData<Auth>("/auth/me", true, 60000);
  const [view, setView] = useState("overview");
  const [search, setSearch] = useState("");
  const [globalSearch, setGlobalSearch] = useState("");
  const [leadId, setLeadId] = useState<string | null>(null);
  const [executionId, setExecutionId] = useState<string | null>(null);
  const [create, setCreate] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [help, setHelp] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const { theme, setTheme } = useTheme();
  const notes = useData<
    {
      _id: string;
      text: string;
      read: boolean;
      createdAt: string;
    }[]
  >("/notifications", Boolean(auth.data), 10000);
  const action = useAction();
  useEffect(() => {
    if (mobile) {
      document.querySelector<HTMLButtonElement>(".sidebar nav button")?.focus();
    }
  }, [mobile]);
  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("view");
    if (
      initial &&
      [...nav.map((v) => v.id), "capture", "settings"].includes(initial)
    )
      setView(initial);
    const onPop = () =>
      setView(
        new URLSearchParams(window.location.search).get("view") || "overview",
      );
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  function navigate(next: string) {
    setView(next);
    setMobile(false);
    window.history.pushState({}, "", `/?view=${next}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  if (auth.isPending)
    return (
      <main className="initial-loading">
        <Logo />
        <Loader2 className="animate-spin" size={23} />
        <p>Making room for good connections…</p>
      </main>
    );
  if (auth.error) {
    if (auth.error instanceof ApiError && auth.error.status === 401)
      return <Entry onReady={() => void auth.refetch()} />;
    return (
      <main className="entry">
        <ErrorState error={auth.error} retry={() => void auth.refetch()} />
      </main>
    );
  }
  const user = auth.data!;
  const unread = notes.data?.filter((n) => !n.read).length || 0;
  const viewLabel =
    nav.find((v) => v.id === view)?.label ||
    (view === "capture" ? "Capture studio" : "Settings");
  return (
    <div className="app-shell">
      {mobile && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside
        id="workspace-navigation"
        role={mobile ? "dialog" : undefined}
        aria-modal={mobile ? true : undefined}
        aria-label="Workspace navigation"
        className={`sidebar ${mobile ? "mobile-open" : ""}`}
        onKeyDown={(event) => {
          if (!mobile) return;
          if (event.key === "Escape") {
            setMobile(false);
            document.querySelector<HTMLButtonElement>(".mobile-menu")?.focus();
          }
          if (event.key === "Tab") {
            const buttons = [
              ...event.currentTarget.querySelectorAll<HTMLButtonElement>(
                "button",
              ),
            ].filter((b) => !b.disabled);
            const first = buttons[0],
              last = buttons.at(-1);
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <div className="sidebar-brand">
          <button
            aria-label="Go to overview"
            onClick={() => navigate("overview")}
          >
            <Logo />
          </button>
          <button
            className="icon-button mobile-close"
            onClick={() => setMobile(false)}
            aria-label="Close navigation"
          >
            <X size={19} />
          </button>
        </div>
        <button
          className="workspace-switch"
          onClick={() => navigate("settings")}
        >
          <span className="workspace-avatar">
            N<span>✦</span>
          </span>
          <span>
            <b>Northstar Digital</b>
            <small>Demo workspace</small>
          </span>
          <ChevronDown size={15} />
        </button>
        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Main navigation">
          {nav.map((v) => (
            <button
              key={v.id}
              className={view === v.id ? "active" : ""}
              aria-current={view === v.id ? "page" : undefined}
              onClick={() => navigate(v.id)}
            >
              <v.icon size={18} />
              <span>{v.label}</span>
            </button>
          ))}
        </nav>
        <div className="nav-label explore-label">EXPLORE</div>
        <nav aria-label="Demo navigation">
          <button
            className={view === "capture" ? "active" : ""}
            onClick={() => navigate("capture")}
          >
            <MousePointer2 size={18} />
            <span>Capture studio</span>
            <ArrowUpRight size={14} />
          </button>
          <button onClick={() => setHelp(true)}>
            <HelpCircle size={18} />
            <span>Demo walkthrough</span>
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="demo-sidebar-card">
            <span>
              <i />A LIVE, PRIVATE DEMO
            </span>
            <h3>Go ahead. Make it flow.</h3>
            <p>Try a real enquiry and see automation in action.</p>
            <button onClick={() => navigate("capture")}>
              Explore the live flow
              <ArrowRight size={15} />
            </button>
          </div>
          <button
            className={`sidebar-settings ${view === "settings" ? "active" : ""}`}
            onClick={() => navigate("settings")}
          >
            <Settings size={18} />
            <span>Workspace settings</span>
          </button>
          <div className="bitwolf-credit">
            Demo Project — Developed by <b>BIT-WOLF</b>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              aria-expanded={mobile}
              aria-controls="workspace-navigation"
              onClick={() => setMobile(true)}
            >
              <Menu size={21} />
            </button>
            <span className="breadcrumb-workspace">
              Workspace <span>/</span>
            </span>
            <b>{viewLabel}</b>
          </div>
          <form
            className="global-search"
            onSubmit={(e) => {
              e.preventDefault();
              setSearch(globalSearch);
              navigate("leads");
            }}
          >
            <Search size={16} />
            <input
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder="Find a lead…"
              aria-label="Global lead search"
            />
            <button type="submit" aria-label="Search">
              <Command size={12} />
              <span>↵</span>
            </button>
          </form>
          <div className="topbar-actions">
            <span className="demo-badge">
              <i />
              Demo mode
            </span>
            <button
              className="icon-button theme-button"
              aria-label="Toggle color theme"
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button
              className="icon-button notification-button"
              aria-label="Open notifications"
              onClick={() => setNotificationsOpen(true)}
            >
              <Bell size={19} />
              {unread > 0 && <i />}
            </button>
            <span className="topbar-divider" />
            <button
              className="profile-button"
              aria-label="Open account settings"
              onClick={() => navigate("settings")}
            >
              <Avatar name={user.name} color="#db2777" />
              <span>
                <b>{user.name}</b>
                <small>
                  {user.role === "admin"
                    ? "Administrator"
                    : user.role === "manager"
                      ? "Sales manager"
                      : "Sales representative"}
                </small>
              </span>
              <ChevronDown size={14} />
            </button>
          </div>
        </header>
        <main className={`main-content view-${view}`}>
          {view === "overview" && (
            <Overview
              navigate={navigate}
              onLead={setLeadId}
              onNew={() => setCreate(true)}
            />
          )}
          {view === "analytics" && (
            <Overview
              analyticsOnly
              navigate={navigate}
              onLead={setLeadId}
              onNew={() => setCreate(true)}
            />
          )}
          {(view === "leads" || view === "pipeline") && (
            <Leads
              key={view}
              pipeline={view === "pipeline"}
              search={search}
              onLead={setLeadId}
              onNew={() => setCreate(true)}
            />
          )}
          {view === "automations" && (
            <Automations
              auth={user}
              onLead={setLeadId}
              executionId={executionId}
              setExecutionId={setExecutionId}
            />
          )}
          {view === "tasks" && <Tasks onLead={setLeadId} />}
          {view === "inbox" && <InboxView onLead={setLeadId} />}
          {view === "capture" && (
            <Capture
              auth={user}
              onLead={setLeadId}
              onExecution={setExecutionId}
              navigate={navigate}
            />
          )}
          {view === "settings" && <SettingsView auth={user} />}
          <footer className="main-footer">
            <span>Built for better connections.</span>
            <span>
              LeadFlow <i />
              Demo Project — Developed by <b>BIT-WOLF</b>
            </span>
          </footer>
        </main>
      </div>
      <LeadDetail
        key={leadId || "closed"}
        id={leadId}
        onClose={() => setLeadId(null)}
        auth={user}
      />
      <Modal
        open={create}
        onOpenChange={setCreate}
        title="A new connection starts here."
        description="Add a fictional contact. LeadFlow will take care of the next steps."
        wide
      >
        {create && (
          <LeadForm
            onCancel={() => setCreate(false)}
            onSuccess={(r) => {
              setCreate(false);
              setLeadId(r.leadId);
            }}
          />
        )}
      </Modal>
      {view !== "automations" && (
        <ExecutionInspector
          id={executionId}
          onClose={() => setExecutionId(null)}
          canRetry={user.role !== "rep"}
          onLead={setLeadId}
        />
      )}
      <Modal
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
        title="A little heads-up."
        description="Internal updates from your automation workflows."
      >
        <div className="notification-list">
          {notes.data?.length ? (
            notes.data.map((n) => (
              <div key={n._id} className={n.read ? "read" : ""}>
                <span className="activity-icon">
                  <Bell size={15} />
                </span>
                <div>
                  <p>{n.text}</p>
                  <small>{new Date(n.createdAt).toLocaleString()}</small>
                </div>
                {!n.read && <i />}
              </div>
            ))
          ) : (
            <div className="empty">
              <Bell size={26} />
              <h3>You’re all caught up</h3>
              <p>New workflow notifications will appear here.</p>
            </div>
          )}
        </div>
        {unread > 0 && (
          <Button
            variant="outline"
            disabled={action.isPending}
            onClick={() =>
              action.mutate({ path: "/notifications/read", method: "PATCH" })
            }
          >
            Mark all as read
            <Check size={15} />
          </Button>
        )}
      </Modal>
      <Modal
        open={help}
        onOpenChange={setHelp}
        title="Take LeadFlow for a little spin."
        description="A complete business workflow, in your own private workspace."
      >
        <ol className="walkthrough">
          {[
            "Open Capture studio and send the prefilled fictional enquiry.",
            "Watch the execution enter the queue and inspect each saved workflow step.",
            "Open the lead in the CRM. Review its assignment, activity and follow-up task.",
            "Visit the Demo inbox to read the generated acknowledgement.",
            "Submit the same enquiry again. LeadFlow keeps one contact and preserves both enquiries.",
            "Change the fictional email, enable controlled failure and send another enquiry.",
            "Wait for the three automatic attempts, then inspect the failed execution and choose Retry safely.",
            "Explore workflow configuration, pipeline drag-and-drop and role permissions in Settings.",
          ].map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        <div className="simulation-notice">
          <ShieldCheck size={19} />
          <span>
            Automations run as real backend jobs. External messaging is
            simulated. Your demo expires in 24 hours.
          </span>
        </div>
        <div className="form-footer">
          <span className="hint">
            Start as administrator for the full tour.
          </span>
          <Button
            onClick={() => {
              setHelp(false);
              navigate("capture");
            }}
          >
            Let’s try it
            <ArrowRight size={16} />
          </Button>
        </div>
      </Modal>
    </div>
  );
}
function Entry({ onReady }: { onReady: () => void }) {
  const [role, setRole] = useState("admin");
  const action = useAction();
  const client = useQueryClient();
  return (
    <main className="entry">
      <div className="entry-nav">
        <Logo />
        <span>
          Demo Project — Developed by <b>BIT-WOLF</b>
        </span>
      </div>
      <div className="entry-layout">
        <section className="entry-story">
          <span className="entry-eyebrow">
            <i />
            CRM & BUSINESS AUTOMATION
          </span>
          <h1>
            Every connection.
            <br />
            <span>A new possibility.</span>
          </h1>
          <p>
            Bring your leads, your people and your next steps into one
            thoughtful flow. Less chasing details. More building relationships.
          </p>
          <div className="entry-flow">
            <div>
              <MousePointer2 size={22} />
              <b>Capture</b>
              <span>Start a conversation</span>
            </div>
            <ArrowRight size={19} />
            <div>
              <GitBranch size={22} />
              <b>Connect</b>
              <span>Let the workflow work</span>
            </div>
            <ArrowRight size={19} />
            <div>
              <Check size={22} />
              <b>Convert</b>
              <span>Make the next move</span>
            </div>
          </div>
          <div className="entry-proof">
            <ShieldCheck size={19} />
            <span>
              Real backend automation. Fictional data.
              <br />A private space to see what’s possible.
            </span>
          </div>
          <span className="entry-company">
            A PORTFOLIO EXPERIENCE BY <b>BIT-WOLF</b>
          </span>
        </section>
        <section className="entry-card">
          <span className="entry-card-icon">
            <Zap size={25} />
          </span>
          <span className="eyebrow">YOUR PRIVATE WORKSPACE</span>
          <h2>Make yourself at home.</h2>
          <p>
            Explore Northstar Digital’s sales workspace, complete with
            meaningful sample leads and live automations.
          </p>
          <label>
            Choose your perspective
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="admin">
                Administrator — the complete experience
              </option>
              <option value="manager">
                Sales manager — team & automations
              </option>
              <option value="rep">
                Sales representative — your conversations
              </option>
            </select>
          </label>
          <Button
            className="entry-start"
            disabled={action.isPending}
            onClick={async () => {
              try {
                await action.mutateAsync({
                  path: "/auth/demo",
                  body: { role },
                });
                client.clear();
                onReady();
              } catch (error) {
                handleActionError(error);
              }
            }}
          >
            {action.isPending ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                Preparing your private workspace…
              </>
            ) : (
              <>
                Try live demo
                <ArrowRight size={18} />
              </>
            )}
          </Button>
          <div className="entry-checks">
            <span>
              <Check size={14} />
              No registration
            </span>
            <span>
              <Check size={14} />
              Nothing sent externally
            </span>
            <span>
              <Check size={14} />
              Your own fictional data
            </span>
            <span>
              <Check size={14} />
              Expires in 24 hours
            </span>
          </div>
          <div className="entry-card-footer">
            A complete, working application.
            <br />
            <b>Designed and developed by BIT-WOLF.</b>
          </div>
        </section>
      </div>
      <div className="entry-footer">
        <span>LeadFlow © {new Date().getFullYear()}</span>
        <span>Thoughtful systems. Better business.</span>
      </div>
    </main>
  );
}
