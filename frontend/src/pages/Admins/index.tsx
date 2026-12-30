// src/pages/Admins/index.tsx
// Super admin only: list portal accounts and invite new ones. The invite
// response carries the temporary password + login link (also emailed via
// Brevo when configured) so the super admin can forward them.

import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, Check, UserPlus, Mail, KeyRound, Link2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { listAdmins, inviteAdmin } from "@/api/auth";
import type { InviteResult } from "@/types";

function CopyField({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Copy }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked — the value stays visible for manual copy.
    }
  }

  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2">
        <Icon size={14} className="text-muted-foreground shrink-0" />
        <span className="flex-1 text-sm font-mono break-all">{value}</span>
        <button
          type="button"
          onClick={copy}
          aria-label={`Copy ${label}`}
          className="text-muted-foreground hover:text-foreground transition-colors"
        >
          {copied ? <Check size={14} className="text-green-600" /> : <Copy size={14} />}
        </button>
      </div>
    </div>
  );
}

export default function Admins() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [invite, setInvite] = useState<InviteResult | null>(null);

  const adminsQuery = useQuery({
    queryKey: ["admins"],
    queryFn: listAdmins,
  });

  function resetDialog() {
    setName("");
    setEmail("");
    setError(null);
    setInvite(null);
    setSubmitting(false);
  }

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await inviteAdmin(name, email);
      setInvite(result);
      adminsQuery.refetch();
    } catch (err: unknown) {
      const response = (err as { response?: { data?: { message?: string } } })
        .response;
      setError(response?.data?.message ?? "Could not invite the admin. Try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Portal Admins</h1>
          <p className="text-sm text-muted-foreground">
            Super admin account can invite more portal users.
          </p>
        </div>
        <Dialog
          open={open}
          onOpenChange={(next) => {
            setOpen(next);
            if (!next) resetDialog();
          }}
        >
          <DialogTrigger asChild>
            <Button className="bg-accent text-accent-foreground hover:bg-accent/90">
              <UserPlus size={16} className="mr-2" />
              Invite admin
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>
                {invite ? "Invitation ready" : "Invite a portal admin"}
              </DialogTitle>
            </DialogHeader>

            {invite ? (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  {invite.emailSent
                    ? `An email was sent to ${invite.admin.email} with these details.`
                    : `Email could not be sent — copy these details and share them with ${invite.admin.email} yourself (e.g. on WhatsApp).`}
                </p>
                <CopyField label="Login email" value={invite.admin.email} icon={Mail} />
                <CopyField label="Temporary password" value={invite.tempPassword} icon={KeyRound} />
                <CopyField label="Login link" value={invite.loginUrl} icon={Link2} />
                <p className="text-xs text-muted-foreground">
                  They will be asked to choose their own password on first
                  login.
                </p>
                <Button
                  className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
                  onClick={() => {
                    setOpen(false);
                    resetDialog();
                  }}
                >
                  Done
                </Button>
              </div>
            ) : (
              <form onSubmit={handleInvite} className="space-y-4">
                {error && (
                  <div className="bg-destructive/10 text-destructive px-3 py-2 rounded-md text-sm">
                    {error}
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="admin-name">Full name</Label>
                  <Input
                    id="admin-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    autoFocus
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="admin-email">Email</Label>
                  <Input
                    id="admin-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <Button
                  type="submit"
                  disabled={submitting}
                  className="w-full bg-accent text-accent-foreground hover:bg-accent/90"
                >
                  {submitting ? "Creating invitation..." : "Send invitation"}
                </Button>
              </form>
            )}
          </DialogContent>
        </Dialog>
      </div>

      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-left text-muted-foreground">
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {adminsQuery.isLoading && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                  Loading…
                </td>
              </tr>
            )}
            {adminsQuery.data?.map((admin) => (
              <tr key={admin.id} className="border-b border-border last:border-0">
                <td className="px-4 py-3 font-medium">{admin.name}</td>
                <td className="px-4 py-3 text-muted-foreground">{admin.email}</td>
                <td className="px-4 py-3">
                  <span
                    className={
                      admin.role === "SUPER_ADMIN"
                        ? "inline-flex items-center rounded-full bg-accent/15 text-accent px-2 py-0.5 text-xs font-semibold"
                        : "inline-flex items-center rounded-full bg-muted text-muted-foreground px-2 py-0.5 text-xs font-semibold"
                    }
                  >
                    {admin.role === "SUPER_ADMIN" ? "Super admin" : "Admin"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {admin.mustChangePassword ? (
                    <span className="text-xs font-semibold text-amber-600">
                      Temporary password — must change at first login
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Active</span>
                  )}
                </td>
              </tr>
            ))}
            {adminsQuery.data?.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                  No accounts yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
