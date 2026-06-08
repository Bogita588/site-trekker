import logoUrl from "../../assets/pleng-logo.png";
import { cn } from "@/lib/utils";

export function PlengLogo({ className }: { className?: string }) {
  return (
    <img
      src={logoUrl}
      alt="Pleng Limited"
      className={cn("block h-full w-full object-contain", className)}
    />
  );
}
