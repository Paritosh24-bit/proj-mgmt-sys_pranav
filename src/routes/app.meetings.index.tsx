import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Plus, Search, CalendarClock } from "lucide-react";
import { MeetingFormDialog } from "@/components/meeting-form-dialog";

export const Route = createFileRoute("/app/meetings/")({
  component: MeetingsList,
});

function MeetingsList() {
  const { role } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const canCreate = role === "admin" || role === "employee";

  const meetings = useQuery({
    queryKey: ["meetings"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("meetings")
        .select("id, title, scheduled_at, duration_minutes, project_id, projects:project_id(name)")
        .order("scheduled_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const now = Date.now();
  const filtered = (meetings.data ?? []).filter((m: any) =>
    !q || m.title.toLowerCase().includes(q.toLowerCase()) || m.projects?.name?.toLowerCase().includes(q.toLowerCase())
  );
  const upcoming = filtered.filter((m: any) => new Date(m.scheduled_at).getTime() >= now);
  const past = filtered.filter((m: any) => new Date(m.scheduled_at).getTime() < now);

  return (
    <div className="mx-auto max-w-6xl p-6 md:p-10">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">Meetings</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">All meetings</h1>
        </div>
        {canCreate && (
          <Button onClick={() => setOpen(true)}><Plus className="mr-2 h-4 w-4" /> New meeting</Button>
        )}
      </div>

      <div className="mb-6 relative max-w-sm">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search meetings or projects" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <Section title="Upcoming" items={upcoming} empty="No upcoming meetings." />
      <div className="mt-10">
        <Section title="History" items={past} empty="No past meetings." />
      </div>

      {canCreate && (
        <MeetingFormDialog
          open={open}
          onOpenChange={setOpen}
          onSaved={() => qc.invalidateQueries({ queryKey: ["meetings"] })}
        />
      )}
    </div>
  );
}

function Section({ title, items, empty }: { title: string; items: any[]; empty: string }) {
  return (
    <section>
      <h2 className="mb-3 text-sm font-medium uppercase tracking-wider text-muted-foreground">{title}</h2>
      <div className="space-y-2">
        {items.map((m) => (
          <Link
            key={m.id}
            to="/app/meetings/$id"
            params={{ id: m.id }}
            className="block rounded-lg border border-border bg-card p-4 transition-colors hover:bg-secondary/40"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-muted-foreground" />
                  <div className="truncate font-medium">{m.title}</div>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <Badge variant="outline">{m.projects?.name ?? "—"}</Badge>
                  <span>{new Date(m.scheduled_at).toLocaleString()}</span>
                  <span>· {m.duration_minutes} min</span>
                </div>
              </div>
            </div>
          </Link>
        ))}
        {items.length === 0 && <Card className="p-6 text-sm text-muted-foreground">{empty}</Card>}
      </div>
    </section>
  );
}
