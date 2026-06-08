import { Badge } from "@/components/ui/badge";

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    draft: "bg-muted text-muted-foreground border-border",
    pending: "bg-warning/15 text-warning border-warning/35",
    approved: "bg-accent/15 text-accent border-accent/35",
    rejected: "bg-destructive/10 text-destructive border-destructive/35",
  };
  return (
    <Badge
      variant="outline"
      className={`h-6 rounded-md px-2 text-[11px] font-bold uppercase tracking-wide ${map[status] ?? ""}`}
    >
      {status}
    </Badge>
  );
}
