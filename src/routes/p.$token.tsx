import { createFileRoute, notFound } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { getPublicProject } from "@/lib/public-project.functions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Brand } from "@/components/brand";
import { statusLabel, statusTone } from "@/lib/format";
import {
  Calendar,
  Clock,
  FileText,
  Activity,
  Briefcase,
  Download,
  Mic,
  Image as ImageIcon,
  MessageSquare,
  CheckSquare,
  CalendarClock,
  FolderKanban,
  Video,
} from "lucide-react";

export const Route = createFileRoute("/p/$token")({
  head: () => ({
    meta: [
      { title: "Project — Sync AI Consultancy" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  errorComponent: () => (
    <div className="p-10 text-center text-sm text-muted-foreground">
      Unable to load this project.
    </div>
  ),
  notFoundComponent: () => (
    <div className="p-10 text-center text-sm text-muted-foreground">Project not found.</div>
  ),
  component: PublicProject,
});

function remainingDays(end?: string | null) {
  if (!end) return null;
  const diff = Math.ceil((new Date(end).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
  return diff;
}

const isImage = (ct?: string | null) => !!ct && ct.startsWith("image/");
const isAudio = (ct?: string | null) => !!ct && ct.startsWith("audio/");
const isDoc = (ct?: string | null) => !isImage(ct) && !isAudio(ct);

type TimelineKind =
  | "task"
  | "note"
  | "file-pdf"
  | "file-image"
  | "file-audio"
  | "daily"
  | "weekly"
  | "meeting";

function PublicProject() {
  const { token } = Route.useParams();
  const fetchFn = useServerFn(getPublicProject);
  const { data, isLoading } = useQuery({
    queryKey: ["public-project", token],
    queryFn: () => fetchFn({ data: { token } }),
    refetchInterval: 10_000,
    refetchOnWindowFocus: true,
  });

  if (isLoading)
    return <div className="p-10 text-sm text-muted-foreground">Loading…</div>;
  if (!data) throw notFound();

  const { project, tasks, dailyUpdates, weeklyUpdates, files, notes, meetings } = data as any;
  const rem = remainingDays(project.end_date);

  const images = files.filter((f: any) => isImage(f.content_type));
  const voiceNotes = files.filter((f: any) => isAudio(f.content_type));
  const docs = files.filter((f: any) => isDoc(f.content_type));

  // Unified timeline
  const timeline: {
    id: string;
    at: string;
    kind: TimelineKind;
    title: string;
    meta?: string;
  }[] = [];
  tasks.forEach((t: any) =>
    timeline.push({
      id: `t-${t.id}`,
      at: t.created_at,
      kind: "task",
      title: t.name,
      meta: `${t.status}${t.priority ? ` · ${t.priority}` : ""}`,
    }),
  );
  notes.forEach((n: any) =>
    timeline.push({
      id: `n-${n.id}`,
      at: n.created_at,
      kind: "note",
      title: n.content.slice(0, 160),
      meta: `${n.note_type} · ${n.author?.full_name ?? n.author?.email ?? "Team"}`,
    }),
  );
  dailyUpdates.forEach((u: any) =>
    timeline.push({
      id: `d-${u.id}`,
      at: u.update_date,
      kind: "daily",
      title: u.description || `Daily update — ${u.completion_percentage}%`,
      meta: `${(u as any).profiles?.full_name ?? "Team"} · ${Number(u.hours_worked ?? 0)}h`,
    }),
  );
  weeklyUpdates.forEach((w: any) =>
    timeline.push({
      id: `w-${w.id}`,
      at: w.week_start_date,
      kind: "weekly",
      title: w.summary || `Week of ${new Date(w.week_start_date).toLocaleDateString()}`,
      meta: (w as any).profiles?.full_name ?? "Team",
    }),
  );
  files.forEach((f: any) => {
    const kind: TimelineKind = isAudio(f.content_type)
      ? "file-audio"
      : isImage(f.content_type)
      ? "file-image"
      : "file-pdf";
    const label = isAudio(f.content_type)
      ? "Voice note"
      : isImage(f.content_type)
      ? "Image"
      : "Document";
    timeline.push({
      id: `f-${f.id}`,
      at: f.created_at,
      kind,
      title: f.file_name,
      meta: `${label} · ${f.profiles?.full_name ?? ""}`,
    });
  });
  (meetings ?? []).forEach((m: any) =>
    timeline.push({
      id: `m-${m.id}`,
      at: m.scheduled_at || m.created_at,
      kind: "meeting",
      title: m.title,
      meta: `Meeting · ${new Date(m.scheduled_at).toLocaleString()}${m.duration_minutes ? ` · ${m.duration_minutes}m` : ""}`,
    }),
  );
  timeline.sort((a, b) => +new Date(b.at) - +new Date(a.at));

  const iconFor = (k: TimelineKind) =>
    k === "task" ? <CheckSquare className="h-4 w-4" />
    : k === "note" ? <MessageSquare className="h-4 w-4" />
    : k === "daily" ? <CalendarClock className="h-4 w-4" />
    : k === "weekly" ? <Calendar className="h-4 w-4" />
    : k === "meeting" ? <Video className="h-4 w-4" />
    : k === "file-image" ? <ImageIcon className="h-4 w-4" />
    : k === "file-audio" ? <Mic className="h-4 w-4" />
    : k === "file-pdf" ? <FileText className="h-4 w-4" />
    : <FolderKanban className="h-4 w-4" />;

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-secondary/30">
      <header className="border-b border-border bg-card/60 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Brand />
          <Badge variant="outline" className="text-[10px] uppercase tracking-wider">
            Client portal
          </Badge>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-6 py-10">
        {/* Header */}
        <section>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className={statusTone(project.status)}>
              {statusLabel(project.status)}
            </Badge>
            {project.client_name && (
              <span className="text-sm text-muted-foreground">
                <Briefcase className="mr-1 inline h-3.5 w-3.5" />
                {project.client_name}
              </span>
            )}
          </div>
          <h1 className="mt-3 bg-gradient-to-r from-foreground to-accent bg-clip-text text-3xl font-semibold tracking-tight text-transparent md:text-4xl">
            {project.name}
          </h1>
          {project.description && (
            <p className="mt-3 max-w-3xl text-muted-foreground">{project.description}</p>
          )}
        </section>

        {/* Stats */}
        <section className="grid grid-cols-2 gap-4 md:grid-cols-4">
          <StatCard
            icon={<Activity className="h-5 w-5" />}
            label="Progress"
            tone="emerald"
            value={
              <>
                <div className="text-2xl font-semibold">{project.progress}%</div>
                <Progress value={project.progress} className="mt-2 h-1.5" />
              </>
            }
          />
          <StatCard
            icon={<Calendar className="h-5 w-5" />}
            label="Start"
            tone="indigo"
            value={
              <div className="text-base font-medium">
                {project.start_date ? new Date(project.start_date).toLocaleDateString() : "—"}
              </div>
            }
          />
          <StatCard
            icon={<Calendar className="h-5 w-5" />}
            label="End"
            tone="amber"
            value={
              <div className="text-base font-medium">
                {project.end_date ? new Date(project.end_date).toLocaleDateString() : "—"}
              </div>
            }
          />
          <StatCard
            icon={<Clock className="h-5 w-5" />}
            label="Remaining"
            tone="coral"
            value={
              <div className="text-base font-medium">
                {rem === null ? "—" : rem < 0 ? `${Math.abs(rem)}d overdue` : `${rem} days`}
              </div>
            }
          />
        </section>

        {/* Weekly plan */}
        {Array.isArray((project as any).weekly_plans) && (project as any).weekly_plans.length > 0 && (
          <section>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Weekly plan {(project as any).duration_weeks ? `· ${(project as any).duration_weeks} weeks` : ""}
            </h2>
            <div className="grid gap-3 md:grid-cols-2">
              {((project as any).weekly_plans as any[]).map((w) => (
                <Card key={w.week} className="p-4">
                  <div className="text-xs font-medium uppercase tracking-wider text-accent">Week {w.week}</div>
                  <p className="mt-1 whitespace-pre-wrap text-sm">
                    {w.notes || <span className="text-muted-foreground">No notes yet.</span>}
                  </p>
                </Card>
              ))}
            </div>
          </section>
        )}

        {/* Notes */}
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Notes
          </h2>
          <div className="space-y-2">
            {notes.length === 0 && (
              <Card className="p-5 text-sm text-muted-foreground">No notes yet.</Card>
            )}
            {notes.map((n: any) => (
              <Card key={n.id} className="p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="outline" className="capitalize">{n.note_type}</Badge>
                  <span className="font-medium text-foreground">
                    {n.author?.full_name || n.author?.email || "Team"}
                  </span>
                  <span>· {new Date(n.created_at).toLocaleString()}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm">{n.content}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Voice notes */}
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            <Mic className="h-4 w-4" /> Voice notes
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {voiceNotes.length === 0 && (
              <Card className="p-5 text-sm text-muted-foreground md:col-span-2">
                No voice notes yet.
              </Card>
            )}
            {voiceNotes.map((f: any) => (
              <Card key={f.id} className="p-4 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{f.file_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {f.profiles?.full_name ?? "Team"} · {new Date(f.created_at).toLocaleString()}
                    </div>
                  </div>
                </div>
                {f.url && <audio controls src={f.url} className="w-full" />}
              </Card>
            ))}
          </div>
        </section>

        {/* Images */}
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            <ImageIcon className="h-4 w-4" /> Images
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {images.length === 0 && (
              <Card className="p-5 text-sm text-muted-foreground sm:col-span-2 md:col-span-3">
                No images uploaded yet.
              </Card>
            )}
            {images.map((f: any) => (
              <a
                key={f.id}
                href={f.url ?? "#"}
                target="_blank"
                rel="noreferrer"
                className="group block overflow-hidden rounded-lg border border-border bg-card"
              >
                {f.url && (
                  <img
                    src={f.url}
                    alt={f.file_name}
                    className="h-44 w-full object-cover transition group-hover:scale-105"
                  />
                )}
                <div className="p-2 text-xs text-muted-foreground">
                  <div className="truncate text-foreground">{f.file_name}</div>
                  {new Date(f.created_at).toLocaleDateString()}
                </div>
              </a>
            ))}
          </div>
        </section>

        {/* Documents / PDFs */}
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            <FileText className="h-4 w-4" /> Documents & PDFs
          </h2>
          <div className="grid gap-2 md:grid-cols-2">
            {docs.length === 0 && (
              <Card className="p-5 text-sm text-muted-foreground md:col-span-2">
                No documents shared yet.
              </Card>
            )}
            {docs.map((f: any) => (
              <a
                key={f.id}
                href={f.url ?? "#"}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3 transition hover:bg-secondary/50"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-1/15 text-brand-1">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{f.file_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {f.profiles?.full_name ?? "Team"} · {new Date(f.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>
                <Download className="h-4 w-4 text-muted-foreground" />
              </a>
            ))}
          </div>
        </section>

        {/* Daily updates */}
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Daily updates
          </h2>
          <div className="space-y-2">
            {dailyUpdates.slice(0, 12).map((u: any) => (
              <Card key={u.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs text-muted-foreground">
                      {new Date(u.update_date).toLocaleDateString()} ·{" "}
                      {u.profiles?.full_name ?? "Team"}
                    </div>
                    {u.description && <p className="mt-1 text-sm">{u.description}</p>}
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-sm font-medium">{Number(u.hours_worked ?? 0)}h</div>
                    <div className="text-xs text-muted-foreground">{u.completion_percentage}%</div>
                  </div>
                </div>
              </Card>
            ))}
            {dailyUpdates.length === 0 && (
              <Card className="p-5 text-sm text-muted-foreground">No updates yet.</Card>
            )}
          </div>
        </section>

        {/* Meetings */}
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            <Video className="h-4 w-4" /> Meetings
          </h2>
          <div className="space-y-2">
            {(!meetings || meetings.length === 0) && (
              <Card className="p-5 text-sm text-muted-foreground">No meetings scheduled.</Card>
            )}
            {(meetings ?? []).map((m: any) => (
              <Card key={m.id} className="p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium">{m.title}</div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {new Date(m.scheduled_at).toLocaleString()}
                      {m.duration_minutes ? ` · ${m.duration_minutes} min` : ""}
                    </div>
                    {m.agenda && <p className="mt-2 whitespace-pre-wrap text-sm">{m.agenda}</p>}
                  </div>
                  {m.meet_link && (
                    <a
                      href={m.meet_link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground shadow-sm hover:opacity-90"
                    >
                      <Video className="h-3.5 w-3.5" /> Join Google Meet
                    </a>
                  )}
                </div>
              </Card>
            ))}
          </div>
        </section>

        {/* Activity timeline */}
        <section>
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Activity timeline
          </h2>
          {timeline.length === 0 ? (
            <Card className="p-6 text-sm text-muted-foreground">No activity yet.</Card>
          ) : (
            <ol className="relative space-y-4 border-l border-border pl-6">
              {timeline.slice(0, 60).map((e) => (
                <li key={e.id} className="relative">
                  <span className="absolute -left-[33px] flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
                    {iconFor(e.kind)}
                  </span>
                  <div className="text-xs text-muted-foreground">
                    {new Date(e.at).toLocaleString()}
                  </div>
                  <div className="text-sm font-medium">{e.title}</div>
                  {e.meta && <div className="text-xs text-muted-foreground">{e.meta}</div>}
                </li>
              ))}
            </ol>
          )}
        </section>

        <footer className="border-t border-border pt-6 text-center text-xs text-muted-foreground">
          Powered by Sync AI Consultancy
        </footer>
      </main>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  tone: "coral" | "amber" | "emerald" | "indigo";
}) {
  const grad: Record<string, string> = {
    coral: "from-brand-1/15 via-brand-1/5 to-transparent",
    amber: "from-brand-2/15 via-brand-2/5 to-transparent",
    emerald: "from-brand-3/15 via-brand-3/5 to-transparent",
    indigo: "from-brand-4/15 via-brand-4/5 to-transparent",
  };
  const iconBg: Record<string, string> = {
    coral: "bg-brand-1/15 text-brand-1",
    amber: "bg-brand-2/20 text-brand-2",
    emerald: "bg-brand-3/15 text-brand-3",
    indigo: "bg-brand-4/15 text-brand-4",
  };
  return (
    <Card className={`relative overflow-hidden bg-gradient-to-br p-4 ${grad[tone]}`}>
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {label}
          </p>
          <div className="mt-2">{value}</div>
        </div>
        <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${iconBg[tone]}`}>
          {icon}
        </div>
      </div>
    </Card>
  );
}
