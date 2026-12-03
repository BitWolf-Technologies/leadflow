export interface Person {
  _id: string;
  name: string;
  email: string;
  role: "admin" | "manager" | "rep";
  color: string;
}
export interface Auth {
  workspace: string;
  user: string;
  role: Person["role"];
  name: string;
  email: string;
  workspaceName: string;
  expiresAt: string;
}
export interface Lead {
  _id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  service: string;
  source: string;
  budgetCents: number;
  message: string;
  stage: string;
  assignee?: Person;
  duplicateCount: number;
  createdAt: string;
  firstResponseAt?: string;
}
export interface Activity {
  _id: string;
  kind: string;
  text: string;
  createdAt: string;
  lead?: Lead;
  actor?: Person;
}
export interface Task {
  _id: string;
  title: string;
  dueAt: string;
  completed: boolean;
  lead?: Lead;
  assignee?: Person;
}
export interface Message {
  _id: string;
  subject: string;
  body: string;
  kind: string;
  recipient?: string;
  read: boolean;
  createdAt: string;
  lead?: Lead;
}
export interface Workflow {
  _id: string;
  name: string;
  description: string;
  trigger: string;
  enabled: boolean;
  version: number;
  inactiveHours: number;
  conditions: {
    field:
      "service" | "budgetCents" | "source" | "duplicate" | "stage" | "assignee";
    operator: "equals" | "gte" | "lte";
    value: string | number | boolean;
  }[];
  actions: {
    type: "upsert" | "assign" | "task" | "status" | "acknowledge" | "notify";
    value: string;
    delayHours: number;
  }[];
}
export interface Execution {
  _id: string;
  workflow: Workflow;
  version?: Workflow;
  lead?: Lead;
  status: string;
  steps: {
    index: number;
    type: string;
    status: string;
    detail: string;
    completedAt: string;
  }[];
  attempts: number;
  error?: string;
  controlledFailure: boolean;
  createdAt: string;
}
export interface Analytics {
  pipeline: { _id: string; count: number; value: number }[];
  bySource: { _id: string; count: number }[];
  trend: { _id: string; leads: number; qualified: number }[];
  performance: {
    _id: string;
    name?: string;
    color?: string;
    leads: number;
    won: number;
    value: number;
  }[];
  totals: {
    total: number;
    new: number;
    qualified: number;
    won: number;
    pipelineValue: number;
    avgResponseMs: number;
  };
  taskStats: { _id: boolean; count: number }[];
  executionStats: { _id: string; count: number }[];
}
export interface Dashboard {
  recent: Lead[];
  activities: Activity[];
  due: number;
  executions: Execution[];
}
export interface Paged<T> {
  items: T[];
  total: number;
  pages: number;
}
