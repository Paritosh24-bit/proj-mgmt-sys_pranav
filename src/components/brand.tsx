import logo from "@/assets/sync-ai-logo.jpg.asset.json";

export function Brand({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  const imgH =
    size === "lg" ? "h-14" : size === "sm" ? "h-8" : "h-10";
  const wrap = size === "lg" ? "p-2" : size === "sm" ? "p-1" : "p-1.5";

  return (
    <div className="flex items-center">
      <div
        className={`relative ${wrap} rounded-2xl bg-white ring-1 ring-border/60 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.15)]`}
      >
        <img
          src={logo.url}
          alt="Sync AI Consultancy Pvt. Ltd."
          className={`relative ${imgH} w-auto rounded-xl object-contain`}
        />
      </div>
    </div>
  );
}
