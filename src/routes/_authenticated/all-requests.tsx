import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { RequestList } from "./requests.index";
import { Card, CardContent } from "@/components/ui/card";
import { Inbox } from "lucide-react";

export const Route = createFileRoute("/_authenticated/all-requests")({
  head: () => ({ meta: [{ title: "All Requests" }] }),
  component: AllRequests,
});

function AllRequests() {
  const { isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !isAdmin) navigate({ to: "/dashboard", replace: true });
  }, [isAdmin, loading, navigate]);

  const { data, isLoading } = useQuery({
    queryKey: ["all-requests"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("site_visit_requests")
        .select(
          "id,requester_id,requester_name,vehicle_name,start_date,end_date,total_km,total_cost,status,created_at",
        )
        .neq("status", "draft")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: isAdmin,
  });

  return (
    <div className="space-y-5">
      <div className="border-b pb-4">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Approval Requests</h1>
        <p className="text-sm text-muted-foreground">Review and approve site visit requests</p>
      </div>
      {isLoading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : (data ?? []).length === 0 ? (
        <Card>
          <CardContent className="py-14 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <Inbox className="h-6 w-6" />
            </div>
            <div className="font-semibold">No requests in the system yet</div>
          </CardContent>
        </Card>
      ) : (
        <RequestList rows={data!} />
      )}
    </div>
  );
}
