import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PROJECT_STATUSES, statusLabel } from "@/lib/format";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";

const DURATIONS = [3, 4, 5, 6, 7, 8, 9, 10];

type WeeklyPlan = { week: number; notes: string };

export interface ProjectFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
  project?: {
    id: string;
    name: string;
    description: string | null;
    client_name?: string | null;
    start_date: string | null;
    end_date: string | null;
    status: string;
    progress: number;
    duration_weeks?: number | null;
    weekly_plans?: WeeklyPlan[] | null;
  };
}

export function ProjectFormDialog({ open, onOpenChange, onSaved, project }: ProjectFormDialogProps) {
  const { user } = useAuth();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [clientName, setClientName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [status, setStatus] = useState<string>("planning");
  const [progress, setProgress] = useState<number>(0);
  const [duration, setDuration] = useState<number>(4);
  const [plans, setPlans] = useState<WeeklyPlan[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName(project?.name ?? "");
      setDescription(project?.description ?? "");
      setClientName(project?.client_name ?? "");
      setStartDate(project?.start_date ?? "");
      setEndDate(project?.end_date ?? "");
      setStatus(project?.status ?? "planning");
      setProgress(project?.progress ?? 0);
      const d = project?.duration_weeks ?? 4;
      setDuration(d);
      const existing = (project?.weekly_plans ?? []) as WeeklyPlan[];
      setPlans(
        Array.from({ length: d }, (_, i) => {
          const w = i + 1;
          const found = existing.find((p) => p.week === w);
          return { week: w, notes: found?.notes ?? "" };
        }),
      );
    }
  }, [open, project]);

  useEffect(() => {
    setPlans((prev) =>
      Array.from({ length: duration }, (_, i) => {
        const w = i + 1;
        const found = prev.find((p) => p.week === w);
        return { week: w, notes: found?.notes ?? "" };
      }),
    );
  }, [duration]);

  const submit = async () => {
    if (!name.trim()) {
      toast.error("Project name is required");
      return;
    }
    setBusy(true);
    const payload = {
      name: name.trim(),
      description: description.trim() || null,
      client_name: clientName.trim() || null,
      start_date: startDate || null,
      end_date: endDate || null,
      status: status as any,
      progress: Math.max(0, Math.min(100, Number(progress) || 0)),
      duration_weeks: duration,
      weekly_plans: plans as any,
    };
    const res = project
      ? await supabase.from("projects").update(payload).eq("id", project.id)
      : await supabase.from("projects").insert({ ...payload, created_by: user?.id });
    setBusy(false);
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    toast.success(project ? "Project updated" : "Project created");
    onOpenChange(false);
    onSaved?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{project ? "Edit project" : "New project"}</DialogTitle>
          <DialogDescription>
            {project ? "Update project details and weekly plans." : "Create a project with a weekly plan. A unique client link is generated automatically."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Project name</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />
          </div>
          <div className="space-y-2">
            <Label>Client name</Label>
            <Input
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              maxLength={200}
              placeholder="Acme Corp"
            />
          </div>
          <div className="space-y-2">
            <Label>Description</Label>
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={2000} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Start date</Label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>End date</Label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PROJECT_STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>{statusLabel(s)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Duration</Label>
              <Select value={String(duration)} onValueChange={(v) => setDuration(Number(v))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {DURATIONS.map((d) => (
                    <SelectItem key={d} value={String(d)}>{d} weeks</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Progress (%)</Label>
              <Input
                type="number"
                min={0}
                max={100}
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <Label className="text-sm font-semibold">Weekly plan</Label>
            <p className="text-xs text-muted-foreground">Add planning notes for each week. Visible to admins, employees, and the client via the share link.</p>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {plans.map((p, i) => (
                <div key={p.week} className="rounded-lg border border-border bg-secondary/30 p-3">
                  <div className="mb-1 text-xs font-medium uppercase tracking-wider text-accent">
                    Week {p.week}
                  </div>
                  <Textarea
                    rows={2}
                    placeholder={`Goals & deliverables for week ${p.week}…`}
                    value={p.notes}
                    onChange={(e) => {
                      const next = [...plans];
                      next[i] = { ...next[i], notes: e.target.value };
                      setPlans(next);
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} disabled={busy}>
            {busy ? "Saving…" : project ? "Save changes" : "Create project"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
