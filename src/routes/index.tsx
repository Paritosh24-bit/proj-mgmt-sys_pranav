import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Brand } from "@/components/brand";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Sync AI Consultancy — Project Tracker" },
      { name: "description", content: "Project tracker for Sync AI Consultancy admins, employees, and clients." },
    ],
  }),
  component: Landing,
});

function Landing() {
  const { session, loading } = useAuth();
  if (loading) return null;
  if (session) return <Navigate to="/app" />;

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <Brand />
        <Link to="/auth">
          <Button variant="ghost" size="sm">Sign in</Button>
        </Link>
      </header>

      <main className="mx-auto max-w-3xl px-6 pb-24 pt-20 text-center">
        <p className="text-sm font-medium uppercase tracking-[0.18em] text-muted-foreground">
          Project tracker · v1
        </p>
        <h1 className="mt-6 text-5xl font-semibold leading-[1.05] tracking-tight md:text-6xl">
          A calm, structured workspace
          <br />
          <span className="text-accent">for projects that ship.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-base text-muted-foreground md:text-lg">
          One place for admins, employees, and clients to plan work, assign tasks, and follow
          progress — without the noise.
        </p>
        <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
          <Link to="/auth">
            <Button size="lg">Get started</Button>
          </Link>
          <Link to="/auth">
            <Button size="lg" variant="outline">I have an account</Button>
          </Link>
        </div>

        <div className="mt-20 grid gap-6 text-left md:grid-cols-3">
          {[
            { t: "Admin", d: "Create projects, manage your team, assign work." },
            { t: "Employees", d: "See your tasks, track progress, update status." },
            { t: "Clients", d: "Follow projects in real time without the chaos." },
          ].map((c) => (
            <div key={c.t} className="rounded-lg border border-border bg-card p-5">
              <div className="text-sm font-medium text-accent">{c.t}</div>
              <p className="mt-2 text-sm text-muted-foreground">{c.d}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
