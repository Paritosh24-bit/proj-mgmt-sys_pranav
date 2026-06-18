import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  TASK_STATUSES,
  priorityTone,
  taskStatusLabel,
  taskStatusTone,
} from "@/lib/format";
import { toast } from "sonner";

export const Route = createFileRoute("/app/tasks/")({
  component: TasksPage,
});

function TasksPage() {
  const { user, role } = useAuth();
  const qc = useQueryClient();

  const { data = [], isLoading } = useQuery({
    queryKey: ["all-tasks", role, user?.id],
    queryFn: async () => {
      let q = supabase
        .from("tasks")
        .select("*, project:project_id(id, name), assignee:assignee_id(full_name)")
        .order("due_date", { ascending: true, nullsFirst: false });
      if (role === "employee") q = q.eq("assignee_id", user!.id);
      const { data, error } = await q;
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!user,
  });

  const updateStatus = async (taskId: string, newStatus: string) => {
    const progress = newStatus === "completed" ? 100 : newStatus === "in_progress" ? 50 : 0;
    const { error } = await supabase
      .from("tasks")
      .update({ status: newStatus as any, progress })
      .eq("id", taskId);
    if (error) toast.error(error.message);
    else {
      toast.success("Task updated");
      qc.invalidateQueries({ queryKey: ["all-tasks"] });
    }
  };

  return (
    <div className="mx-auto max-w-6xl p-6 md:p-10">
      <div className="mb-6">
        <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
          Tasks
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">
          {role === "employee" ? "My tasks" : "All tasks"}
        </h1>
      </div>

      <div className="space-y-2">
        {data.map((t: any) => {
          const canEdit = role === "admin" || t.assignee_id === user?.id;
          return (
            <Card key={t.id} className="p-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{t.name}</span>
                    <Badge variant="outline" className={priorityTone(t.priority)}>
                      {t.priority}
                    </Badge>
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {t.project && (
                      <Link
                        to="/app/projects/$id"
                        params={{ id: t.project.id }}
                        className="hover:text-foreground"
                      >
                        {t.project.name}
                      </Link>
                    )}
                    {t.due_date && <> · Due {new Date(t.due_date).toLocaleDateString()}</>}
                    {t.assignee?.full_name && <> · {t.assignee.full_name}</>}
                  </div>
                  {t.description && (
                    <p className="mt-2 text-sm text-muted-foreground line-clamp-2">{t.description}</p>
                  )}
                </div>
                <div className="flex w-44 shrink-0 flex-col items-end gap-2">
                  {canEdit ? (
                    <Select value={t.status} onValueChange={(v) => updateStatus(t.id, v)}>
                      <SelectTrigger className="h-8 w-40">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TASK_STATUSES.map((s) => (
                          <SelectItem key={s} value={s}>{taskStatusLabel(s)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Badge variant="outline" className={taskStatusTone(t.status)}>
                      {taskStatusLabel(t.status)}
                    </Badge>
                  )}
                  <div className="w-40">
                    <Progress value={t.progress} className="h-1.5" />
                    <div className="mt-1 text-right text-xs text-muted-foreground">{t.progress}%</div>
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
        {!isLoading && data.length === 0 && (
          <Card className="p-8 text-center text-sm text-muted-foreground">No tasks.</Card>
        )}
      </div>
    </div>
  );
}
