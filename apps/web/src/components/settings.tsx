"use client";
import { handleActionError } from "./common";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ShieldCheck,
  RotateCcw,
  LogOut,
  UserRound,
  ArrowRight,
  KeyRound,
  Database,
} from "lucide-react";
import type { Auth, Person } from "@/lib/types";
import { date } from "@/lib/api";
import {
  useData,
  useAction,
  PageTitle,
  Panel,
  Avatar,
  Pending,
} from "./common";
import { Button } from "./ui/button";
import { Modal } from "./ui/dialog";
export function Settings({ auth }: { auth: Auth }) {
  const team = useData<Person[]>("/team");
  const audit = useData<
    {
      _id: string;
      action: string;
      actor?: Person;
      createdAt: string;
      detail?: string;
    }[]
  >("/audit", auth.role === "admin");
  const action = useAction();
  const client = useQueryClient();
  const [email, setEmail] = useState("admin@leadflow.demo");
  const [password, setPassword] = useState("LeadFlow-Demo-2026!");
  const [confirm, setConfirm] = useState(false);
  const [resetText, setResetText] = useState("");
  async function refreshAuth() {
    try {
      client.clear();
      await client.invalidateQueries();
      window.location.assign("/?view=settings");
    } catch (error) {
      handleActionError(error);
    }
  }
  return (
    <>
      <PageTitle
        eyebrow="WORKSPACE / SETTINGS"
        title="Make yourself at home."
        description="Explore roles, understand the safeguards, or start fresh with a clean workspace."
      />
      <div className="settings-grid">
        <div>
          <Panel
            title="Your private demo workspace"
            subtitle="Northstar Digital · fictional technology studio"
          >
            <div className="padded">
              <div className="settings-person">
                <Avatar name={auth.name} />
                <div>
                  <b>{auth.name}</b>
                  <span>{auth.email}</span>
                </div>
                <span className="role-pill">
                  {auth.role === "admin"
                    ? "Administrator"
                    : auth.role === "manager"
                      ? "Sales manager"
                      : "Sales representative"}
                </span>
              </div>
              <div className="settings-facts">
                <span>
                  <ShieldCheck size={17} />
                  Records are isolated to this browser session
                </span>
                <span>
                  <Database size={17} />
                  MongoDB transactions + persistent Redis queue
                </span>
                <span>
                  <KeyRound size={17} />
                  Hashed sessions in secure HTTP-only cookies
                </span>
              </div>
              <p className="hint">
                Expires {new Date(auth.expiresAt).toLocaleString()}. All names,
                businesses and contact details are fictional. Your role is
                enforced by the API.
              </p>
            </div>
          </Panel>
          <Panel
            title="Explore another perspective"
            subtitle="Switch between fictional accounts inside your own workspace."
          >
            <form
              className="padded"
              onSubmit={async (e) => {
                try {
                  e.preventDefault();
                  await action.mutateAsync({
                    path: "/auth/login",
                    body: { email, password },
                  });
                  toast.success("Demo role changed");
                  await refreshAuth();
                } catch (error) {
                  handleActionError(error);
                }
              }}
            >
              <div className="form-grid">
                <label>
                  Demo account
                  <select
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  >
                    {team.data?.map((p) => (
                      <option key={p._id} value={p.email}>
                        {p.name} · {p.role}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Demo password
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                </label>
              </div>
              <p className="hint">
                Public demo password: LeadFlow-Demo-2026!
                <br />
                Account switching is intentionally available for this isolated
                demo. No account can access another visitor’s workspace.
              </p>
              <Button disabled={action.isPending}>
                <Pending pending={action.isPending}>Switch demo role</Pending>
                <ArrowRight size={15} />
              </Button>
            </form>
          </Panel>
          {auth.role === "admin" && (
            <Panel
              title="Workspace audit trail"
              subtitle="A record of sensitive changes and automation events."
            >
              <div className="audit-list">
                {audit.data?.slice(0, 15).map((v) => (
                  <div key={v._id}>
                    <span>
                      <b>{v.action.replaceAll(".", " / ")}</b>
                      <small>
                        {v.actor?.name || "Automation system"}
                        {v.detail ? ` · ${v.detail}` : ""}
                      </small>
                    </span>
                    <time>{date(v.createdAt)}</time>
                  </div>
                ))}
              </div>
            </Panel>
          )}
        </div>
        <div>
          <Panel title="Roles, with clear boundaries">
            <div className="permission-list">
              {[
                {
                  title: "Administrator",
                  text: "Full CRM, automation configuration, webhook keys, reset and audit access.",
                },
                {
                  title: "Sales manager",
                  text: "All leads and tasks. Configure workflows, review analytics and recover failed executions.",
                },
                {
                  title: "Sales representative",
                  text: "Assigned leads, personal tasks, scoped inbox and analytics. No automation or admin changes.",
                },
              ].map((p) => (
                <div key={p.title}>
                  <UserRound size={18} />
                  <div>
                    <b>{p.title}</b>
                    <p>{p.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
          <Panel
            title="A fresh start"
            subtitle="Reset only your own fictional workspace."
          >
            <div className="padded">
              <p className="muted">
                Reset creates a new workspace with the original seed records and
                revokes all sessions in your current workspace.
              </p>
              <Button
                variant="outline"
                disabled={auth.role !== "admin"}
                onClick={() => setConfirm(true)}
              >
                <RotateCcw size={15} />
                Reset demo workspace
              </Button>
              {auth.role !== "admin" && (
                <p className="hint">Available to the administrator role.</p>
              )}
              <hr />
              <Button
                variant="ghost"
                disabled={action.isPending}
                onClick={async () => {
                  try {
                    await action.mutateAsync({ path: "/auth/logout" });
                    client.clear();
                    window.location.assign("/");
                  } catch (error) {
                    handleActionError(error);
                  }
                }}
              >
                <LogOut size={15} />
                Leave this demo
              </Button>
            </div>
          </Panel>
        </div>
      </div>
      <Modal
        open={confirm}
        onOpenChange={setConfirm}
        title="Start with a clean slate?"
        description="This resets your current workspace and signs out its other sessions. Other visitors are unaffected."
      >
        <label>
          Type RESET to confirm
          <input
            autoComplete="off"
            value={resetText}
            onChange={(e) => setResetText(e.target.value)}
          />
        </label>
        <div className="form-footer">
          <Button variant="outline" onClick={() => setConfirm(false)}>
            Keep exploring
          </Button>
          <Button
            variant="danger"
            disabled={resetText !== "RESET" || action.isPending}
            onClick={async () => {
              try {
                await action.mutateAsync({
                  path: "/settings/reset",
                  body: { confirm: "RESET" },
                });
                toast.success("Your fresh workspace is ready");
                await refreshAuth();
              } catch (error) {
                handleActionError(error);
              }
            }}
          >
            <Pending pending={action.isPending}>Reset my workspace</Pending>
          </Button>
        </div>
      </Modal>
    </>
  );
}
