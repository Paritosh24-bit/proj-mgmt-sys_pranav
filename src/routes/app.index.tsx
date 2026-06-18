import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  FolderKanban,
  Users,
  Briefcase,
  TrendingUp,
  Activity,
  UserCircle2,
  Sparkles,
  FileText,
  Upload,
  Download,
} from "lucide-react";
import { statusLabel, statusTone } from "@/lib/format";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/")({
  component: Dashboard,
});

function Dashboard() {
  const { user, role } = useAuth();
  if (!user) return null;

  return (
    <div className="mx-auto max-w-7xl p-6 md:p-10">
      <div className="mb-8">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
          {role ?? "Member"} dashboard
        </p>
        <h1 className="mt-1 bg-gradient-to-r from-foreground via-foreground to-accent bg-clip-text text-3xl font-semibold tracking-tight text-transparent md:text-4xl">
          {role === "admin" ? "Command center" : "Today's work"}
        </h1>
      </div>

      {role === "admin" && <AdminDashboard />}
      {role === "employee" && <EmployeeDashboard userId={user.id} />}
      <div className="mt-8">
        <UpcomingMeetings userId={user.id} role={role} />
      </div>
    </div>
  );
}

function UpcomingMeetings({ userId, role }: { userId: string; role: string | null }) {
  const meetings = useQuery({
    queryKey: ["dash-upcoming-meetings", userId, role],
    queryFn: async () => {
      const nowIso = new Date().toISOString();
      let query = supabase
        .from("meetings")
        .select("id, title, scheduled_at, duration_minutes, meet_link, project_id, participant_user_ids, created_by, projects:project_id(name)")
        .gte("scheduled_at", nowIso)
        .order("scheduled_at", { ascending: true })
        .limit(20);
      const { data } = await query;
      const list = (data ?? []) as any[];
      if (role === "admin") return list.slice(0, 6);
      return list
        .filter((m) => m.created_by === userId || (m.participant_user_ids ?? []).includes(userId))
        .slice(0, 6);
    },
  });
  const items = meetings.data ?? [];
  return (
    <section>
      <SectionHeader title="Upcoming meetings" linkTo="/app/meetings" />
      <div className="space-y-2">
        {items.map((m: any) => (
          <Link
            key={m.id}
            to="/app/meetings/$id"
            params={{ id: m.id }}
            className="block rounded-lg border border-border bg-card p-3 transition hover:bg-secondary/40"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{m.title}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  <span>{m.projects?.name ?? "—"}</span>
                  <span>· {new Date(m.scheduled_at).toLocaleString()}</span>
                  <span>· {m.duration_minutes} min</span>
                </div>
              </div>
              {m.meet_link && (
                <a
                  href={m.meet_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="shrink-0 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:opacity-90"
                >
                  Join
                </a>
              )}
            </div>
          </Link>
        ))}
        {items.length === 0 && (
          <Card className="p-5 text-sm text-muted-foreground">No upcoming meetings.</Card>
        )}
      </div>
    </section>
  );
}

/* ---------------- Stat card ---------------- */
function StatCard({
  icon,
  label,
  value,
  tone,
  hint,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  tone: "coral" | "amber" | "emerald" | "indigo" | "magenta";
  hint?: string;
}) {
  const grad: Record<string, string> = {
    coral: "from-brand-1/15 via-brand-1/5 to-transparent",
    amber: "from-brand-2/15 via-brand-2/5 to-transparent",
    emerald: "from-brand-3/15 via-brand-3/5 to-transparent",
    indigo: "from-brand-4/15 via-brand-4/5 to-transparent",
    magenta: "from-brand-5/15 via-brand-5/5 to-transparent",
  };
  const iconBg: Record<string, string> = {
    coral: "bg-brand-1/15 text-brand-1",
    amber: "bg-brand-2/20 text-brand-2",
    emerald: "bg-brand-3/15 text-brand-3",
    indigo: "bg-brand-4/15 text-brand-4",
    magenta: "bg-brand-5/15 text-brand-5",
  };
  return (
    <Card className={`relative overflow-hidden border-border bg-gradient-to-br p-5 ${grad[tone]}`}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${iconBg[tone]}`}>
          {icon}
        </div>
      </div>
    </Card>
  );
}

/* ---------------- Admin ---------------- */
function AdminDashboard() {
  const qc = useQueryClient();
  const projects = useQuery({
    queryKey: ["admin-projects"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("id, name, status, progress, end_date, client_name")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    const ch = supabase
      .channel("admin-dash")
      .on("postgres_changes", { event: "*", schema: "public", table: "projects" }, () => {
        qc.invalidateQueries({ queryKey: ["admin-projects"] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "daily_updates" }, () => {
        qc.invalidateQueries({ queryKey: ["admin-recent-updates"] });
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [qc]);

  const roles = useQuery({
    queryKey: ["admin-roles"],
    queryFn: async () => {
      const { data } = await supabase.from("user_roles").select("user_id, role");
      return data ?? [];
    },
  });

  const profiles = useQuery({
    queryKey: ["admin-profiles"],
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, email, company, title, avatar_url");
      return data ?? [];
    },
  });

  const recentUpdates = useQuery({
    queryKey: ["admin-recent-updates"],
    queryFn: async () => {
      const { data } = await supabase
        .from("daily_updates")
        .select("*, projects:project_id(name), profiles:user_id(full_name)")
        .order("created_at", { ascending: false })
        .limit(8);
      return data ?? [];
    },
  });

  const clientIds = new Set((roles.data ?? []).filter((r) => r.role === "client").map((r) => r.user_id));
  const employeeIds = new Set(
    (roles.data ?? []).filter((r) => r.role === "employee").map((r) => r.user_id),
  );
  const profById = new Map((profiles.data ?? []).map((p) => [p.id, p]));
  const clients = [...clientIds].map((id) => profById.get(id)).filter(Boolean) as any[];
  const employees = [...employeeIds].map((id) => profById.get(id)).filter(Boolean) as any[];

  const all = projects.data ?? [];
  const active = all.filter((p) => p.status !== "completed" && p.status !== "on_hold");
  const completed = all.filter((p) => p.status === "completed");
  const avgProgress =
    all.length === 0 ? 0 : Math.round(all.reduce((s, p) => s + (p.progress ?? 0), 0) / all.length);

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <StatCard
          icon={<Briefcase className="h-5 w-5" />}
          label="Total clients"
          value={clients.length}
          tone="coral"
          hint="Active accounts"
        />
        <StatCard
          icon={<Users className="h-5 w-5" />}
          label="Total users"
          value={employees.length}
          tone="indigo"
          hint="Team members"
        />
        <StatCard
          icon={<FolderKanban className="h-5 w-5" />}
          label="Active projects"
          value={active.length}
          tone="emerald"
          hint={`${completed.length} completed`}
        />
        <StatCard
          icon={<TrendingUp className="h-5 w-5" />}
          label="Avg progress"
          value={`${avgProgress}%`}
          tone="amber"
          hint="Across all projects"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="lg:col-span-2">
          <SectionHeader title="Project progress" linkTo="/app/projects" />
          <div className="space-y-2">
            {all.slice(0, 6).map((p) => (
              <ProjectRow key={p.id} project={p} />
            ))}
            {all.length === 0 && (
              <Card className="p-6 text-sm text-muted-foreground">No projects yet.</Card>
            )}
          </div>
        </section>

        <section>
          <SectionHeader title="Recent activity" />
          <div className="space-y-2">
            {(recentUpdates.data ?? []).slice(0, 6).map((u: any) => (
              <Card key={u.id} className="p-3">
                <div className="flex items-start gap-2 text-xs">
                  <Activity className="mt-0.5 h-3.5 w-3.5 text-brand-3" />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {u.profiles?.full_name ?? "Member"}
                    </p>
                    <p className="text-muted-foreground">
                      {u.projects?.name ? `${u.projects.name} · ` : ""}
                      {Number(u.hours_worked)}h · {u.completion_percentage}%
                    </p>
                  </div>
                </div>
              </Card>
            ))}
            {(recentUpdates.data ?? []).length === 0 && (
              <Card className="p-6 text-sm text-muted-foreground">No updates yet.</Card>
            )}
          </div>
        </section>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <PeopleCard title="Clients" tone="coral" people={clients} />
        <PeopleCard title="Users" tone="indigo" people={employees} />
      </div>
    </div>
  );
}

function PeopleCard({
  title,
  tone,
  people,
}: {
  title: string;
  tone: "coral" | "indigo";
  people: { id: string; full_name: string; email: string; company?: string | null; title?: string | null }[];
}) {
  const dot = tone === "coral" ? "bg-brand-1" : "bg-brand-4";
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          {title} <span className="text-foreground">({people.length})</span>
        </h3>
        <Link to="/app/team" className="text-xs text-accent hover:underline">
          Manage
        </Link>
      </div>
      <div className="space-y-2">
        {people.slice(0, 6).map((p) => (
          <div key={p.id} className="flex items-center gap-3 rounded-lg border border-border/50 p-2.5">
            <div className={`h-8 w-8 shrink-0 rounded-full ${dot}/15 flex items-center justify-center`}>
              <UserCircle2 className="h-4 w-4 text-foreground/70" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{p.full_name || p.email}</p>
              <p className="truncate text-xs text-muted-foreground">
                {p.title || p.company || p.email}
              </p>
            </div>
          </div>
        ))}
        {people.length === 0 && (
          <p className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
            None yet
          </p>
        )}
      </div>
    </Card>
  );
}

/* ClientDashboard removed — clients no longer log in; they view via /p/$token */


/* ---------------- Employee ---------------- */
function EmployeeDashboard({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const tasks = useQuery({
    queryKey: ["emp-tasks", userId],
    queryFn: async () => {
      const { data } = await supabase
        .from("tasks")
        .select("id, name, status, due_date, project_id, priority, progress, projects:project_id(name)")
        .eq("assignee_id", userId)
        .order("due_date", { ascending: true, nullsFirst: false })
        .limit(10);
      return data ?? [];
    },
  });

  const myUpdates = useQuery({
    queryKey: ["emp-updates", userId],
    queryFn: async () => {
      const { data } = await supabase
        .from("daily_updates")
        .select("*, projects:project_id(name), tasks:task_id(name)")
        .eq("user_id", userId)
        .order("update_date", { ascending: false })
        .limit(10);
      return data ?? [];
    },
  });

  const projects = useQuery({
    queryKey: ["emp-projects", userId],
    queryFn: async () => {
      const { data } = await supabase
        .from("projects")
        .select("id, name, status, progress");
      return data ?? [];
    },
  });

  const files = useQuery({
    queryKey: ["emp-files", userId],
    queryFn: async () => {
      const { data } = await supabase
        .from("project_files")
        .select("id, file_name, file_path, content_type, project_id, created_at, projects:project_id(name)")
        .order("created_at", { ascending: false })
        .limit(20);
      return data ?? [];
    },
  });

  const projectOptions = projects.data ?? [];
  const [uploadProject, setUploadProject] = useState<string>("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const onUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const pid = uploadProject || projectOptions[0]?.id;
    if (!pid) {
      toast.error("Pick a project first");
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      toast.error("Max file size is 25MB");
      return;
    }
    setUploading(true);
    const path = `${pid}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const up = await supabase.storage.from("project-files").upload(path, file, {
      contentType: file.type || undefined,
    });
    if (up.error) {
      setUploading(false);
      toast.error(up.error.message);
      return;
    }
    const ins = await supabase.from("project_files").insert({
      project_id: pid,
      uploaded_by: userId,
      file_name: file.name,
      file_path: path,
      file_size: file.size,
      content_type: file.type || null,
    });
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (ins.error) {
      await supabase.storage.from("project-files").remove([path]);
      toast.error(ins.error.message);
      return;
    }
    toast.success("File uploaded");
    qc.invalidateQueries({ queryKey: ["emp-files", userId] });
    qc.invalidateQueries({ queryKey: ["project-files", pid] });
    qc.invalidateQueries({ queryKey: ["project-timeline", pid] });
  };

  const openFile = async (path: string) => {
    const { data, error } = await supabase.storage
      .from("project-files")
      .createSignedUrl(path, 60 * 60);
    if (error || !data) return toast.error(error?.message ?? "Could not open");
    window.open(data.signedUrl, "_blank");
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-2">
        <StatCard
          icon={<FolderKanban className="h-5 w-5" />}
          label="My projects"
          value={projectOptions.length}
          tone="indigo"
        />
        <StatCard
          icon={<FileText className="h-5 w-5" />}
          label="Shared documents"
          value={(files.data ?? []).length}
          tone="emerald"
        />
      </div>

      <Card className="overflow-hidden border-border bg-gradient-to-br from-accent/10 via-brand-2/5 to-transparent p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-accent">
              <Sparkles className="h-3.5 w-3.5" /> Quick action
            </div>
            <h3 className="mt-1 text-xl font-semibold">Submit today's work update</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Log description, hours, status, and completion %. Visible to admin and on the public client link.
            </p>
          </div>
          <Link
            to="/app/updates"
            className="shrink-0 rounded-md bg-foreground px-4 py-2 text-sm font-medium text-background transition hover:opacity-90"
          >
            Add update
          </Link>
        </div>
      </Card>

      {/* PDF upload + library */}
      <section>
        <SectionHeader title="PDF & document library" />
        <Card className="p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={uploadProject}
              onChange={(e) => setUploadProject(e.target.value)}
              className="rounded-md border border-border bg-background px-3 py-2 text-sm"
            >
              <option value="">Select project…</option>
              {projectOptions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,.pdf,.doc,.docx,.xlsx,.png,.jpg,.jpeg"
              className="hidden"
              onChange={onUpload}
            />
            <button
              disabled={uploading}
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-md bg-foreground px-3 py-2 text-sm font-medium text-background disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              {uploading ? "Uploading…" : "Upload PDF"}
            </button>
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {(files.data ?? []).map((f: any) => (
              <button
                key={f.id}
                onClick={() => openFile(f.file_path)}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 text-left transition hover:bg-secondary/40"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-1/15 text-brand-1">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{f.file_name}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {f.projects?.name ?? ""} · {new Date(f.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>
                <Download className="h-4 w-4 text-muted-foreground" />
              </button>
            ))}
            {(files.data ?? []).length === 0 && (
              <div className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground md:col-span-2">
                No documents yet. Upload your first PDF above.
              </div>
            )}
          </div>
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section>
          <SectionHeader title="My tasks" linkTo="/app/tasks" />
          <div className="space-y-2">
            {(tasks.data ?? []).map((t: any) => (
              <Card key={t.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{t.name}</p>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {t.projects?.name}
                      {t.due_date && ` · Due ${new Date(t.due_date).toLocaleDateString()}`}
                    </p>
                  </div>
                  <Badge variant="outline" className="capitalize">
                    {t.priority}
                  </Badge>
                </div>
                <div className="mt-3">
                  <Progress value={t.progress ?? 0} className="h-1.5" />
                </div>
              </Card>
            ))}
            {(tasks.data ?? []).length === 0 && (
              <Card className="p-6 text-sm text-muted-foreground">No tasks assigned.</Card>
            )}
          </div>
        </section>

        <section>
          <SectionHeader title="Recent daily updates" linkTo="/app/updates" />
          <div className="space-y-2">
            {(myUpdates.data ?? []).map((u: any) => (
              <UpdateRow key={u.id} update={u} hideAuthor />
            ))}
            {(myUpdates.data ?? []).length === 0 && (
              <Card className="p-6 text-sm text-muted-foreground">
                No updates logged yet. Submit your first one!
              </Card>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

/* ---------------- Shared bits ---------------- */
function SectionHeader({ title, linkTo }: { title: string; linkTo?: string }) {
  return (
    <div className="mb-3 flex items-baseline justify-between">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
      {linkTo && (
        <Link to={linkTo} className="text-xs text-accent hover:underline">
          View all
        </Link>
      )}
    </div>
  );
}

function ProjectRow({ project }: { project: any }) {
  return (
    <Link
      to="/app/projects/$id"
      params={{ id: project.id }}
      className="block rounded-lg border border-border bg-card p-4 transition hover:bg-secondary/40"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{project.name}</div>
          <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="outline" className={statusTone(project.status)}>
              {statusLabel(project.status)}
            </Badge>
            {project.end_date && (
              <span>Due {new Date(project.end_date).toLocaleDateString()}</span>
            )}
          </div>
        </div>
        <div className="w-40 shrink-0">
          <Progress value={project.progress} className="h-2" />
          <div className="mt-1 text-right text-xs font-medium">{project.progress}%</div>
        </div>
      </div>
    </Link>
  );
}

function UpdateRow({ update, hideAuthor }: { update: any; hideAuthor?: boolean }) {
  const statusColor: Record<string, string> = {
    in_progress: "bg-brand-4/15 text-brand-4 border-brand-4/30",
    completed: "bg-brand-3/15 text-brand-3 border-brand-3/30",
    blocked: "bg-brand-1/15 text-brand-1 border-brand-1/30",
    on_hold: "bg-brand-2/15 text-brand-2 border-brand-2/30",
  };
  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {!hideAuthor && update.profiles?.full_name && (
          <span className="font-medium text-foreground">{update.profiles.full_name}</span>
        )}
        <span>{new Date(update.update_date).toLocaleDateString()}</span>
        <Badge variant="outline" className={statusColor[update.status] ?? ""}>
          {update.status.replace("_", " ")}
        </Badge>
        {update.projects?.name && <span>· {update.projects.name}</span>}
        {update.tasks?.name && <span>· {update.tasks.name}</span>}
        <span>· {Number(update.hours_worked)}h</span>
      </div>
      <p className="mt-2 text-sm">{update.description}</p>
      <div className="mt-2">
        <Progress value={update.completion_percentage} className="h-1.5" />
        <div className="mt-1 text-right text-xs text-muted-foreground">
          {update.completion_percentage}%
        </div>
      </div>
    </Card>
  );
}
