import { useRef, useState, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth-context";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FileText, Trash2, Upload, Download, Image as ImageIcon, Mic } from "lucide-react";
import { toast } from "sonner";
import { VoiceRecorder } from "./voice-recorder";

type FileRow = {
  id: string;
  file_name: string;
  file_path: string;
  file_size: number | null;
  content_type: string | null;
  created_at: string;
  uploaded_by: string;
  profiles?: { full_name: string | null } | null;
};

export function ProjectFiles({ projectId }: { projectId: string }) {
  const { user, role } = useAuth();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const canUpload = role === "employee";

  const files = useQuery({
    queryKey: ["project-files", projectId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("project_files")
        .select(
          "id, file_name, file_path, file_size, content_type, created_at, uploaded_by, profiles:project_files_uploaded_by_profiles_fkey(full_name)",
        )
        .eq("project_id", projectId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as FileRow[];
    },
  });

  // Pre-sign URLs for inline previews (images/audio)
  useEffect(() => {
    const rows = files.data ?? [];
    const previewable = rows.filter(
      (f) => f.content_type && (f.content_type.startsWith("image/") || f.content_type.startsWith("audio/")),
    );
    if (previewable.length === 0) return;
    (async () => {
      const entries: [string, string][] = [];
      for (const f of previewable) {
        if (urls[f.id]) continue;
        const { data } = await supabase.storage
          .from("project-files")
          .createSignedUrl(f.file_path, 60 * 60);
        if (data?.signedUrl) entries.push([f.id, data.signedUrl]);
      }
      if (entries.length) setUrls((u) => ({ ...u, ...Object.fromEntries(entries) }));
    })();
  }, [files.data, urls]);

  useEffect(() => {
    const ch = supabase
      .channel(`pf-${projectId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "project_files", filter: `project_id=eq.${projectId}` },
        () => {
          qc.invalidateQueries({ queryKey: ["project-files", projectId] });
          qc.invalidateQueries({ queryKey: ["project-timeline", projectId] });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [projectId, qc]);

  const uploadFile = async (file: File) => {
    if (!user) return;
    if (file.size > 25 * 1024 * 1024) {
      toast.error("File too large (max 25MB)");
      return;
    }
    const path = `${projectId}/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const up = await supabase.storage.from("project-files").upload(path, file, {
      contentType: file.type || undefined,
      upsert: false,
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
      content_type: file.type || null,
    });
    if (ins.error) {
      await supabase.storage.from("project-files").remove([path]);
      toast.error(ins.error.message);
      return;
    }
    toast.success("Uploaded");
    qc.invalidateQueries({ queryKey: ["project-files", projectId] });
    qc.invalidateQueries({ queryKey: ["project-timeline", projectId] });
  };

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    await uploadFile(file);
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const open = async (path: string) => {
    const { data, error } = await supabase.storage
      .from("project-files")
      .createSignedUrl(path, 60 * 60);
    if (error || !data) {
      toast.error(error?.message ?? "Could not open");
      return;
    }
    window.open(data.signedUrl, "_blank");
  };

  const remove = async (f: { id: string; file_path: string }) => {
    if (!confirm("Delete this file?")) return;
    await supabase.storage.from("project-files").remove([f.file_path]);
    const { error } = await supabase.from("project_files").delete().eq("id", f.id);
    if (error) toast.error(error.message);
    else {
      toast.success("Deleted");
      qc.invalidateQueries({ queryKey: ["project-files", projectId] });
    }
  };

  const isImage = (ct?: string | null) => !!ct && ct.startsWith("image/");
  const isAudio = (ct?: string | null) => !!ct && ct.startsWith("audio/");

  return (
    <div className="space-y-3">
      {canUpload && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-border bg-secondary/30 p-4">
          <div className="text-sm text-muted-foreground">
            Upload PDFs, images, audio, or record a voice note — all shown to admin, team, and on the public client link.
          </div>
          <div className="flex items-center gap-2">
            <VoiceRecorder onRecorded={uploadFile} disabled={uploading} />
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,.pdf,.doc,.docx,.xlsx,image/*,audio/*"
              className="hidden"
              onChange={onPick}
            />
            <Button size="sm" disabled={uploading} onClick={() => fileRef.current?.click()}>
              <Upload className="mr-2 h-4 w-4" />
              {uploading ? "Uploading…" : "Upload"}
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-2 md:grid-cols-2">
        {(files.data ?? []).map((f) => {
          const Icon = isImage(f.content_type) ? ImageIcon : isAudio(f.content_type) ? Mic : FileText;
          const tone = isImage(f.content_type)
            ? "bg-brand-3/15 text-brand-3"
            : isAudio(f.content_type)
            ? "bg-brand-5/15 text-brand-5"
            : "bg-brand-1/15 text-brand-1";
          return (
            <Card key={f.id} className="p-3 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <button onClick={() => open(f.file_path)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                  <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${tone}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{f.file_name}</div>
                    <div className="text-xs text-muted-foreground">
                      {f.profiles?.full_name ?? "—"} · {new Date(f.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" onClick={() => open(f.file_path)}>
                    <Download className="h-4 w-4" />
                  </Button>
                  {(role === "admin" || f.uploaded_by === user?.id) && (
                    <Button variant="ghost" size="icon" onClick={() => remove(f)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
              {isAudio(f.content_type) && urls[f.id] && (
                <audio controls src={urls[f.id]} className="w-full" />
              )}
              {isImage(f.content_type) && urls[f.id] && (
                <img
                  src={urls[f.id]}
                  alt={f.file_name}
                  className="max-h-56 w-full rounded-md border border-border object-cover"
                />
              )}
            </Card>
          );
        })}
        {(files.data ?? []).length === 0 && (
          <Card className="p-5 text-sm text-muted-foreground md:col-span-2">
            No files uploaded yet.
          </Card>
        )}
      </div>
    </div>
  );
}
