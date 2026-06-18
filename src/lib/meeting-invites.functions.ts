import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

interface InvitePayload {
  meetingId: string;
  title: string;
  scheduledAt: string;
  durationMinutes: number;
  meetLink: string | null;
  projectName: string;
  emails: string[];
}

export const sendMeetingInvites = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: InvitePayload) => data)
  .handler(async ({ data }) => {
    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
      // No email provider configured — return gracefully.
      return { sent: 0, skipped: data.emails.length, reason: "no_provider" as const };
    }

    const when = new Date(data.scheduledAt);
    const dateStr = when.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
    const timeStr = when.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZoneName: "short" });
    const linkBtn = data.meetLink
      ? `<p style="margin:24px 0"><a href="${data.meetLink}" style="background:#0f172a;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:600">Join Meeting</a></p><p style="font-size:13px;color:#475569">Or open: <a href="${data.meetLink}">${data.meetLink}</a></p>`
      : "";
    const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;background:#f8fafc;padding:24px;color:#0f172a">
      <div style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:28px;border:1px solid #e2e8f0">
        <p style="font-size:13px;text-transform:uppercase;letter-spacing:.08em;color:#64748b;margin:0 0 8px">Meeting Invitation</p>
        <h1 style="font-size:22px;margin:0 0 16px">${escapeHtml(data.title)}</h1>
        <p style="margin:4px 0"><b>Project:</b> ${escapeHtml(data.projectName || "—")}</p>
        <p style="margin:4px 0"><b>Date:</b> ${dateStr}</p>
        <p style="margin:4px 0"><b>Time:</b> ${timeStr} (${data.durationMinutes} min)</p>
        ${linkBtn}
      </div></body></html>`;

    let sent = 0;
    for (const to of data.emails) {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${resendKey}` },
        body: JSON.stringify({
          from: process.env.MEETING_INVITE_FROM ?? "onboarding@resend.dev",
          to: [to],
          subject: `Meeting: ${data.title}`,
          html,
        }),
      });
      if (r.ok) sent++;
    }
    return { sent, skipped: data.emails.length - sent };
  });

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);
}
