import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { VoiceRecorder } from "./voice-recorder";

interface Props {
  projectId: string;
}

const NOTE_TYPES = [
  { value: "employee", label: "User note" },
  { value: "client", label: "Client feedback" },
  { value: "admin", label: "Admin review" },
] as const;

const toneFor = (t: string) =>
  t === "admin"
    ? "border-destructive/40 text-destructive"
    : t === "client"
    ? "border-accent/40 text-accent"
    : "border-info/40 text-info";

export function NotesPanel({ projectId }: Props) {
  const { role, user } = useAuth();
  const qc = useQueryClient();
  const [content, setContent] = useState("");
  const [type, setType] = useState<string>(
    role === "admin" ? "admin" : role === "client" ? "client" : "employee",
  );
  const [busy, setBusy] = useState(false);

  const allowed: string[] =
    role === "admin"
      ? ["admin", "employee", "client"]
      : role === "employee"
      ? ["employee"]
      : role === "client"
      ? ["client"]
      : [];

  const notes = useQuery({
    queryKey: ["project-notes", projectId],
    queryFn: async () => {
      const { data } = await supabase
        .from("notes")
        .select("*, author:author_id(full_name, email)")
        .eq("project_id", projectId)
        .order("created_at", { ascending: false });
      return data ?? [];
    },
  });

  useEffect(() => {
    const ch = supabase
      .channel(`notes-${projectId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notes", filter: `project_id=eq.${projectId}` },
        () => {
          qc.invalidateQueries({ queryKey: ["project-notes", projectId] });
          qc.invalidateQueries({ queryKey: ["project-timeline", projectId] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [projectId, qc]);

  const submit = async () => {
    if (!content.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("notes").insert({
      project_id: projectId,
      author_id: user!.id,
      note_type: type as any,
      content: content.trim(),
    });
    setBusy(false);
    if (error) return toast.error(error.message);
    setContent("");
    qc.invalidateQueries({ queryKey: ["project-notes", projectId] });
    qc.invalidateQueries({ queryKey: ["project-timeline", projectId] });
  };

  const remove = async (id: string) => {
    await supabase.from("notes").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["project-notes", projectId] });
    qc.invalidateQueries({ queryKey: ["project-timeline", projectId] });
  };

  const handleVoice = async (file: File): Promise<void> => {
    if (!user) return;
    const path = `${projectId}/${Date.now()}_${file.name}`;
    const up = await supabase.storage.from("project-files").upload(path, file, {
      contentType: file.type,
    });
    if (up.error) {
      toast.error(up.error.message);
      return;
    }
    const ins = await supabase.from("project_files").insert({
      project_id: projectId,
      uploaded_by: user.id,
      file_name: file.name,
      file_path: path,
      file_size: file.size,
      content_type: file.type,
    });
    if (ins.error) {
      await supabase.storage.from("project-files").remove([path]);
      toast.error(ins.error.message);
      return;
    }
    toast.success("Voice note added");
    qc.invalidateQueries({ queryKey: ["project-files", projectId] });
    qc.invalidateQueries({ queryKey: ["project-timeline", projectId] });
  };

  return (
    <div className="space-y-3">
      {allowed.length > 0 && (
        <Card className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Select value={type} onValueChange={setType}>
              <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                {NOTE_TYPES.filter((t) => allowed.includes(t.value)).map((t) => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            {(role === "admin" || role === "employee") && (
              <VoiceRecorder onRecorded={handleVoice} />
            )}
          </div>
          <Textarea
            placeholder="Write a note…"
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={4000}
          />
          <div className="flex justify-end">
            <Button size="sm" onClick={submit} disabled={busy || !content.trim()}>
              {busy ? "Posting…" : "Post note"}
            </Button>
          </div>
        </Card>
      )}

      {(notes.data ?? []).map((n: any) => (
        <Card key={n.id} className="p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                <Badge variant="outline" className={toneFor(n.note_type)}>
                  {NOTE_TYPES.find((t) => t.value === n.note_type)?.label ?? n.note_type}
                </Badge>
                <span className="font-medium text-foreground">{n.author?.full_name || n.author?.email}</span>
                <span>· {new Date(n.created_at).toLocaleString()}</span>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm">{n.content}</p>
            </div>
            {(role === "admin" || n.author_id === user?.id) && (
              <Button size="icon" variant="ghost" onClick={() => remove(n.id)}>
                <Trash2 className="h-4 w-4" />
              </Button>
            )}
          </div>
        </Card>
      ))}
      {(notes.data ?? []).length === 0 && (
        <Card className="p-6 text-sm text-muted-foreground">No notes yet.</Card>
      )}
    </div>
  );
}
