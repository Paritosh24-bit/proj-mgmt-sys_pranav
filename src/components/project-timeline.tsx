import { useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import {
  CheckSquare,
  MessageSquare,
  CalendarClock,
  FolderKanban,
  FileText,
  Image as ImageIcon,
  Mic,
} from "lucide-react";

interface Props {
  projectId: string;
}

type Kind = "task" | "note" | "meeting" | "project" | "file-pdf" | "file-image" | "file-audio";
type Event = {
  id: string;
  at: string;
  kind: Kind;
  title: string;
  meta?: string;
};

export function ProjectTimeline({ projectId }: Props) {
  const qc = useQueryClient();

  useEffect(() => {
    const ch = supabase
      .channel(`timeline-${projectId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tasks", filter: `project_id=eq.${projectId}` },
        () => qc.invalidateQueries({ queryKey: ["project-timeline", projectId] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notes", filter: `project_id=eq.${projectId}` },
        () => qc.invalidateQueries({ queryKey: ["project-timeline", projectId] }),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "project_files", filter: `project_id=eq.${projectId}` },
        () => qc.invalidateQueries({ queryKey: ["project-timeline", projectId] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [projectId, qc]);

  const events = useQuery({
    queryKey: ["project-timeline", projectId],
    queryFn: async () => {
      const [tasks, notes, meetings, project, files] = await Promise.all([
        supabase
          .from("tasks")
          .select("id, name, created_at, status, updated_at")
          .eq("project_id", projectId)
          .order("updated_at", { ascending: false })
          .limit(15),
        supabase
          .from("notes")
          .select("id, content, note_type, created_at, author:author_id(full_name, email)")
          .eq("project_id", projectId)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("meetings")
          .select("id, title, scheduled_at, created_at")
          .eq("project_id", projectId)
          .order("created_at", { ascending: false })
          .limit(10),
        supabase.from("projects").select("name, created_at").eq("id", projectId).maybeSingle(),
        supabase
          .from("project_files")
          .select("id, file_name, content_type, created_at, profiles:project_files_uploaded_by_profiles_fkey(full_name)")
          .eq("project_id", projectId)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      const out: Event[] = [];
      (tasks.data ?? []).forEach((t: any) =>
        out.push({ id: `t-${t.id}`, at: t.updated_at, kind: "task", title: t.name, meta: t.status }),
      );
      (notes.data ?? []).forEach((n: any) =>
        out.push({
          id: `n-${n.id}`,
          at: n.created_at,
          kind: "note",
          title: n.content.slice(0, 140),
          meta: `${n.note_type} · ${n.author?.full_name ?? n.author?.email ?? ""}`,
        }),
      );
      (meetings.data ?? []).forEach((m: any) =>
        out.push({
          id: `m-${m.id}`,
          at: m.created_at,
          kind: "meeting",
          title: m.title,
          meta: new Date(m.scheduled_at).toLocaleString(),
        }),
      );
      (files.data ?? []).forEach((f: any) => {
        const ct = f.content_type ?? "";
        const kind: Kind = ct.startsWith("audio/")
          ? "file-audio"
          : ct.startsWith("image/")
          ? "file-image"
          : "file-pdf";
        const label = ct.startsWith("audio/")
          ? "Voice note"
          : ct.startsWith("image/")
          ? "Image"
          : "Document";
        out.push({
          id: `f-${f.id}`,
          at: f.created_at,
          kind,
          title: f.file_name,
          meta: `${label} · ${f.profiles?.full_name ?? ""}`,
        });
      });
      if (project.data) {
        out.push({
          id: "p",
          at: project.data.created_at,
          kind: "project",
          title: `Project created: ${project.data.name}`,
        });
      }
      out.sort((a, b) => +new Date(b.at) - +new Date(a.at));
      return out.slice(0, 40);
    },
  });

  const iconFor = (k: Kind) =>
    k === "task" ? <CheckSquare className="h-4 w-4" />
    : k === "note" ? <MessageSquare className="h-4 w-4" />
    : k === "meeting" ? <CalendarClock className="h-4 w-4" />
    : k === "file-pdf" ? <FileText className="h-4 w-4" />
    : k === "file-image" ? <ImageIcon className="h-4 w-4" />
    : k === "file-audio" ? <Mic className="h-4 w-4" />
    : <FolderKanban className="h-4 w-4" />;

  const list = events.data ?? [];

  if (list.length === 0) {
    return <Card className="p-6 text-sm text-muted-foreground">No activity yet.</Card>;
  }

  return (
    <ol className="relative space-y-4 border-l border-border pl-6">
      {list.map((e) => (
        <li key={e.id} className="relative">
          <span className="absolute -left-[33px] flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
            {iconFor(e.kind)}
          </span>
          <div className="text-xs text-muted-foreground">{new Date(e.at).toLocaleString()}</div>
          <div className="text-sm font-medium">{e.title}</div>
          {e.meta && <div className="text-xs text-muted-foreground">{e.meta}</div>}
        </li>
      ))}
    </ol>
  );
}
