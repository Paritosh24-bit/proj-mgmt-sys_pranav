import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/app/updates/")({
  component: Updates,
});

function Updates() {
  return (
    <div className="mx-auto max-w-5xl p-6 md:p-10">
      <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">Updates</p>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight">My updates</h1>

      <Tabs defaultValue="daily" className="mt-8">
        <TabsList>
          <TabsTrigger value="daily">Daily</TabsTrigger>
          <TabsTrigger value="weekly">Weekly</TabsTrigger>
        </TabsList>
        <TabsContent value="daily" className="mt-6">
          <DailyTab />
        </TabsContent>
        <TabsContent value="weekly" className="mt-6">
          <WeeklyTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

const STATUSES = ["in_progress", "completed", "blocked", "on_hold"] as const;
const statusLabel = (s: string) =>
  ({ in_progress: "In progress", completed: "Completed", blocked: "Blocked", on_hold: "On hold" })[s] ?? s;

function DailyTab() {
  const { user, role } = useAuth();
  const qc = useQueryClient();
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [projectId, setProjectId] = useState("none");
  const [taskId, setTaskId] = useState("none");
  const [description, setDescription] = useState("");
  const [hours, setHours] = useState("");
  const [status, setStatus] = useState<string>("in_progress");
  const [percent, setPercent] = useState("0");
  const [busy, setBusy] = useState(false);

  const projects = useQuery({
    queryKey: ["projects-min"],
    queryFn: async () => (await supabase.from("projects").select("id, name").order("name")).data ?? [],
  });
  const tasks = useQuery({
    queryKey: ["my-tasks", user?.id, projectId],
    queryFn: async () => {
      let q = supabase.from("tasks").select("id, name, project_id");
      if (role === "employee") q = q.eq("assignee_id", user!.id);
      if (projectId !== "none") q = q.eq("project_id", projectId);
      return (await q.order("name")).data ?? [];
    },
    enabled: !!user,
  });

  const updates = useQuery({
    queryKey: ["daily-updates", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("daily_updates")
        .select("*, projects:project_id(name), tasks:task_id(name)")
        .eq("user_id", user!.id)
        .order("update_date", { ascending: false })
        .limit(30);
      return data ?? [];
    },
    enabled: !!user,
  });

  const submit = async () => {
    if (!description.trim()) return toast.error("Description required");
    setBusy(true);
    const { error } = await supabase.from("daily_updates").insert({
      user_id: user!.id,
      project_id: projectId === "none" ? null : projectId,
      task_id: taskId === "none" ? null : taskId,
      update_date: date,
      description: description.trim(),
      hours_worked: Number(hours) || 0,
      status: status as any,
      completion_percentage: Math.max(0, Math.min(100, Number(percent) || 0)),
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    toast.success("Update saved");
    setDescription(""); setHours(""); setPercent("0"); setStatus("in_progress");
    qc.invalidateQueries({ queryKey: ["daily-updates", user?.id] });
  };

  const remove = async (id: string) => {
    await supabase.from("daily_updates").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["daily-updates", user?.id] });
  };

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1fr]">
      <Card className="p-5">
        <h3 className="mb-3 text-sm font-medium uppercase tracking-wider text-muted-foreground">New entry</h3>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
            <div className="space-y-1.5"><Label>Hours worked</Label><Input type="number" step="0.25" min="0" max="24" value={hours} onChange={(e) => setHours(e.target.value)} /></div>
          </div>
          <div className="space-y-1.5">
            <Label>Project</Label>
            <Select value={projectId} onValueChange={(v) => { setProjectId(v); setTaskId("none"); }}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— None —</SelectItem>
                {(projects.data ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Task</Label>
            <Select value={taskId} onValueChange={setTaskId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">— None —</SelectItem>
                {(tasks.data ?? []).map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5"><Label>Description</Label><Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => <SelectItem key={s} value={s}>{statusLabel(s)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label>Completion %</Label><Input type="number" min="0" max="100" value={percent} onChange={(e) => setPercent(e.target.value)} /></div>
          </div>
          <Button onClick={submit} disabled={busy} className="w-full">{busy ? "Saving…" : "Save daily update"}</Button>
        </div>
      </Card>

      <div className="space-y-3">
        <h3 className="text-sm font-medium uppercase tracking-wider text-muted-foreground">Recent entries</h3>
        {(updates.data ?? []).map((u: any) => (
          <Card key={u.id} className="p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{new Date(u.update_date).toLocaleDateString()}</span>
                  <Badge variant="outline">{statusLabel(u.status)}</Badge>
                  {u.projects?.name && <span>{u.projects.name}</span>}
                  {u.tasks?.name && <span>· {u.tasks.name}</span>}
                  <span>· {Number(u.hours_worked)}h</span>
                </div>
                <p className="mt-2 text-sm">{u.description}</p>
                <Progress value={u.completion_percentage} className="mt-2 h-1.5" />
              </div>
              <Button size="icon" variant="ghost" onClick={() => remove(u.id)}><Trash2 className="h-4 w-4" /></Button>
            </div>
          </Card>
        ))}
        {(updates.data ?? []).length === 0 && (
          <Card className="p-6 text-sm text-muted-foreground">No daily updates yet.</Card>
        )}
      </div>
    </div>
  );
}

function startOfWeek(d = new Date()) {
  const day = d.getDay();
  const diff = (day + 6) % 7; // Monday-start
  const x = new Date(d);
  x.setDate(d.getDate() - diff);
  return x.toISOString().slice(0, 10);
}

function WeeklyTab() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [weekStart, setWeekStart] = useState(startOfWeek());
  const [projectId, setProjectId] = useState("none");
  const [summary, setSummary] = useState("");
  const [accomplishments, setAccomplishments] = useState("");
  const [pending, setPending] = useState("");
  const [nextPlan, setNextPlan] = useState("");
  const [busy, setBusy] = useState(false);

  const projects = useQuery({
    queryKey: ["projects-min"],
    queryFn: async () => (await supabase.from("projects").select("id, name").order("name")).data ?? [],
  });

  const updates = useQuery({
    queryKey: ["weekly-updates", user?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from("weekly_updates")
        .select("*, projects:project_id(name)")
        .eq("user_id", user!.id)
        .order("week_start_date", { ascending: false })
        .limit(12);
      return data ?? [];
    },
    enabled: !!user,
  });

  const existing = (updates.data ?? []).find(
    (u: any) => u.week_start_date === weekStart && (u.project_id ?? "none") === projectId,
  );

  useEffect(() => {
    setSummary(existing?.summary ?? "");
    setAccomplishments(existing?.accomplishments ?? "");
    setPending(existing?.pending_work ?? "");
    setNextPlan(existing?.next_week_plan ?? "");
  }, [existing?.id, weekStart, projectId]);

  const submit = async () => {
    setBusy(true);
    const payload = {
      user_id: user!.id,
      project_id: projectId === "none" ? null : projectId,
      week_start_date: weekStart,
      summary: summary.trim() || null,
      accomplishments: accomplishments.trim() || null,
      pending_work: pending.trim() || null,
      next_week_plan: nextPlan.trim() || null,
    };
    const res = existing
      ? await supabase.from("weekly_updates").update(payload).eq("id", existing.id)
      : await supabase.from("weekly_updates").insert(payload);
    setBusy(false);
    if (res.error) return toast.error(res.error.message);
    toast.success("Weekly update saved");
    qc.invalidateQueries({ queryKey: ["weekly-updates", user?.id] });
  };

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1fr]">
      <Card className="p-5">
        <h3 className="mb-3 text-sm font-medium uppercase tracking-wider text-muted-foreground">
          {existing ? "Edit week" : "New week"}
        </h3>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label>Week starting</Label><Input type="date" value={weekStart} onChange={(e) => setWeekStart(e.target.value)} /></div>
            <div className="space-y-1.5">
              <Label>Project</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— None —</SelectItem>
                  {(projects.data ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5"><Label>Summary</Label><Textarea rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={2000} /></div>
          <div className="space-y-1.5"><Label>Accomplishments</Label><Textarea rows={3} value={accomplishments} onChange={(e) => setAccomplishments(e.target.value)} maxLength={2000} /></div>
          <div className="space-y-1.5"><Label>Pending work</Label><Textarea rows={2} value={pending} onChange={(e) => setPending(e.target.value)} maxLength={2000} /></div>
          <div className="space-y-1.5"><Label>Next week plan</Label><Textarea rows={2} value={nextPlan} onChange={(e) => setNextPlan(e.target.value)} maxLength={2000} /></div>
          <Button onClick={submit} disabled={busy} className="w-full">{busy ? "Saving…" : "Save weekly update"}</Button>
        </div>
      </Card>

      <div className="space-y-3">
        <h3 className="text-sm font-medium uppercase tracking-wider text-muted-foreground">History</h3>
        {(updates.data ?? []).map((u: any) => (
          <Card key={u.id} className="p-4">
            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Week of {new Date(u.week_start_date).toLocaleDateString()}</span>
              {u.projects?.name && <Badge variant="outline">{u.projects.name}</Badge>}
            </div>
            {u.summary && <p className="mt-2 text-sm">{u.summary}</p>}
            {u.accomplishments && <p className="mt-2 text-sm"><span className="text-muted-foreground">Wins: </span>{u.accomplishments}</p>}
            {u.next_week_plan && <p className="mt-1 text-sm"><span className="text-muted-foreground">Next: </span>{u.next_week_plan}</p>}
          </Card>
        ))}
        {(updates.data ?? []).length === 0 && (
          <Card className="p-6 text-sm text-muted-foreground">No weekly updates yet.</Card>
        )}
      </div>
    </div>
  );
}
