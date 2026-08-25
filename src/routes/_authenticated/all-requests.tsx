import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/StatusBadge";
import { formatDate, formatKES } from "@/lib/format";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Eye, Inbox, Pencil, Trash2 } from "lucide-react";

export const Route = createFileRoute("/_authenticated/all-requests")({
  head: () => ({ meta: [{ title: "All Requests" }] }),
  component: AllRequests,
});

function AllRequests() {
  const { isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [requestToDelete, setRequestToDelete] = useState<ApprovalRequestRow | null>(null);
  const [deleting, setDeleting] = useState(false);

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

  const handleDelete = async () => {
    if (!requestToDelete) return;
    setDeleting(true);
    const { error } = await supabase
      .from("site_visit_requests")
      .delete()
      .eq("id", requestToDelete.id);
    setDeleting(false);
    setRequestToDelete(null);

    if (error) {
      toast.error(error.message);
      return;
    }

    toast.success("Request deleted");
    qc.invalidateQueries({ queryKey: ["all-requests"] });
    qc.invalidateQueries({ queryKey: ["my-requests"] });
    qc.invalidateQueries({ queryKey: ["dashboard"] });
    qc.invalidateQueries({ queryKey: ["reports"] });
    qc.invalidateQueries({ queryKey: ["vehicle-availability"] });
  };

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-md border bg-card shadow-sm shadow-slate-950/5">
        <div className="border-l-4 border-primary p-4 sm:p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Admin review
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Approval Requests</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Review, edit, delete, and approve site visit requests
          </p>
        </div>
      </div>
      {isLoading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : (data ?? []).length === 0 ? (
        <Card className="shadow-sm shadow-slate-950/5">
          <CardContent className="py-14 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-md bg-muted text-muted-foreground">
              <Inbox className="h-6 w-6" />
            </div>
            <div className="font-semibold">No requests in the system yet</div>
          </CardContent>
        </Card>
      ) : (
        <ApprovalRequestList rows={data!} onDelete={setRequestToDelete} />
      )}

      <AlertDialog
        open={!!requestToDelete}
        onOpenChange={(open) => {
          if (!open) setRequestToDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this site visit?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the request, its project details, and its team members.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting}>
              {deleting ? "Deleting..." : "Delete request"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

type ApprovalRequestRow = {
  id: string;
  requester_id: string;
  requester_name: string;
  vehicle_name: string;
  start_date: string;
  end_date: string;
  total_km: number;
  total_cost: number;
  status: string;
  created_at: string;
};

function ApprovalRequestList({
  rows,
  onDelete,
}: {
  rows: ApprovalRequestRow[];
  onDelete: (row: ApprovalRequestRow) => void;
}) {
  return (
    <>
      <div className="grid gap-3 md:hidden">
        {rows.map((r) => (
          <Card
            key={r.id}
            className="overflow-hidden shadow-sm shadow-slate-950/5 transition hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-md"
          >
            <CardContent className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{r.requester_name}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{r.vehicle_name}</div>
                </div>
                <StatusBadge status={r.status} />
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 rounded-md border bg-background p-3 text-xs">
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

              <div className="mt-4 grid grid-cols-3 gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link to="/requests/$id" params={{ id: r.id }}>
                    <Eye className="mr-1 h-4 w-4" />
                    View
                  </Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href={`/requests/${r.id}?edit=1`}>
                    <Pencil className="mr-1 h-4 w-4" />
                    Edit
                  </a>
                </Button>
                <Button type="button" variant="destructive" size="sm" onClick={() => onDelete(r)}>
                  <Trash2 className="mr-1 h-4 w-4" />
                  Delete
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="hidden md:block">
        <Card className="overflow-hidden shadow-sm shadow-slate-950/5">
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="p-3">Requester</th>
                  <th className="p-3">Vehicle</th>
                  <th className="p-3">Dates</th>
                  <th className="p-3">KM</th>
                  <th className="p-3">Total</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b transition hover:bg-primary/5">
                    <td className="p-3 font-medium">{r.requester_name}</td>
                    <td className="p-3">{r.vehicle_name}</td>
                    <td className="p-3 text-muted-foreground">
                      {formatDate(r.start_date)} to {formatDate(r.end_date)}
                    </td>
                    <td className="p-3">{r.total_km}</td>
                    <td className="p-3 font-semibold">{formatKES(r.total_cost)}</td>
                    <td className="p-3">
                      <StatusBadge status={r.status} />
                    </td>
                    <td className="p-3">
                      <div className="flex justify-end gap-2">
                        <Button asChild variant="outline" size="sm">
                          <Link to="/requests/$id" params={{ id: r.id }}>
                            <Eye className="mr-1 h-4 w-4" />
                            View
                          </Link>
                        </Button>
                        <Button asChild variant="outline" size="sm">
                          <a href={`/requests/${r.id}?edit=1`}>
                            <Pencil className="mr-1 h-4 w-4" />
                            Edit
                          </a>
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => onDelete(r)}
                        >
                          <Trash2 className="mr-1 h-4 w-4" />
                          Delete
                        </Button>
                      </div>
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
