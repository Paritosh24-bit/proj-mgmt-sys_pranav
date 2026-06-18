import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Pencil, Plus, Trash2, Video, X } from "lucide-react";
import { MeetingFormDialog } from "@/components/meeting-form-dialog";
import { toast } from "sonner";

export const Route = createFileRoute("/app/meetings/$id")({
  component: MeetingDetail,
});

function MeetingDetail() {
  const { id } = Route.useParams();
  const { role, user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const [newItem, setNewItem] = useState("");
  const [newAssignee, setNewAssignee] = useState<string>("none");
  const [newDue, setNewDue] = useState("");
  const [addParticipant, setAddParticipant] = useState<string>("");

  const meeting = useQuery({
    queryKey: ["meeting", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("meetings")
        .select("*, projects:project_id(id, name)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const participants = useQuery({
    queryKey: ["meeting-participants", id],
    queryFn: async () => {
      const { data } = await supabase
        .from("meeting_participants")
        .select("id, user_id, profiles:user_id(full_name, email)")
        .eq("meeting_id", id);
      return data ?? [];
    },
  });

  const actionItems = useQuery({
    queryKey: ["meeting-actions", id],
    queryFn: async () => {
      const { data } = await supabase
        .from("action_items")
        .select("*, assignee:assignee_id(full_name, email)")
        .eq("meeting_id", id)
        .order("created_at");
      return data ?? [];
    },
  });

  const profiles = useQuery({
    queryKey: ["profiles-all"],
    queryFn: async () => {
      const { data } = await supabase.from("profiles").select("id, full_name, email").order("full_name");
      return data ?? [];
    },
  });

  const m = meeting.data;
  if (meeting.isLoading) return <div className="p-10 text-sm text-muted-foreground">Loading…</div>;
  if (!m) return <div className="p-10 text-sm text-muted-foreground">Meeting not found.</div>;

  const canManage =
    role === "admin" || (role === "employee" && (m.created_by === user?.id || true));

  const remove = async () => {
    if (!confirm("Delete this meeting?")) return;
    const { error } = await supabase.from("meetings").delete().eq("id", id);
    if (error) toast.error(error.message);
    else { toast.success("Deleted"); navigate({ to: "/app/meetings" }); }
  };

  const addAction = async () => {
    if (!newItem.trim()) return;
    const { error } = await supabase.from("action_items").insert({
      meeting_id: id,
      description: newItem.trim(),
      assignee_id: newAssignee === "none" ? null : newAssignee,
      due_date: newDue || null,
    });
    if (error) return toast.error(error.message);
    setNewItem(""); setNewAssignee("none"); setNewDue("");
    qc.invalidateQueries({ queryKey: ["meeting-actions", id] });
  };

  const toggleAction = async (itemId: string, completed: boolean) => {
    await supabase.from("action_items").update({ completed }).eq("id", itemId);
    qc.invalidateQueries({ queryKey: ["meeting-actions", id] });
  };

  const deleteAction = async (itemId: string) => {
    await supabase.from("action_items").delete().eq("id", itemId);
    qc.invalidateQueries({ queryKey: ["meeting-actions", id] });
  };

  const addParticipantFn = async () => {
    if (!addParticipant) return;
    const { error } = await supabase.from("meeting_participants").insert({
      meeting_id: id,
      user_id: addParticipant,
    });
    if (error) return toast.error(error.message);
    setAddParticipant("");
    qc.invalidateQueries({ queryKey: ["meeting-participants", id] });
  };

  const removeParticipant = async (pid: string) => {
    await supabase.from("meeting_participants").delete().eq("id", pid);
    qc.invalidateQueries({ queryKey: ["meeting-participants", id] });
  };

  const participantIds = new Set((participants.data ?? []).map((p: any) => p.user_id));
  const availableProfiles = (profiles.data ?? []).filter((p) => !participantIds.has(p.id));

  return (
    <div className="mx-auto max-w-5xl p-6 md:p-10">
      <Link to="/app/meetings" className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> All meetings
      </Link>

      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <Badge variant="outline">{(m as any).projects?.name ?? "—"}</Badge>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">{m.title}</h1>
          <div className="mt-2 text-sm text-muted-foreground">
            {new Date(m.scheduled_at).toLocaleString()} · {m.duration_minutes} min
          </div>
          {(m as any).meet_link && (
            <a
              href={(m as any).meet_link}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-2 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground shadow-sm transition hover:opacity-90"
            >
              <Video className="h-4 w-4" /> Join Google Meet
            </a>
          )}
        </div>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="mr-2 h-4 w-4" /> Edit
            </Button>
            <Button variant="outline" size="sm" onClick={remove}>
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {m.agenda && (
            <Card className="p-5">
              <h3 className="mb-2 text-sm font-medium uppercase tracking-wider text-muted-foreground">Agenda</h3>
              <p className="whitespace-pre-wrap text-sm">{m.agenda}</p>
            </Card>
          )}
          {m.notes && (
            <Card className="p-5">
              <h3 className="mb-2 text-sm font-medium uppercase tracking-wider text-muted-foreground">Notes</h3>
              <p className="whitespace-pre-wrap text-sm">{m.notes}</p>
            </Card>
          )}

          <Card className="p-5">
            <h3 className="mb-3 text-sm font-medium uppercase tracking-wider text-muted-foreground">Action items</h3>
            <div className="space-y-2">
              {(actionItems.data ?? []).map((a: any) => (
                <div key={a.id} className="flex items-start gap-3 rounded-md border border-border p-3">
                  <Checkbox
                    checked={a.completed}
                    onCheckedChange={(v) => toggleAction(a.id, !!v)}
                    disabled={!canManage}
                  />
                  <div className="min-w-0 flex-1">
                    <div className={a.completed ? "line-through text-muted-foreground" : ""}>{a.description}</div>
                    <div className="mt-1 flex gap-3 text-xs text-muted-foreground">
                      {a.assignee?.full_name && <span>→ {a.assignee.full_name}</span>}
                      {a.due_date && <span>Due {new Date(a.due_date).toLocaleDateString()}</span>}
                    </div>
                  </div>
                  {canManage && (
                    <Button size="icon" variant="ghost" onClick={() => deleteAction(a.id)}>
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
              {(actionItems.data ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">No action items yet.</p>
              )}
            </div>
            {canManage && (
              <div className="mt-4 grid gap-2 md:grid-cols-[1fr_180px_140px_auto]">
                <Input placeholder="What needs to be done?" value={newItem} onChange={(e) => setNewItem(e.target.value)} />
                <Select value={newAssignee} onValueChange={setNewAssignee}>
                  <SelectTrigger><SelectValue placeholder="Assignee" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Unassigned</SelectItem>
                    {(profiles.data ?? []).map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input type="date" value={newDue} onChange={(e) => setNewDue(e.target.value)} />
                <Button onClick={addAction}><Plus className="h-4 w-4" /></Button>
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          {((m as any).client_name || (m as any).client_email) && (
            <Card className="h-fit p-5">
              <h3 className="mb-3 text-sm font-medium uppercase tracking-wider text-muted-foreground">Client</h3>
              <div className="text-sm">
                {(m as any).client_name && <div className="font-medium">{(m as any).client_name}</div>}
                {(m as any).client_email && (
                  <a href={`mailto:${(m as any).client_email}`} className="text-primary hover:underline break-all">
                    {(m as any).client_email}
                  </a>
                )}
              </div>
            </Card>
          )}
          {((m as any).participant_user_ids ?? []).length > 0 && (
            <Card className="h-fit p-5">
              <h3 className="mb-3 text-sm font-medium uppercase tracking-wider text-muted-foreground">Internal team</h3>
              <ul className="space-y-1.5 text-sm">
                {((m as any).participant_user_ids as string[]).map((uid) => {
                  const p = (profiles.data ?? []).find((x) => x.id === uid);
                  return (
                    <li key={uid} className="truncate">
                      {p?.full_name || p?.email || uid}
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
          <Card className="h-fit p-5">
            <h3 className="mb-3 text-sm font-medium uppercase tracking-wider text-muted-foreground">Participants</h3>
            <div className="space-y-2">
              {(participants.data ?? []).map((p: any) => (
                <div key={p.id} className="flex items-center justify-between rounded-md border border-border p-2 text-sm">
                  <div>
                    <div className="font-medium">{p.profiles?.full_name || "—"}</div>
                    <div className="text-xs text-muted-foreground">{p.profiles?.email}</div>
                  </div>
                  {canManage && (
                    <Button size="icon" variant="ghost" onClick={() => removeParticipant(p.id)}>
                      <X className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
              {(participants.data ?? []).length === 0 && (
                <p className="text-sm text-muted-foreground">No participants yet.</p>
              )}
            </div>
            {canManage && (
              <div className="mt-4 flex gap-2">
                <Select value={addParticipant} onValueChange={setAddParticipant}>
                  <SelectTrigger><SelectValue placeholder="Add person" /></SelectTrigger>
                  <SelectContent>
                    {availableProfiles.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button onClick={addParticipantFn} disabled={!addParticipant}><Plus className="h-4 w-4" /></Button>
              </div>
            )}
          </Card>
        </div>
      </div>

      {canManage && (
        <MeetingFormDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          meeting={m}
          onSaved={() => qc.invalidateQueries({ queryKey: ["meeting", id] })}
        />
      )}
    </div>
  );
}
