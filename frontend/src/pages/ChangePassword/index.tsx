// src/pages/ChangePassword/index.tsx
// Forced on first login with an invited temporary password; also usable
// later to change a known password.

import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/context/AuthContext";
import { changePassword } from "@/api/auth";
import churchLogo from "@/assets/logo/church-logo.jpeg";

export default function ChangePassword() {
  const { admin, setSession } = useAuth();
  const navigate = useNavigate();

  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const forced = admin?.mustChangePassword === true;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (next !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await changePassword(current, next);
      setSession(result.token, result.admin);
      navigate("/", { replace: true });
    } catch (err: unknown) {
      const response = (err as { response?: { data?: { message?: string } } })
        .response;
      setError(response?.data?.message ?? "Could not change the password. Try again.");
      setSubmitting(false);
    }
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
            {forced ? "Set your password" : "Change password"}
          </h1>
          <p className="text-xs text-accent tracking-[0.2em] uppercase mt-1">
            New Jerusalem Temple
          </p>
        </div>

        <div className="px-8 py-8">
          <p className="text-sm text-muted-foreground mb-6 text-center">
            {forced
              ? "You're signing in with a temporary password. Choose your own to finish setting up your account."
              : "Enter your current password, then choose a new one."}
          </p>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="bg-destructive/10 text-destructive px-3 py-2 rounded-md text-sm">
                {error}
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="current">Current password</Label>
              <div className="relative">
                <Input
                  id="current"
                  type={showPassword ? "text" : "password"}
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                  required
                  autoFocus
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
            </div>
            <div className="space-y-2">
              <Label htmlFor="new">New password</Label>
              <Input
                id="new"
                type={showPassword ? "text" : "password"}
                value={next}
                onChange={(e) => setNext(e.target.value)}
                required
                minLength={8}
              />
              <p className="text-xs text-muted-foreground">At least 8 characters.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm">Confirm new password</Label>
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
              {submitting ? "Saving..." : "Set password & continue"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
