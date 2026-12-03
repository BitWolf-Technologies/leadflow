export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-LeadFlow": "1",
      ...options.headers,
    },
    credentials: "same-origin",
  });
  const body = await res
    .json()
    .catch(() => ({ error: "The server returned an invalid response." }));
  if (!res.ok)
    throw new ApiError(
      res.status,
      body.issues
        ? body.issues
            .map(
              (v: { path: string; message: string }) =>
                `${v.path}: ${v.message}`,
            )
            .join(". ")
        : body.error || "Request failed",
    );
  return body;
}
export const money = (cents: number, compact = false) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
    ...(compact ? { notation: "compact" as const } : {}),
  }).format((cents || 0) / 100);
export const date = (value: string) =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
export const initials = (name: string) =>
  name
    .split(" ")
    .map((v) => v[0])
    .slice(0, 2)
    .join("");
export const pct = (a: number, b: number) =>
  b ? `${Math.round((a / b) * 100)}%` : "0%";
