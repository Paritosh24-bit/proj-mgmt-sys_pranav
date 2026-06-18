import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ArrowLeft, Copy, Link as LinkIcon, Pencil, Plus, Trash2, UserPlus } from "lucide-react";
import { ProjectFormDialog } from "@/components/project-form-dialog";
import { TaskFormDialog } from "@/components/task-form-dialog";
import { AssignMembersDialog } from "@/components/assign-members-dialog";
import { NotesPanel } from "@/components/notes-panel";
import { ProjectTimeline } from "@/components/project-timeline";
import { ProjectFiles } from "@/components/project-files";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  statusLabel,
  statusTone,
  taskStatusLabel,
  taskStatusTone,
  priorityTone,
} from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/app/projects/$id")({
  component: ProjectDetail,
});

function remainingDays(end?: string | null) {
  if (!end) return null;
  return Math.ceil((new Date(end).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

function ProjectDetail() {
  const { id } = Route.useParams();
  const { role } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const canManage = role === "employee";

  const [editOpen, setEditOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);

  const project = useQuery({
    queryKey: ["project", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const members = useQuery({
    queryKey: ["project-members", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("project_members")
        .select("user_id, profiles:user_id(id, full_name, email)")
        .eq("project_id", id);
      if (error) throw error;
      return data ?? [];
    },
  });

  const tasks = useQuery({
    queryKey: ["project-tasks", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tasks")
        .select("*, assignee:assignee_id(full_name, email)")
        .eq("project_id", id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const p = project.data as any;
  if (project.isLoading) return <div className="p-10 text-sm text-muted-foreground">Loading…</div>;
  if (!p) return <div className="p-10 text-sm text-muted-foreground">Project not found.</div>;

  const rem = remainingDays(p.end_date);
  // Always use the published public domain so the client link never lands on
  // a workspace-protected preview URL (which would show "Request access").
  const publicOrigin = "https://flow-buddy-088.lovable.app";
  const publicUrl = p.public_token
    ? `${publicOrigin}/p/${p.public_token}`
    : "";

  const copyLink = async () => {
    if (!publicUrl) return;
    await navigator.clipboard.writeText(publicUrl);
    toast.success("Client link copied");
  };

  const remove = async () => {
    const { error } = await supabase.from("projects").delete().eq("id", id);
    if (error) toast.error(error.message);
    else {
      toast.success("Project deleted");
      navigate({ to: "/app/projects" });
    }
  };

  return (
    <div className="mx-auto max-w-6xl p-6 md:p-10">
      <Link
        to="/app/projects"
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" /> All projects
      </Link>

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <Badge variant="outline" className={statusTone(p.status)}>
              {statusLabel(p.status)}
            </Badge>
            <span className="text-sm text-muted-foreground">
              {p.client_name ?? "No client"}
            </span>
          </div>
          <h1 className="mt-2 bg-gradient-to-r from-foreground to-accent bg-clip-text text-3xl font-semibold tracking-tight text-transparent">
            {p.name}
          </h1>
          {p.description && (
            <p className="mt-3 max-w-2xl text-muted-foreground">{p.description}</p>
          )}
        </div>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="mr-2 h-4 w-4" /> Edit
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" size="sm">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete project?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This permanently deletes the project and all its tasks.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={remove}>Delete</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        )}
      </div>

      {/* Public client link */}
      {publicUrl && (
        <Card className="mt-6 flex flex-wrap items-center justify-between gap-3 border-brand-4/30 bg-gradient-to-r from-brand-4/10 via-brand-5/5 to-transparent p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-4/15 text-brand-4">
              <LinkIcon className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Client share link
              </div>
              <a
                href={publicUrl}
                target="_blank"
                rel="noreferrer"
                className="block truncate text-sm font-medium text-foreground hover:underline"
              >
                {publicUrl}
              </a>
            </div>
          </div>
          <Button size="sm" variant="outline" onClick={copyLink}>
            <Copy className="mr-2 h-4 w-4" /> Copy
          </Button>
        </Card>
      )}

      <div className="mt-6 grid gap-4 md:grid-cols-5">
        <Card className="bg-gradient-to-br from-brand-3/15 via-brand-3/5 to-transparent p-4">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Progress</div>
          <div className="mt-2 text-2xl font-semibold">{p.progress}%</div>
          <Progress value={p.progress} className="mt-2 h-1.5" />
        </Card>
        <Card className="bg-gradient-to-br from-brand-4/15 via-brand-4/5 to-transparent p-4">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Start</div>
          <div className="mt-2 text-base font-medium">
            {p.start_date ? new Date(p.start_date).toLocaleDateString() : "—"}
          </div>
        </Card>
        <Card className="bg-gradient-to-br from-brand-2/15 via-brand-2/5 to-transparent p-4">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">End</div>
          <div className="mt-2 text-base font-medium">
            {p.end_date ? new Date(p.end_date).toLocaleDateString() : "—"}
          </div>
        </Card>
        <Card className="bg-gradient-to-br from-brand-1/15 via-brand-1/5 to-transparent p-4">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Remaining</div>
          <div className="mt-2 text-base font-medium">
            {rem === null ? "—" : rem < 0 ? `${Math.abs(rem)}d overdue` : `${rem} days`}
          </div>
        </Card>
        <Card className="bg-gradient-to-br from-brand-5/15 via-brand-5/5 to-transparent p-4">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Tasks</div>
          <div className="mt-2 text-2xl font-semibold">{tasks.data?.length ?? 0}</div>
        </Card>
      </div>

      {/* Assigned client & team summary */}
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Card className="p-4">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Assigned client</div>
          <div className="mt-1 text-lg font-semibold">{p.client_name ?? "No client assigned"}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs uppercase tracking-wider text-muted-foreground">Assigned employees</div>
          <div className="mt-1 flex flex-wrap gap-2">
            {(members.data ?? []).length === 0 && (
              <span className="text-sm text-muted-foreground">No team members yet</span>
            )}
            {(members.data ?? []).map((m: any) => (
              <Badge key={m.user_id} variant="outline" className="bg-brand-4/10 text-foreground">
                {m.profiles?.full_name || m.profiles?.email}
              </Badge>
            ))}
          </div>
        </Card>
      </div>

      {/* Weekly plan */}
      {Array.isArray(p.weekly_plans) && p.weekly_plans.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Weekly plan {p.duration_weeks ? `· ${p.duration_weeks} weeks` : ""}
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {(p.weekly_plans as any[]).map((w) => (
              <Card key={w.week} className="p-4">
                <div className="text-xs font-medium uppercase tracking-wider text-accent">Week {w.week}</div>
                <p className="mt-1 whitespace-pre-wrap text-sm text-foreground/90">
                  {w.notes || <span className="text-muted-foreground">No notes yet.</span>}
                </p>
              </Card>
            ))}
          </div>
        </section>
      )}

      <Tabs defaultValue="tasks" className="mt-10">
        <TabsList>
          <TabsTrigger value="tasks">Tasks</TabsTrigger>
          <TabsTrigger value="files">Documents</TabsTrigger>
          <TabsTrigger value="notes">Notes</TabsTrigger>
          <TabsTrigger value="timeline">Activity</TabsTrigger>
          <TabsTrigger value="team">Team</TabsTrigger>
        </TabsList>

        <TabsContent value="tasks" className="mt-6">
          <div className="mb-3 flex items-center justify-end">
            {canManage && (
              <Button size="sm" variant="outline" onClick={() => setTaskOpen(true)}>
                <Plus className="mr-1.5 h-4 w-4" /> Add task
              </Button>
            )}
          </div>
          <div className="space-y-2">
            {(tasks.data ?? []).map((t: any) => (
              <Card key={t.id} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{t.name}</div>
                    {t.description && (
                      <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{t.description}</p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <Badge variant="outline" className={taskStatusTone(t.status)}>
                        {taskStatusLabel(t.status)}
                      </Badge>
                      <Badge variant="outline" className={priorityTone(t.priority)}>
                        {t.priority}
                      </Badge>
                      {t.assignee?.full_name && (
                        <span className="text-muted-foreground">→ {t.assignee.full_name}</span>
                      )}
                      {t.due_date && (
                        <span className="text-muted-foreground">
                          Due {new Date(t.due_date).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="w-20 shrink-0 text-right text-xs text-muted-foreground">
                    {t.progress}%
                  </div>
                </div>
              </Card>
            ))}
            {(tasks.data ?? []).length === 0 && (
              <Card className="p-6 text-sm text-muted-foreground">No tasks yet.</Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="files" className="mt-6">
          <ProjectFiles projectId={id} />
        </TabsContent>

        <TabsContent value="notes" className="mt-6">
          <NotesPanel projectId={id} />
        </TabsContent>

        <TabsContent value="timeline" className="mt-6">
          <ProjectTimeline projectId={id} />
        </TabsContent>

        <TabsContent value="team" className="mt-6">
          <div className="mb-3 flex items-center justify-end">
            {canManage && (
              <Button size="sm" variant="outline" onClick={() => setAssignOpen(true)}>
                <UserPlus className="mr-1.5 h-4 w-4" /> Assign
              </Button>
            )}
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {(members.data ?? []).map((m: any) => (
              <div key={m.user_id} className="rounded-lg border border-border bg-card p-3 text-sm">
                <div className="font-medium">{m.profiles?.full_name || "—"}</div>
                <div className="text-xs text-muted-foreground">{m.profiles?.email}</div>
              </div>
            ))}
            {(members.data ?? []).length === 0 && (
              <Card className="p-6 text-sm text-muted-foreground">No team members assigned.</Card>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {canManage && (
        <>
          <ProjectFormDialog
            open={editOpen}
            onOpenChange={setEditOpen}
            project={p as any}
            onSaved={() => {
              qc.invalidateQueries({ queryKey: ["project", id] });
              qc.invalidateQueries({ queryKey: ["projects"] });
            }}
          />
          <TaskFormDialog
            open={taskOpen}
            onOpenChange={setTaskOpen}
            projectId={id}
            memberIds={(members.data ?? []).map((m: any) => m.user_id)}
            onSaved={() => qc.invalidateQueries({ queryKey: ["project-tasks", id] })}
          />
          <AssignMembersDialog
            open={assignOpen}
            onOpenChange={setAssignOpen}
            projectId={id}
            currentMemberIds={(members.data ?? []).map((m: any) => m.user_id)}
            onSaved={() => qc.invalidateQueries({ queryKey: ["project-members", id] })}
          />
        </>
      )}
    </div>
  );
}
