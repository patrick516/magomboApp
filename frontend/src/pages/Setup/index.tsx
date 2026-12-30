// src/pages/Setup/index.tsx
// One-time first-run registration: shown only while the database has
// zero portal accounts (the login page redirects here in that state).

import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { bootstrapStatus } from "@/api/auth";
import churchLogo from "@/assets/logo/church-logo.jpeg";

export default function Setup() {
  const { registerOwner, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [alreadyDone, setAlreadyDone] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    bootstrapStatus()
      .then((status) => {
        if (cancelled) return;
        if (status.needsSetup) setChecking(false);
        else setAlreadyDone(true);
      })
      .catch(() => {
        if (!cancelled) setChecking(false); // offline — let them try anyway
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (alreadyDone) {
    return <Navigate to="/login" replace />;
  }
  // Already signed in (e.g. after registering) — go straight to work.
  if (isAuthenticated && !submitting) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await registerOwner(name, email, password);
      navigate("/", { replace: true });
    } catch (err: unknown) {
      const message =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message ?? "Could not create the account. Try again.";
      setError(message);
      setSubmitting(false);
    }
  }

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted/40">
        <p className="text-sm text-muted-foreground">Checking setup status…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/40 px-4">
      <div className="w-full max-w-sm rounded-xl overflow-hidden shadow-lg border border-border bg-card">
        <div className="relative bg-primary px-8 pt-10 pb-8 flex flex-col items-center text-center">
          <div className="relative mb-4">
            <div
              className="absolute inset-0 rounded-full blur-xl opacity-40 scale-110"
              style={{ backgroundColor: "hsl(var(--accent))" }}
              aria-hidden="true"
            />
            <img
              src={churchLogo}
              alt="Magombo Assemblies of God logo"
              className="relative w-20 h-20 rounded-full object-cover ring-2 ring-accent"
            />
          </div>
          <h1 className="font-serif text-xl font-bold text-primary-foreground tracking-wide">
            Magombo Assemblies of God
          </h1>
          <p className="text-xs text-accent tracking-[0.2em] uppercase mt-1">
            New Jerusalem Temple
          </p>
        </div>

        <div className="px-8 py-8">
          <p className="text-sm font-semibold mb-1 text-center">
            First-time setup
          </p>
          <p className="text-xs text-muted-foreground mb-6 text-center">
            Create the super admin account for the church portal. You can
            invite other admins afterwards.
          </p>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="bg-destructive/10 text-destructive px-3 py-2 rounded-md text-sm">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="name">Full name</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">At least 8 characters.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm">Confirm password</Label>
              <Input
                id="confirm"
                type={showPassword ? "text" : "password"}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                minLength={8}
              />
            </div>
            <Button
              type="submit"
              disabled={submitting}
              className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
            >
              {submitting ? "Creating account..." : "Create super admin account"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
