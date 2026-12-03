"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, ArrowUpRight, Inbox, Loader2 } from "lucide-react";
import { api, initials, ApiError } from "@/lib/api";
import { Button } from "./ui/button";
export function useData<T>(path: string, enabled = true, interval?: number) {
  return useQuery<T>({
    queryKey: [path],
    queryFn: () => api<T>(path),
    enabled,
    refetchInterval: interval,
  });
}
export function useAction() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({
      path,
      method = "POST",
      body,
      headers,
    }: {
      path: string;
      method?: string;
      body?: unknown;
      headers?: Record<string, string>;
    }) =>
      api<Record<string, unknown>>(path, {
        method,
        body: JSON.stringify(body || {}),
        headers,
      }),
    onSuccess: () =>
      client.invalidateQueries({
        predicate: (q) => q.queryKey[0] !== "/auth/me",
      }),
    onError: (e) => toast.error(e.message),
  });
}
export function handleActionError(error: unknown) {
  // Expected API failures already receive precise feedback in useAction.onError.
  if (error instanceof ApiError) return;
  toast.error("This action was interrupted. Please try again.");
  console.error("Unexpected action failure:", error);
}
export function Loading() {
  return (
    <div
      className="skeleton-stack"
      aria-label="Loading workspace"
      role="status"
    >
      <div className="skeleton h-10 w-60" />
      <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div className="skeleton h-32" key={i} />
        ))}
      </div>
      <div className="skeleton h-80" />
    </div>
  );
}
export function ErrorState({
  error,
  retry,
}: {
  error: Error;
  retry: () => void;
}) {
  return (
    <div className="empty">
      <AlertCircle size={30} />
      <h3>We couldn’t load this view</h3>
      <p>{error.message}</p>
      <Button variant="outline" onClick={retry}>
        Try again
      </Button>
    </div>
  );
}
export function Empty({
  title = "Nothing here yet",
  text = "New activity will appear here as your workspace grows.",
  action,
}: {
  title?: string;
  text?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <Inbox size={30} />
      <h3>{title}</h3>
      <p>{text}</p>
      {action}
    </div>
  );
}
export function Avatar({
  name,
  color,
  size = "",
}: {
  name: string;
  color?: string;
  size?: string;
}) {
  return (
    <span
      className={`avatar ${size}`}
      style={{
        background: color ? `${color}18` : undefined,
        color: color || undefined,
      }}
    >
      {initials(name)}
    </span>
  );
}
export function Badge({ value }: { value: string }) {
  return (
    <span className={`badge badge-${value.toLowerCase().replaceAll(" ", "-")}`}>
      <i />
      {value.replaceAll("_", " ")}
    </span>
  );
}
export function PageTitle({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      <div className="title-actions">{children}</div>
    </div>
  );
}
export function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel ${className}`}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
export function Pending({
  children,
  pending,
}: {
  children: React.ReactNode;
  pending: boolean;
}) {
  return (
    <>
      {pending && <Loader2 size={16} className="animate-spin" />}
      {children}
    </>
  );
}
export function TextLink({
  children,
  onClick,
}: {
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button className="text-link" onClick={onClick}>
      {children}
      <ArrowUpRight size={14} />
    </button>
  );
}
