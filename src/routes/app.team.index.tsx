import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";

export const Route = createFileRoute("/app/team/")({
  component: TeamPage,
});

const ROLE_TONES: Record<string, string> = {
  admin: "border-accent/40 text-accent",
  employee: "border-info/40 text-info",
  client: "border-muted-foreground/30 text-muted-foreground",
};

function TeamPage() {
  const { role, user, loading } = useAuth();
  const qc = useQueryClient();

  const { data = [], isLoading } = useQuery({
    queryKey: ["team"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("id, role, user_id, created_at, profiles:user_id(id, full_name, email)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: role === "admin",
  });

  if (loading) return null;
  if (role !== "admin") return <Navigate to="/app" />;

  const changeRole = async (rowId: string, userId: string, oldRole: string, newRole: string) => {
    if (newRole === oldRole) return;
    if (userId === user?.id && oldRole === "admin") {
      toast.error("You can't change your own admin role here.");
      return;
    }
    // Delete old, insert new
    const { error: delErr } = await supabase.from("user_roles").delete().eq("id", rowId);
    if (delErr) return toast.error(delErr.message);
    const { error: insErr } = await supabase
      .from("user_roles")
      .insert({ user_id: userId, role: newRole as any });
    if (insErr) return toast.error(insErr.message);
    toast.success("Role updated");
    qc.invalidateQueries({ queryKey: ["team"] });
  };

  return (
    <div className="mx-auto max-w-5xl p-6 md:p-10">
      <div className="mb-6">
        <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
          Team
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight">People & roles</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Anyone who signs up appears here as a client. Promote them to employee to assign them to
          projects, or to admin to give full access.
        </p>
      </div>

      <Card className="overflow-hidden">
        <div className="divide-y divide-border">
          {data.map((row: any) => (
            <div key={row.id} className="flex items-center gap-4 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{row.profiles?.full_name || "—"}</div>
                <div className="truncate text-xs text-muted-foreground">{row.profiles?.email}</div>
              </div>
              <Badge variant="outline" className={ROLE_TONES[row.role] ?? ""}>
                {row.role}
              </Badge>
              <Select
                value={row.role}
                onValueChange={(v) => changeRole(row.id, row.user_id, row.role, v)}
              >
                <SelectTrigger className="h-8 w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="employee">Employee</SelectItem>
                  <SelectItem value="client">Client</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ))}
          {!isLoading && data.length === 0 && (
            <div className="p-8 text-center text-sm text-muted-foreground">No team members yet.</div>
          )}
        </div>
      </Card>
    </div>
  );
}
