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
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Approval Requests</h1>
        <p className="text-sm text-muted-foreground">Review and approve site visit requests</p>
      </div>
      {isLoading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : (data ?? []).length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Inbox className="h-10 w-10 mx-auto text-muted-foreground mb-2" />
            <div className="font-medium">No requests in the system yet</div>
          </CardContent>
        </Card>
      ) : (
        <RequestList rows={data!} />
      )}
    </div>
  );
}
