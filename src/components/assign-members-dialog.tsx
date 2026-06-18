import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  currentMemberIds: string[];
  onSaved?: () => void;
}

export function AssignMembersDialog({ open, onOpenChange, projectId, currentMemberIds, onSaved }: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setSelected(new Set(currentMemberIds));
  }, [open, currentMemberIds]);

  const employees = useQuery({
    queryKey: ["employees-list"],
    queryFn: async () => {
      const { data } = await supabase
        .from("user_roles")
        .select("user_id, profiles:user_id(id, full_name, email)")
        .eq("role", "employee");
      return (data ?? []).map((r: any) => r.profiles).filter(Boolean) as { id: string; full_name: string; email: string }[];
    },
    enabled: open,
  });

  const toggle = (id: string) => {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  };

  const save = async () => {
    setBusy(true);
    const toAdd = [...selected].filter((id) => !currentMemberIds.includes(id));
    const toRemove = currentMemberIds.filter((id) => !selected.has(id));

    if (toAdd.length) {
      const { error } = await supabase
        .from("project_members")
        .insert(toAdd.map((user_id) => ({ project_id: projectId, user_id })));
      if (error) { setBusy(false); toast.error(error.message); return; }
    }
    if (toRemove.length) {
      const { error } = await supabase
        .from("project_members")
        .delete()
        .eq("project_id", projectId)
        .in("user_id", toRemove);
      if (error) { setBusy(false); toast.error(error.message); return; }
    }
    setBusy(false);
    toast.success("Team updated");
    onOpenChange(false);
    onSaved?.();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign team members</DialogTitle>
          <DialogDescription>Select employees to assign to this project.</DialogDescription>
        </DialogHeader>
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {(employees.data ?? []).map((e) => (
            <label
              key={e.id}
              className="flex cursor-pointer items-center gap-3 rounded-md border border-border p-3 hover:bg-secondary/40"
            >
              <Checkbox checked={selected.has(e.id)} onCheckedChange={() => toggle(e.id)} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{e.full_name || "—"}</div>
                <div className="truncate text-xs text-muted-foreground">{e.email}</div>
              </div>
            </label>
          ))}
          {(employees.data ?? []).length === 0 && (
            <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No employees yet. Promote a user to employee from the Team page.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
