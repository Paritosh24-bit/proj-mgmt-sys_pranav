import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Plus, Search } from "lucide-react";
import { ProjectFormDialog } from "@/components/project-form-dialog";
import { statusLabel, statusTone } from "@/lib/format";

export const Route = createFileRoute("/app/projects/")({
  component: ProjectsList,
});

function ProjectsList() {
  const { role } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");

  const { data = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("projects")
        .select("id, name, description, status, progress, start_date, end_date, client_name")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const filtered = data.filter((p) =>
    !q ? true : p.name.toLowerCase().includes(q.toLowerCase())
  );

  return (
    <div className="mx-auto max-w-6xl p-6 md:p-10">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.15em] text-muted-foreground">
            Projects
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">All projects</h1>
        </div>
        {role !== "client" && (
          <Button onClick={() => setOpen(true)}>
            <Plus className="mr-2 h-4 w-4" /> New project
          </Button>
        )}
      </div>

      <div className="mb-4 relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search projects…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="pl-9"
        />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        {filtered.map((p) => (
          <Link
            key={p.id}
            to="/app/projects/$id"
            params={{ id: p.id }}
            className="block rounded-lg border border-border bg-card p-5 transition-colors hover:bg-secondary/40"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-medium">{p.name}</h3>
                {p.description && (
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{p.description}</p>
                )}
              </div>
              <Badge variant="outline" className={statusTone(p.status)}>
                {statusLabel(p.status)}
              </Badge>
            </div>
            <div className="mt-4">
              <Progress value={p.progress} className="h-1.5" />
              <div className="mt-1 flex justify-between text-xs text-muted-foreground">
                <span>{p.client_name ?? "No client"}</span>
                <span>{p.progress}%</span>
              </div>
            </div>
          </Link>
        ))}
        {!isLoading && filtered.length === 0 && (
          <Card className="col-span-full p-8 text-center text-sm text-muted-foreground">
            {role === "employee" ? "No projects yet — create your first one." : "No projects to show."}
          </Card>
        )}
      </div>

      <ProjectFormDialog
        open={open}
        onOpenChange={setOpen}
        onSaved={() => qc.invalidateQueries({ queryKey: ["projects"] })}
      />
    </div>
  );
}
