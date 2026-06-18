import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";

const tokenSchema = z.object({ token: z.string().min(8).max(128) });

export const getPublicProject = createServerFn({ method: "GET" })
  .inputValidator((input: unknown) => tokenSchema.parse(input))
  .handler(async ({ data }) => {
    const supabasePublic = createClient<Database>(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: {
          storage: undefined,
          persistSession: false,
          autoRefreshToken: false,
        },
      },
    );

    const { data: project, error } = await supabasePublic
      .from("projects")
      .select(
        "id, name, description, status, progress, start_date, end_date, client_name, duration_weeks, weekly_plans, created_at",
      )
      .eq("public_token", data.token)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!project) return null;

    const [tasks, dailyUpdates, weeklyUpdates, files, notes, meetings] = await Promise.all([
      supabasePublic
        .from("tasks")
        .select("id, name, description, status, priority, progress, due_date, created_at")
        .eq("project_id", project.id)
        .order("created_at", { ascending: false }),
      supabasePublic
        .from("daily_updates")
        .select(
          "id, update_date, description, hours_worked, status, completion_percentage, user_id",
        )
        .eq("project_id", project.id)
        .order("update_date", { ascending: false })
        .limit(50),
      supabasePublic
        .from("weekly_updates")
        .select(
          "id, week_start_date, summary, accomplishments, next_week_plan, pending_work, user_id",
        )
        .eq("project_id", project.id)
        .order("week_start_date", { ascending: false })
        .limit(20),
      supabasePublic
        .from("project_files")
        .select(
          "id, file_name, file_path, file_size, content_type, created_at, uploaded_by",
        )
        .eq("project_id", project.id)
        .order("created_at", { ascending: false }),
      supabasePublic
        .from("notes")
        .select("id, content, note_type, created_at, author_id")
        .eq("project_id", project.id)
        .order("created_at", { ascending: false })
        .limit(50),
      supabasePublic
        .from("meetings")
        .select("id, title, agenda, scheduled_at, duration_minutes, meet_link, created_at")
        .eq("project_id", project.id)
        .order("scheduled_at", { ascending: false })
        .limit(50),
    ]);

    // Sign URLs for files (private bucket)
    const signedFiles = await Promise.all(
      (files.data ?? []).map(async (f) => {
        const { data: signed } = await supabasePublic.storage
          .from("project-files")
          .createSignedUrl(f.file_path, 60 * 60); // 1 hour
        return { ...f, url: signed?.signedUrl ?? null };
      }),
    );

    return {
      project,
      tasks: tasks.data ?? [],
      dailyUpdates: dailyUpdates.data ?? [],
      weeklyUpdates: weeklyUpdates.data ?? [],
      files: signedFiles,
      notes: notes.data ?? [],
      meetings: meetings.data ?? [],
    };
  });
