import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { toast } from "sonner";
import {
  Mail,
  MessageCircle,
  Pencil,
  Trash2,
  UserPlus,
  Users as UsersIcon,
  ShieldCheck,
} from "lucide-react";
import { deleteUser, inviteUser, listUsers, updateUser } from "@/lib/api/users.functions";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export const Route = createFileRoute("/_authenticated/users")({
  head: () => ({ meta: [{ title: "Users" }] }),
  component: UsersPage,
});

type Row = Awaited<ReturnType<typeof listUsers>>[number];
type SiteVisitPerson = Tables<"site_visit_people">;
type SiteVisitPersonRole = "member" | "driver";
type PersonnelFormValues = {
  full_name: string;
  role: SiteVisitPersonRole;
  department: string | null;
};

function UsersPage() {
  const { isAdmin, loading, user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const list = useServerFn(listUsers);
  const invite = useServerFn(inviteUser);
  const update = useServerFn(updateUser);
  const del = useServerFn(deleteUser);

  useEffect(() => {
    if (!loading && !isAdmin) navigate({ to: "/dashboard", replace: true });
  }, [isAdmin, loading, navigate]);

  const {
    data: users,
    error: usersError,
    isError: usersIsError,
    isLoading,
  } = useQuery({
    queryKey: ["admin-users"],
    queryFn: () => list(),
    enabled: isAdmin,
  });
  const {
    data: siteVisitPeople,
    error: siteVisitPeopleError,
    isError: siteVisitPeopleIsError,
    isLoading: siteVisitPeopleLoading,
  } = useQuery({
    queryKey: ["site-visit-people"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("site_visit_people")
        .select("*")
        .order("is_active", { ascending: false })
        .order("role", { ascending: true })
        .order("full_name", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    enabled: isAdmin,
  });

  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [personDialogOpen, setPersonDialogOpen] = useState(false);
  const [editingPerson, setEditingPerson] = useState<SiteVisitPerson | null>(null);

  const inviteMut = useMutation({
    mutationFn: (vars: {
      email: string;
      full_name: string;
      role: "admin" | "requester";
      whatsapp_number: string | null;
    }) => invite({ data: vars }),
    onSuccess: () => {
      toast.success("Invitation sent");
      setInviteOpen(false);
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (e: Error) => toast.error(getUserAdminErrorMessage(e)),
  });

  const updateMut = useMutation({
    mutationFn: (vars: {
      user_id: string;
      full_name?: string;
      role?: "admin" | "requester";
      whatsapp_number?: string | null;
    }) => update({ data: vars }),
    onSuccess: () => {
      toast.success("User updated");
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (e: Error) => toast.error(getUserAdminErrorMessage(e)),
  });

  const deleteMut = useMutation({
    mutationFn: (user_id: string) => del({ data: { user_id } }),
    onSuccess: () => {
      toast.success("User deleted");
      setDeleting(null);
      qc.invalidateQueries({ queryKey: ["admin-users"] });
    },
    onError: (e: Error) => toast.error(getUserAdminErrorMessage(e)),
  });

  const createPersonMut = useMutation({
    mutationFn: async (vars: PersonnelFormValues) => {
      const { error } = await supabase.from("site_visit_people").insert({
        full_name: vars.full_name,
        role: vars.role,
        department: vars.department,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Site visit person added");
      setPersonDialogOpen(false);
      qc.invalidateQueries({ queryKey: ["site-visit-people"] });
      qc.invalidateQueries({ queryKey: ["member-availability"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const updatePersonMut = useMutation({
    mutationFn: async (vars: PersonnelFormValues & { id: string }) => {
      const { error } = await supabase
        .from("site_visit_people")
        .update({
          full_name: vars.full_name,
          role: vars.role,
          department: vars.department,
        })
        .eq("id", vars.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Site visit person updated");
      setEditingPerson(null);
      setPersonDialogOpen(false);
      qc.invalidateQueries({ queryKey: ["site-visit-people"] });
      qc.invalidateQueries({ queryKey: ["member-availability"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const togglePersonMut = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase.from("site_visit_people").update({ is_active }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Site visit person status updated");
      qc.invalidateQueries({ queryKey: ["site-visit-people"] });
      qc.invalidateQueries({ queryKey: ["member-availability"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="max-w-6xl space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-primary">
            Admin workspace
          </p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Users</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Invite, edit roles, and remove accounts.
          </p>
        </div>
        <Button onClick={() => setInviteOpen(true)}>
          <UserPlus className="mr-2 h-4 w-4" /> Invite user
        </Button>
      </div>

      <Card>
        <CardHeader className="border-b bg-muted/20">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <UsersIcon className="h-5 w-5" />
            </div>
            <div>
              <CardTitle>All users</CardTitle>
              <CardDescription>
                {users ? `${users.length} account${users.length === 1 ? "" : "s"}` : "Loading…"}
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 text-sm text-muted-foreground">Loading users…</div>
          ) : usersIsError ? (
            <div className="space-y-2 p-6">
              <div className="text-sm font-semibold text-destructive">Could not load users</div>
              <p className="text-sm text-muted-foreground">
                {getUserAdminErrorMessage(usersError)}
              </p>
            </div>
          ) : !users || users.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">No users yet.</div>
          ) : (
            <div className="divide-y">
              {users.map((u) => {
                const isSelf = u.id === user?.id;
                const pending = !u.email_confirmed_at;
                return (
                  <div key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
                    <div className="flex-1 min-w-[200px]">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{u.full_name || u.email || "—"}</span>
                        {isSelf && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                            You
                          </span>
                        )}
                        {pending && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                            Pending
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                      {u.role === "admin" && u.whatsapp_number && (
                        <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                          <MessageCircle className="h-3 w-3" />+{u.whatsapp_number}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          u.role === "admin"
                            ? "inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-1 text-xs font-semibold text-primary"
                            : "inline-flex items-center gap-1 rounded-md bg-muted px-2 py-1 text-xs font-semibold text-muted-foreground"
                        }
                      >
                        {u.role === "admin" && <ShieldCheck className="h-3 w-3" />}
                        {u.role}
                      </span>
                      <Button variant="outline" size="sm" onClick={() => setEditing(u)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setDeleting(u)}
                        disabled={isSelf}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="border-b bg-muted/20">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-accent/10 text-accent">
                <UsersIcon className="h-5 w-5" />
              </div>
              <div>
                <CardTitle>Site visit personnel</CardTitle>
                <CardDescription>
                  Saved drivers and members who do not need login accounts.
                </CardDescription>
              </div>
            </div>
            <Button
              variant="outline"
              onClick={() => {
                setEditingPerson(null);
                setPersonDialogOpen(true);
              }}
            >
              <UserPlus className="mr-2 h-4 w-4" /> Add person
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {siteVisitPeopleLoading ? (
            <div className="p-6 text-sm text-muted-foreground">Loading site visit personnel…</div>
          ) : siteVisitPeopleIsError ? (
            <div className="space-y-2 p-6">
              <div className="text-sm font-semibold text-destructive">
                Could not load site visit personnel
              </div>
              <p className="text-sm text-muted-foreground">
                {siteVisitPeopleError instanceof Error
                  ? siteVisitPeopleError.message
                  : "Apply the latest database migration, then reload."}
              </p>
            </div>
          ) : !siteVisitPeople || siteVisitPeople.length === 0 ? (
            <div className="p-6 text-sm text-muted-foreground">
              No saved drivers or manual members yet.
            </div>
          ) : (
            <div className="divide-y">
              {siteVisitPeople.map((person) => (
                <div
                  key={person.id}
                  className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6"
                >
                  <div className="min-w-[200px] flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{person.full_name}</span>
                      <Badge
                        variant="outline"
                        className={
                          person.role === "driver"
                            ? "border-accent/30 bg-accent/10 text-accent"
                            : "border-primary/30 bg-primary/10 text-primary"
                        }
                      >
                        {formatPersonnelRole(person.role)}
                      </Badge>
                      <Badge variant={person.is_active ? "secondary" : "outline"}>
                        {person.is_active ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {person.department || "No department"}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingPerson(person);
                        setPersonDialogOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        togglePersonMut.mutate({
                          id: person.id,
                          is_active: !person.is_active,
                        })
                      }
                      disabled={togglePersonMut.isPending}
                    >
                      {person.is_active ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <InviteDialog
        open={inviteOpen}
        onOpenChange={setInviteOpen}
        onSubmit={(v) => inviteMut.mutate(v)}
        submitting={inviteMut.isPending}
      />
      <EditDialog
        user={editing}
        onOpenChange={(o) => !o && setEditing(null)}
        onSubmit={(v) => updateMut.mutate(v)}
        submitting={updateMut.isPending}
        selfId={user?.id}
      />
      <PersonnelDialog
        open={personDialogOpen}
        person={editingPerson}
        onOpenChange={(open) => {
          setPersonDialogOpen(open);
          if (!open) setEditingPerson(null);
        }}
        onSubmit={(values) => {
          if (editingPerson) {
            updatePersonMut.mutate({ ...values, id: editingPerson.id });
            return;
          }
          createPersonMut.mutate(values);
        }}
        submitting={createPersonMut.isPending || updatePersonMut.isPending}
      />
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this user?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes {deleting?.email}. Their requests will be detached or
              cascaded per database rules.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                if (deleting) deleteMut.mutate(deleting.id);
              }}
              disabled={deleteMut.isPending}
            >
              {deleteMut.isPending ? "Deleting…" : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function getUserAdminErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("SUPABASE_SERVICE_ROLE_KEY")) {
    return "User administration is not configured on this deployment. Add SUPABASE_SERVICE_ROLE_KEY to the production environment variables, then redeploy.";
  }
  return message || "User administration failed. Please try again.";
}

function formatPersonnelRole(role: string) {
  if (role === "driver") return "Driver";
  return "Member";
}

function PersonnelDialog({
  open,
  person,
  onOpenChange,
  onSubmit,
  submitting,
}: {
  open: boolean;
  person: SiteVisitPerson | null;
  onOpenChange: (o: boolean) => void;
  onSubmit: (v: PersonnelFormValues) => void;
  submitting: boolean;
}) {
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<SiteVisitPersonRole>("driver");
  const [department, setDepartment] = useState("");

  useEffect(() => {
    if (!open) return;
    setFullName(person?.full_name ?? "");
    setRole(person?.role === "member" ? "member" : "driver");
    setDepartment(person?.department ?? "");
  }, [open, person]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{person ? "Edit site visit person" : "Add site visit person"}</DialogTitle>
          <DialogDescription>
            Add drivers or other operational people without inviting them to log in.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!fullName.trim()) return;
            onSubmit({
              full_name: fullName.trim(),
              role,
              department: department.trim() || null,
            });
          }}
          className="space-y-3"
        >
          <div className="space-y-1.5">
            <Label>Full name</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label>Type</Label>
            <Select value={role} onValueChange={(value) => setRole(value as SiteVisitPersonRole)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="driver">Driver</SelectItem>
                <SelectItem value="member">Member</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>Department (optional)</Label>
            <Input value={department} onChange={(e) => setDepartment(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving…" : person ? "Save changes" : "Add person"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function InviteDialog({
  open,
  onOpenChange,
  onSubmit,
  submitting,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSubmit: (v: {
    email: string;
    full_name: string;
    role: "admin" | "requester";
    whatsapp_number: string | null;
  }) => void;
  submitting: boolean;
}) {
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"admin" | "requester">("requester");
  const [whatsappNumber, setWhatsappNumber] = useState("");

  useEffect(() => {
    if (open) {
      setEmail("");
      setFullName("");
      setRole("requester");
      setWhatsappNumber("");
    }
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite a user</DialogTitle>
          <DialogDescription>
            They'll receive an email to set their password and join.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!fullName.trim() || !email.trim()) return;
            onSubmit({
              email: email.trim(),
              full_name: fullName.trim(),
              role,
              whatsapp_number: role === "admin" ? whatsappNumber.trim() : null,
            });
          }}
          className="space-y-3"
        >
          <div className="space-y-1.5">
            <Label>Full name</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select value={role} onValueChange={(v) => setRole(v as "admin" | "requester")}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="requester">Normal user</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {role === "admin" && (
            <div className="space-y-1.5">
              <Label>Admin WhatsApp number</Label>
              <Input
                type="tel"
                inputMode="tel"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="+254712345678"
                required
              />
            </div>
          )}
          <DialogFooter>
            <Button type="submit" disabled={submitting}>
              <Mail className="mr-2 h-4 w-4" />
              {submitting ? "Sending…" : "Send invitation"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditDialog({
  user,
  onOpenChange,
  onSubmit,
  submitting,
  selfId,
}: {
  user: Row | null;
  onOpenChange: (o: boolean) => void;
  onSubmit: (v: {
    user_id: string;
    full_name?: string;
    role?: "admin" | "requester";
    whatsapp_number?: string | null;
  }) => void;
  submitting: boolean;
  selfId?: string;
}) {
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"admin" | "requester">("requester");
  const [whatsappNumber, setWhatsappNumber] = useState("");

  useEffect(() => {
    if (user) {
      setFullName(user.full_name ?? "");
      setRole(user.role);
      setWhatsappNumber(user.whatsapp_number ? `+${user.whatsapp_number}` : "");
    }
  }, [user]);

  const isSelf = user?.id === selfId;

  return (
    <Dialog open={!!user} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit user</DialogTitle>
          <DialogDescription>{user?.email}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!user) return;
            onSubmit({
              user_id: user.id,
              full_name: fullName.trim(),
              role,
              whatsapp_number: role === "admin" ? whatsappNumber.trim() : null,
            });
          }}
          className="space-y-3"
        >
          <div className="space-y-1.5">
            <Label>Full name</Label>
            <Input value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <Label>Role</Label>
            <Select
              value={role}
              onValueChange={(v) => setRole(v as "admin" | "requester")}
              disabled={isSelf}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="requester">Normal user</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
            {isSelf && (
              <p className="text-xs text-muted-foreground">You can't change your own role.</p>
            )}
          </div>
          {role === "admin" && (
            <div className="space-y-1.5">
              <Label>Admin WhatsApp number</Label>
              <Input
                type="tel"
                inputMode="tel"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="+254712345678"
                required
              />
            </div>
          )}
          <DialogFooter>
            <Button type="submit" disabled={submitting}>
              {submitting ? "Saving…" : "Save changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
