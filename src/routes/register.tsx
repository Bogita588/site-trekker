import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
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
import { toast } from "sonner";
import { PlengLogo } from "@/components/PlengLogo";
import { getAppRedirectUrl } from "@/lib/app-url";
import { PasswordInput } from "@/components/PasswordInput";

export const Route = createFileRoute("/register")({
  head: () => ({ meta: [{ title: "Register | Pleng Limited" }] }),
  component: RegisterPage,
});

function RegisterPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [accountType, setAccountType] = useState<"requester" | "admin">("requester");
  const [adminCode, setAdminCode] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (session) navigate({ to: "/dashboard", replace: true });
  }, [session, navigate]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error("Full name is required");
      return;
    }
    if (password.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: getAppRedirectUrl("/dashboard"),
        data: {
          full_name: fullName.trim(),
          requested_role: accountType,
          ...(accountType === "admin" ? { admin_registration_code: adminCode.trim() } : {}),
        },
      },
    });
    setSubmitting(false);
    if (error) toast.error(error.message);
    else toast.success("Account created. Check your email to verify.");
  };

  return (
    <div className="flex min-h-svh items-center justify-center bg-gradient-to-br from-primary/10 via-background to-accent/10 p-3 sm:p-4">
      <div className="w-full max-w-md space-y-5 py-6">
        <div className="space-y-3 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-md border bg-card p-2 shadow-md">
            <PlengLogo />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Create your Pleng Limited account</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Register to submit and manage site visit requests.
            </p>
          </div>
        </div>
        <Card className="overflow-hidden border-border/70 shadow-xl shadow-slate-950/10">
          <CardHeader className="border-b bg-muted/20">
            <CardTitle>Get started</CardTitle>
            <CardDescription>Register to submit site visit requests</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">Full name</Label>
                <Input
                  id="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <PasswordInput
                  id="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={6}
                  autoComplete="new-password"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="accountType">Account type</Label>
                <Select
                  value={accountType}
                  onValueChange={(value) => setAccountType(value as "requester" | "admin")}
                >
                  <SelectTrigger id="accountType">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="requester">Normal user</SelectItem>
                    <SelectItem value="admin">Admin</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {accountType === "admin" && (
                <div className="space-y-2">
                  <Label htmlFor="adminCode">Admin registration code</Label>
                  <Input
                    id="adminCode"
                    type="password"
                    value={adminCode}
                    onChange={(e) => setAdminCode(e.target.value)}
                    autoComplete="one-time-code"
                  />
                  <p className="text-xs text-muted-foreground">
                    Required after the first admin account.
                  </p>
                </div>
              )}
              <Button type="submit" className="h-11 w-full" disabled={submitting}>
                {submitting ? "Creating…" : "Create account"}
              </Button>
            </form>
            <p className="mt-4 text-center text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link to="/login" className="text-primary font-medium hover:underline">
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
