export const statusLabel = (s: string) =>
  ({
    planning: "Planning",
    design: "Design",
    development: "Development",
    testing: "Testing",
    completed: "Completed",
    on_hold: "On hold",
  })[s] ?? s;

export const statusTone = (s: string) =>
  ({
    planning: "border-info/30 text-info",
    design: "border-accent/40 text-accent",
    development: "border-warning/40 text-warning",
    testing: "border-info/40 text-info",
    completed: "border-success/40 text-success",
    on_hold: "border-muted-foreground/30 text-muted-foreground",
  })[s] ?? "";

export const taskStatusLabel = (s: string) =>
  ({
    not_started: "Not started",
    in_progress: "In progress",
    completed: "Completed",
    on_hold: "On hold",
  })[s] ?? s;

export const taskStatusTone = (s: string) =>
  ({
    not_started: "border-muted-foreground/30 text-muted-foreground",
    in_progress: "border-accent/40 text-accent",
    completed: "border-success/40 text-success",
    on_hold: "border-warning/40 text-warning",
  })[s] ?? "";

export const priorityTone = (p: string) =>
  ({
    low: "border-muted-foreground/30 text-muted-foreground",
    medium: "border-info/40 text-info",
    high: "border-destructive/40 text-destructive",
  })[p] ?? "";

export const PROJECT_STATUSES = ["planning", "design", "development", "testing", "completed", "on_hold"] as const;
export const TASK_STATUSES = ["not_started", "in_progress", "completed", "on_hold"] as const;
export const TASK_PRIORITIES = ["low", "medium", "high"] as const;
