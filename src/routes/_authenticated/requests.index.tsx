import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/StatusBadge";
import { formatKES, formatDate } from "@/lib/format";
import { FilePlus, Inbox } from "lucide-react";

export const Route = createFileRoute("/_authenticated/requests/")({
  head: () => ({ meta: [{ title: "My Requests" }] }),
  component: MyRequests,
});

function MyRequests() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ["my-requests", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("site_visit_requests")
        .select(
          "id,requester_id,requester_name,vehicle_name,start_date,end_date,total_km,total_cost,status,created_at",
        )
        .eq("requester_id", user!.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Requests</h1>
          <p className="text-sm text-muted-foreground">Site visit requests you have submitted</p>
        </div>
        <Button asChild className="w-full sm:w-auto">
          <Link to="/requests/new">
            <FilePlus className="h-4 w-4 mr-2" /> New
          </Link>
        </Button>
      </div>

      {isLoading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : (data ?? []).length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Inbox className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
            <div className="font-medium">No requests yet</div>
            <div className="text-sm text-muted-foreground mb-4">
              Start by creating your first request.
            </div>
            <Button asChild>
              <Link to="/requests/new">Create request</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <RequestList rows={data!} />
      )}
    </div>
  );
}

export function RequestList({ rows }: { rows: any[] }) {
  return (
    <>
      {/* mobile cards */}
      <div className="grid gap-2 md:hidden">
        {rows.map((r) => (
          <Link key={r.id} to="/requests/$id" params={{ id: r.id }} className="block">
            <Card>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{r.requester_name}</div>
                    <div className="text-xs text-muted-foreground">{r.vehicle_name}</div>
                  </div>
                  <StatusBadge status={r.status} />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-muted-foreground">Visit period</div>
                    <div className="font-medium">
                      {formatDate(r.start_date)} to {formatDate(r.end_date)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-muted-foreground">Cost</div>
                    <div className="font-semibold">{formatKES(r.total_cost)}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>
      {/* desktop table */}
      <div className="hidden md:block">
        <Card>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground border-b">
                <tr>
                  <th className="p-3">Requester</th>
                  <th className="p-3">Vehicle</th>
                  <th className="p-3">Dates</th>
                  <th className="p-3">KM</th>
                  <th className="p-3">Total</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b hover:bg-muted/50 cursor-pointer">
                    <td colSpan={6} className="p-0">
                      <Link
                        to="/requests/$id"
                        params={{ id: r.id }}
                        className="grid grid-cols-6 w-full"
                      >
                        <span className="p-3 font-medium">{r.requester_name}</span>
                        <span className="p-3">{r.vehicle_name}</span>
                        <span className="p-3 text-muted-foreground">
                          {formatDate(r.start_date)} to {formatDate(r.end_date)}
                        </span>
                        <span className="p-3">{r.total_km}</span>
                        <span className="p-3 font-semibold">{formatKES(r.total_cost)}</span>
                        <span className="p-3">
                          <StatusBadge status={r.status} />
                        </span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
