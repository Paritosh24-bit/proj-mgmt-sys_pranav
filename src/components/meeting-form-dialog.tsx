import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth-context";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  meeting?: any;
  onSaved?: () => void;
  defaultProjectId?: string;
}

export function MeetingFormDialog({ open, onOpenChange, meeting, onSaved, defaultProjectId }: Props) {
  const { user } = useAuth();
  const editing = !!meeting?.id;
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState<string>(defaultProjectId ?? "");
  const [agenda, setAgenda] = useState("");
  const [notes, setNotes] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [duration, setDuration] = useState("30");
  const [meetLink, setMeetLink] = useState("");
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [busy, setBusy] = useState(false);

  const projects = useQuery({
    queryKey: ["projects-min"],
    queryFn: async () => {
      const { data } = await supabase.from("projects").select("id, name").order("name");
      return data ?? [];
    },
    enabled: open,
  });

  const team = useQuery({
    queryKey: ["meeting-team-options"],
    queryFn: async () => {
      const [rolesRes, profilesRes] = await Promise.all([
        supabase.from("user_roles").select("user_id, role"),
        supabase.from("profiles").select("id, full_name, email"),
      ]);
      const roles = rolesRes.data ?? [];
      const profById = new Map((profilesRes.data ?? []).map((p) => [p.id, p]));
      return roles
        .filter((r) => r.role === "admin" || r.role === "employee")
        .map((r) => {
          const p = profById.get(r.user_id);
          return p ? { id: p.id, name: p.full_name || p.email, email: p.email, role: r.role } : null;
        })
        .filter(Boolean) as { id: string; name: string; email: string; role: string }[];
    },
    enabled: open,
  });

  useEffect(() => {
    if (open) {
      setTitle(meeting?.title ?? "");
      setProjectId(meeting?.project_id ?? defaultProjectId ?? "");
      setAgenda(meeting?.agenda ?? "");
      setNotes(meeting?.notes ?? "");
      setScheduledAt(
        meeting?.scheduled_at
          ? new Date(meeting.scheduled_at).toISOString().slice(0, 16)
          : new Date(Date.now() + 60 * 60 * 1000).toISOString().slice(0, 16),
      );
      setDuration(String(meeting?.duration_minutes ?? 30));
      setMeetLink(meeting?.meet_link ?? "");
      setSelectedUserIds((meeting?.participant_user_ids ?? []) as string[]);
      setClientName(meeting?.client_name ?? "");
      setClientEmail(meeting?.client_email ?? "");
    }
  }, [open, meeting, defaultProjectId]);

  const toggleUser = (id: string) =>
    setSelectedUserIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const admins = useMemo(() => (team.data ?? []).filter((t) => t.role === "admin"), [team.data]);
  const employees = useMemo(() => (team.data ?? []).filter((t) => t.role === "employee"), [team.data]);

  const submit = async () => {
    if (!title.trim() || !projectId || !scheduledAt) {
      toast.error("Title, project and date are required");
      return;
    }
    const trimmedLink = meetLink.trim();
    if (trimmedLink && !/^https?:\/\//i.test(trimmedLink)) {
      toast.error("Meet link must start with http:// or https://");
      return;
    }
    const cEmail = clientEmail.trim();
    if (cEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cEmail)) {
      toast.error("Invalid client email");
      return;
    }
    setBusy(true);
    const payload: any = {
      title: title.trim(),
      project_id: projectId,
      agenda: agenda.trim() || null,
      notes: notes.trim() || null,
      scheduled_at: new Date(scheduledAt).toISOString(),
      duration_minutes: Number(duration) || 30,
      meet_link: trimmedLink || null,
      participant_user_ids: selectedUserIds,
      client_name: clientName.trim() || null,
      client_email: cEmail || null,
    };
    const res = editing
      ? await (supabase.from("meetings") as any).update(payload).eq("id", meeting.id).select("id").maybeSingle()
      : await (supabase.from("meetings") as any)
          .insert({ ...payload, created_by: user?.id })
          .select("id")
          .maybeSingle();
    if (res.error) {
      setBusy(false);
      toast.error(res.error.message);
      return;
    }
    const meetingId = (res.data as any)?.id ?? meeting?.id;
    if (selectedUserIds.length && meetingId) {
      const { error: rpcErr } = await (supabase as any).rpc("notify_meeting_members", {
        _meeting_id: meetingId,
        _user_ids: selectedUserIds,
        _kind: editing ? "meeting_updated" : "meeting_created",
      });
      if (rpcErr) console.warn("notify_meeting_members failed", rpcErr);
    }
    setBusy(false);
    toast.success(editing ? "Meeting updated" : "Meeting created");
    onOpenChange(false);
    onSaved?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{editing ? "Edit meeting" : "New meeting"}</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
          </div>
          <div className="space-y-2">
            <Label>Project</Label>
            <Select value={projectId} onValueChange={setProjectId} disabled={!!defaultProjectId}>
              <SelectTrigger><SelectValue placeholder="Pick a project" /></SelectTrigger>
              <SelectContent>
                {(projects.data ?? []).map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Date & time</Label>
              <Input type="datetime-local" value={scheduledAt} onChange={(e) => setScheduledAt(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Duration (min)</Label>
              <Input type="number" min={5} max={480} value={duration} onChange={(e) => setDuration(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Meeting link (optional)</Label>
            <Input
              type="url"
              placeholder="https://meet.google.com/xxx-yyyy-zzz"
              value={meetLink}
              onChange={(e) => setMeetLink(e.target.value)}
              maxLength={500}
            />
          </div>

          <div className="space-y-2 rounded-md border border-border p-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm">Internal team</Label>
              <span className="text-xs text-muted-foreground">
                {selectedUserIds.length} selected
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Select team members and admins. They'll get an in-app notification.
            </p>
            <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
              {admins.length > 0 && (
                <div className="mb-1 mt-1 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Admins</div>
              )}
              {admins.map((p) => (
                <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 hover:bg-secondary/60">
                  <Checkbox checked={selectedUserIds.includes(p.id)} onCheckedChange={() => toggleUser(p.id)} />
                  <span className="flex-1 truncate text-sm">{p.name}</span>
                  <Badge variant="outline" className="text-[10px]">admin</Badge>
                </label>
              ))}
              {employees.length > 0 && (
                <div className="mb-1 mt-2 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">Users</div>
              )}
              {employees.map((p) => (
                <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 hover:bg-secondary/60">
                  <Checkbox checked={selectedUserIds.includes(p.id)} onCheckedChange={() => toggleUser(p.id)} />
                  <span className="flex-1 truncate text-sm">{p.name}</span>
                </label>
              ))}
              {team.data && team.data.length === 0 && (
                <p className="text-xs text-muted-foreground">No team members found.</p>
              )}
            </div>
          </div>

          <div className="space-y-2 rounded-md border border-border p-3">
            <Label className="text-sm">Client</Label>
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Client name" value={clientName} onChange={(e) => setClientName(e.target.value)} maxLength={120} />
              <Input placeholder="client@example.com" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} maxLength={200} />
            </div>
            <p className="text-xs text-muted-foreground">Shown on the public client link.</p>
          </div>

          <div className="space-y-2">
            <Label>Agenda</Label>
            <Textarea rows={2} value={agenda} onChange={(e) => setAgenda(e.target.value)} maxLength={2000} />
          </div>
          <div className="space-y-2">
            <Label>Notes</Label>
            <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={4000} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button onClick={submit} disabled={busy}>{busy ? "Saving…" : editing ? "Save" : "Create"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
